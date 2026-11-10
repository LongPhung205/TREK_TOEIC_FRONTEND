import {
  Component,
  Input,
  OnInit,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  ElementRef,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  Participant,
  Track,
  TrackPublication,
  LocalParticipant,
  RemoteParticipant,
  ParticipantEvent
} from 'livekit-client';

@Component({
  selector: 'app-participant-tile',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './participant-tile.component.html',
  styleUrls: ['./participant-tile.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ParticipantTileComponent implements OnInit, OnChanges, OnDestroy {
  @Input({ required: true }) participant!: Participant;
  @Input() isLocal = false;
  @Input() isHost = false;

  @ViewChild('videoEl', { static: false }) videoElRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('audioEl', { static: false }) audioElRef?: ElementRef<HTMLAudioElement>;

  readonly isSpeaking = signal<boolean>(false);
  readonly isCameraEnabled = signal<boolean>(false);
  readonly isMicEnabled = signal<boolean>(false);
  readonly displayName = signal<string>('');
  readonly isHandRaised = signal<boolean>(false);

  private boundOnSpeakingChanged = () => this.updateSpeakingState();
  private boundOnTrackMuted = () => this.updateTrackState();
  private boundOnTrackUnmuted = () => this.updateTrackState();

  ngOnInit(): void {
    this.setupParticipantListeners();
    this.updateTrackState();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['participant']) {
      this.updateTrackState();
    }
  }

  ngOnDestroy(): void {
    this.removeParticipantListeners();
    this.detachTracks();
  }

  private setupParticipantListeners(): void {
    if (!this.participant) return;

    this.participant.on(ParticipantEvent.IsSpeakingChanged, this.boundOnSpeakingChanged);
    this.participant.on(ParticipantEvent.TrackMuted, this.boundOnTrackMuted);
    this.participant.on(ParticipantEvent.TrackUnmuted, this.boundOnTrackUnmuted);

    this.displayName.set(this.participant.name || this.participant.identity);
  }

  private removeParticipantListeners(): void {
    if (!this.participant) return;
    this.participant.off(ParticipantEvent.IsSpeakingChanged, this.boundOnSpeakingChanged);
    this.participant.off(ParticipantEvent.TrackMuted, this.boundOnTrackMuted);
    this.participant.off(ParticipantEvent.TrackUnmuted, this.boundOnTrackUnmuted);
  }

  updateTrackState(): void {
    if (!this.participant) return;

    this.isSpeaking.set(this.participant.isSpeaking);
    this.isCameraEnabled.set(this.participant.isCameraEnabled);
    this.isMicEnabled.set(this.participant.isMicrophoneEnabled);
    this.displayName.set(this.participant.name || this.participant.identity);

    // Attach video track
    setTimeout(() => this.attachVideoTrack(), 50);
  }

  private updateSpeakingState(): void {
    if (this.participant) {
      this.isSpeaking.set(this.participant.isSpeaking);
    }
  }

  private attachVideoTrack(): void {
    if (!this.videoElRef?.nativeElement || !this.participant) return;

    const videoPub = this.participant.getTrackPublication(Track.Source.Camera);
    if (videoPub && videoPub.track && videoPub.isSubscribed && !videoPub.isMuted) {
      videoPub.track.attach(this.videoElRef.nativeElement);
    }

    // Remote audio
    if (!this.isLocal && this.audioElRef?.nativeElement) {
      const audioPub = this.participant.getTrackPublication(Track.Source.Microphone);
      if (audioPub && audioPub.track && audioPub.isSubscribed && !audioPub.isMuted) {
        audioPub.track.attach(this.audioElRef.nativeElement);
      }
    }
  }

  private detachTracks(): void {
    if (this.videoElRef?.nativeElement) {
      const videoPub = this.participant?.getTrackPublication(Track.Source.Camera);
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
