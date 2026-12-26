import {
  Component,
  Input,
  OnInit,
  AfterViewInit,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  ElementRef,
  signal,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  NgZone,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../../../../core/pipes/translate.pipe';
import {
  Participant,
  Track,
  ParticipantEvent
} from 'livekit-client';

@Component({
  selector: 'app-participant-tile',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './participant-tile.component.html',
  styleUrls: ['./participant-tile.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.camera-active]': 'isCompactTile && isCameraEnabled()'
  }
})
export class ParticipantTileComponent implements OnInit, AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) participant!: Participant;
  @Input() isLocal = false;
  @Input() isHost = false;
  @Input() isHandRaised = false;
  @Input() isScreenShareStage = false;
  @Input() isPresentationStage = false;
  @Input() isCompactTile = false;

  @ViewChild('videoEl', { static: false }) videoElRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('audioEl', { static: false }) audioElRef?: ElementRef<HTMLAudioElement>;

  readonly isSpeaking = signal<boolean>(false);
  readonly isCameraEnabled = signal<boolean>(false);
  readonly isVideoReady = signal<boolean>(false);
  readonly isMicEnabled = signal<boolean>(false);
  readonly displayName = signal<string>('');
  readonly avatarTone = signal<number>(0);

  private readonly cdr = inject(ChangeDetectorRef);
  private readonly ngZone = inject(NgZone);
  private attachTimer: ReturnType<typeof setTimeout> | null = null;

  private boundOnSpeakingChanged = () => this.updateSpeakingState();
  private boundOnTrackStateChanged = () => this.updateTrackState();

  ngOnInit(): void {
    this.setupParticipantListeners();
    this.updateTrackState();
  }

  ngAfterViewInit(): void {
    this.attachVideoTrack();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['participant']) {
      this.removeParticipantListeners();
      this.setupParticipantListeners();
    }
    if (changes['participant'] || changes['isScreenShareStage'] || changes['isCompactTile']) {
      this.updateTrackState();
    }
  }

  ngOnDestroy(): void {
    if (this.attachTimer) {
      clearTimeout(this.attachTimer);
      this.attachTimer = null;
    }
    this.removeParticipantListeners();
    this.detachTracks();
  }

  private setupParticipantListeners(): void {
    if (!this.participant) return;

    this.participant.on(ParticipantEvent.IsSpeakingChanged, this.boundOnSpeakingChanged);
    this.participant.on(ParticipantEvent.TrackMuted, this.boundOnTrackStateChanged);
    this.participant.on(ParticipantEvent.TrackUnmuted, this.boundOnTrackStateChanged);
    this.participant.on(ParticipantEvent.LocalTrackPublished, this.boundOnTrackStateChanged);
    this.participant.on(ParticipantEvent.LocalTrackUnpublished, this.boundOnTrackStateChanged);
    this.participant.on(ParticipantEvent.TrackPublished, this.boundOnTrackStateChanged);
    this.participant.on(ParticipantEvent.TrackUnpublished, this.boundOnTrackStateChanged);
    this.participant.on(ParticipantEvent.TrackSubscribed, this.boundOnTrackStateChanged);
    this.participant.on(ParticipantEvent.TrackUnsubscribed, this.boundOnTrackStateChanged);

    this.displayName.set(this.participant.name || this.participant.identity);
  }

  private removeParticipantListeners(): void {
    if (!this.participant) return;
    this.participant.off(ParticipantEvent.IsSpeakingChanged, this.boundOnSpeakingChanged);
    this.participant.off(ParticipantEvent.TrackMuted, this.boundOnTrackStateChanged);
    this.participant.off(ParticipantEvent.TrackUnmuted, this.boundOnTrackStateChanged);
    this.participant.off(ParticipantEvent.LocalTrackPublished, this.boundOnTrackStateChanged);
    this.participant.off(ParticipantEvent.LocalTrackUnpublished, this.boundOnTrackStateChanged);
    this.participant.off(ParticipantEvent.TrackPublished, this.boundOnTrackStateChanged);
    this.participant.off(ParticipantEvent.TrackUnpublished, this.boundOnTrackStateChanged);
    this.participant.off(ParticipantEvent.TrackSubscribed, this.boundOnTrackStateChanged);
    this.participant.off(ParticipantEvent.TrackUnsubscribed, this.boundOnTrackStateChanged);
  }

  updateTrackState(): void {
    if (!this.participant) return;

    this.ngZone.run(() => {
      this.isSpeaking.set(this.participant.isSpeaking);
      this.isCameraEnabled.set(this.isScreenShareStage ? this.participant.isScreenShareEnabled : this.participant.isCameraEnabled);
      this.isMicEnabled.set(this.participant.isMicrophoneEnabled);
      this.displayName.set(this.participant.name || this.participant.identity);
      this.avatarTone.set([...this.participant.identity].reduce((tone, char) => tone + char.charCodeAt(0), 0) % 7);
      this.cdr.markForCheck();
    });

    // Attach or detach video track
    if (this.attachTimer) {
      clearTimeout(this.attachTimer);
    }
    this.attachTimer = setTimeout(() => {
      this.attachTimer = null;
      this.attachVideoTrack();
    }, 50);
  }

  private updateSpeakingState(): void {
    if (this.participant) {
      this.ngZone.run(() => {
        this.isSpeaking.set(this.participant.isSpeaking);
        this.cdr.markForCheck();
      });
    }
  }

  private attachVideoTrack(): void {
    if (!this.videoElRef?.nativeElement || !this.participant) return;

    const videoSource = this.isScreenShareStage ? Track.Source.ScreenShare : Track.Source.Camera;
    const videoPub = this.participant.getTrackPublication(videoSource);
    const ready = this.isLocal
      ? !!(videoPub && videoPub.track && !videoPub.isMuted)
      : !!(videoPub && videoPub.track && videoPub.isSubscribed && !videoPub.isMuted);

    if (ready && videoPub?.track) {
      videoPub.track.attach(this.videoElRef.nativeElement);
      this.videoElRef.nativeElement.play().catch(() => {});
    } else {
      if (videoPub?.track) {
        videoPub.track.detach(this.videoElRef.nativeElement);
      }
    }

    if (this.isVideoReady() !== ready) {
      this.ngZone.run(() => {
        this.isVideoReady.set(ready);
        this.cdr.markForCheck();
      });
    }

    // Remote audio
    if (!this.isLocal && this.audioElRef?.nativeElement) {
      const audioPub = this.participant.getTrackPublication(Track.Source.Microphone);
      if (audioPub && audioPub.track && audioPub.isSubscribed && !audioPub.isMuted) {
        audioPub.track.attach(this.audioElRef.nativeElement);
        this.audioElRef.nativeElement.play().catch(() => {});
      } else {
        if (audioPub?.track) {
          audioPub.track.detach(this.audioElRef.nativeElement);
        }
      }
    }
  }

  private detachTracks(): void {
    if (this.videoElRef?.nativeElement) {
      const videoSource = this.isScreenShareStage ? Track.Source.ScreenShare : Track.Source.Camera;
      const videoPub = this.participant?.getTrackPublication(videoSource);
      if (videoPub?.track) {
        videoPub.track.detach(this.videoElRef.nativeElement);
      }
    }
    if (this.audioElRef?.nativeElement) {
      const audioPub = this.participant?.getTrackPublication(Track.Source.Microphone);
      if (audioPub?.track) {
        audioPub.track.detach(this.audioElRef.nativeElement);
      }
    }
  }
}
