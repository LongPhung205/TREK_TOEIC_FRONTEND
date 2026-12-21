import {
  Component,
  OnInit,
  OnDestroy,
  ElementRef,
  ViewChild,
  signal,
  inject,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { LiveRoomService } from '../../../core/services/live-room.service';
import { LiveTokenResponse } from '../../../core/models/live-room.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';

@Component({
  selector: 'app-live-lobby',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './live-lobby.component.html',
  styleUrls: ['./live-lobby.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LiveLobbyComponent implements OnInit, OnDestroy {
  @ViewChild('previewVideo', { static: false }) previewVideoRef?: ElementRef<HTMLVideoElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly liveRoomService = inject(LiveRoomService);
  private readonly translationService = inject(TranslationService);

  readonly sessionId = signal<number>(0);
  readonly tokenResponse = signal<LiveTokenResponse | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly isJoining = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly waitingForTeacher = signal<boolean>(false);

  readonly isCameraOn = signal<boolean>(true);
  readonly isMicOn = signal<boolean>(true);
  readonly audioLevel = signal<number>(0);
  readonly isSpeakerTesting = signal<boolean>(false);

  readonly videoDevices = signal<MediaDeviceInfo[]>([]);
  readonly audioDevices = signal<MediaDeviceInfo[]>([]);
  selectedVideoDeviceId = '';
  selectedAudioDeviceId = '';

  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private animFrameId: number | null = null;
  private roomCheckTimer: ReturnType<typeof setInterval> | null = null;
  private tokenRequestInFlight = false;

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('sessionId');
    if (!idParam) {
      this.errorMessage.set(this.translationService.translate('live.lobby.invalidSession'));
      this.isLoading.set(false);
      return;
    }

    const id = Number(idParam);
    this.sessionId.set(id);

    this.loadToken(id);
    this.roomCheckTimer = setInterval(() => {
      if (this.waitingForTeacher()) this.loadToken(id, true);
    }, 10_000);
    this.initMediaPreview();
  }

  ngOnDestroy(): void {
    if (this.roomCheckTimer) clearInterval(this.roomCheckTimer);
    this.stopMediaPreview();
  }

  loadToken(sessionId: number, silent = false): void {
    if (this.tokenRequestInFlight) return;
    this.tokenRequestInFlight = true;
    if (!silent) {
      this.isLoading.set(true);
      this.errorMessage.set(null);
    }

    this.liveRoomService.getToken(sessionId).subscribe({
      next: (res) => {
        this.tokenRequestInFlight = false;
        if (res.data) {
          this.tokenResponse.set(res.data);
          this.waitingForTeacher.set(false);
          this.errorMessage.set(null);
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.tokenRequestInFlight = false;
        if (Number(err.error?.code) === 1094) {
          this.waitingForTeacher.set(true);
          this.errorMessage.set(null);
        } else {
          this.waitingForTeacher.set(false);
          this.errorMessage.set(err.error?.message || this.translationService.translate('live.lobby.authError'));
        }
        this.isLoading.set(false);
      }
    });
  }

  retryLoadToken(): void {
    if (this.sessionId() > 0) this.loadToken(this.sessionId(), this.waitingForTeacher());
  }

  async initMediaPreview(): Promise<void> {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.errorMessage.set(this.translationService.translate('live.lobby.browserMediaUnsupported'));
        return;
      }

      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true
      });

      this.attachStreamToVideo();
      this.setupAudioMeter(this.mediaStream);
      await this.loadDevices();
    } catch (err: any) {
      console.warn('Lobby camera/mic access notice:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        this.errorMessage.set(this.translationService.translate('live.lobby.permissionDenied'));
      }
      this.isCameraOn.set(false);
      this.isMicOn.set(false);
    }
  }

  private attachStreamToVideo(): void {
    if (this.previewVideoRef?.nativeElement && this.mediaStream) {
      this.previewVideoRef.nativeElement.srcObject = this.mediaStream;
      this.previewVideoRef.nativeElement.muted = true;
      this.previewVideoRef.nativeElement.play().catch(() => {});
    }
  }

  private setupAudioMeter(stream: MediaStream): void {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      this.audioContext = new AudioCtx();
      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

      const dataArray = new Uint8Array(this.analyser.frequencyBinCount);

      const checkVolume = () => {
        if (!this.analyser || !this.isMicOn()) {
          this.audioLevel.set(0);
          this.animFrameId = requestAnimationFrame(checkVolume);
          return;
        }

        this.analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (const val of dataArray) {
          sum += val;
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(100, Math.round((avg / 128) * 100));
        this.audioLevel.set(normalized);

        this.animFrameId = requestAnimationFrame(checkVolume);
      };

      this.animFrameId = requestAnimationFrame(checkVolume);
    } catch (e) {
      console.error('Audio meter setup error', e);
    }
  }

  private async loadDevices(): Promise<void> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vDevs = devices.filter((d) => d.kind === 'videoinput');
      const aDevs = devices.filter((d) => d.kind === 'audioinput');

      this.videoDevices.set(vDevs);
      this.audioDevices.set(aDevs);

      if (vDevs.length > 0 && !this.selectedVideoDeviceId) {
        this.selectedVideoDeviceId = vDevs[0].deviceId;
      }
      if (aDevs.length > 0 && !this.selectedAudioDeviceId) {
        this.selectedAudioDeviceId = aDevs[0].deviceId;
      }
    } catch (e) {
      console.error('Device enumerate error', e);
    }
  }

  toggleCamera(): void {
    const next = !this.isCameraOn();
    this.isCameraOn.set(next);

    if (this.mediaStream) {
      this.mediaStream.getVideoTracks().forEach((track) => {
        track.enabled = next;
      });
    }
  }

  toggleMic(): void {
    const next = !this.isMicOn();
    this.isMicOn.set(next);

    if (this.mediaStream) {
      this.mediaStream.getAudioTracks().forEach((track) => {
        track.enabled = next;
      });
    }
    if (!next) {
      this.audioLevel.set(0);
    }
  }

  async onDeviceChange(): Promise<void> {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: this.selectedVideoDeviceId ? { deviceId: { exact: this.selectedVideoDeviceId } } : true,
        audio: this.selectedAudioDeviceId ? { deviceId: { exact: this.selectedAudioDeviceId } } : true
      };

      this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      this.attachStreamToVideo();

      if (this.mediaStream) {
        this.mediaStream.getVideoTracks().forEach((t) => (t.enabled = this.isCameraOn()));
        this.mediaStream.getAudioTracks().forEach((t) => (t.enabled = this.isMicOn()));
      }
    } catch (e) {
      console.error('Error switching device', e);
    }
  }

  testSpeaker(): void {
    if (this.isSpeakerTesting()) return;
    this.isSpeakerTesting.set(true);

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15); // A5

      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.4);

      setTimeout(() => {
        this.isSpeakerTesting.set(false);
        ctx.close();
      }, 500);
    } catch {
      this.isSpeakerTesting.set(false);
    }
  }

  joinClassroom(): void {
    const token = this.tokenResponse();
    if (!token || this.isJoining()) return;

    this.isJoining.set(true);
    const enterRoom = () => {
      this.stopMediaPreview();
      this.router.navigate(['/live/sessions', this.sessionId(), 'classroom'], {
        state: {
          token: token.token,
          livekitUrl: token.livekitUrl,
          roomName: token.roomName,
          isHost: token.isHost,
          participantIdentity: token.participantIdentity,
          participantName: token.participantName,
          initialCamera: this.isCameraOn(),
          initialMic: this.isMicOn(),
          videoDeviceId: this.selectedVideoDeviceId,
          audioDeviceId: this.selectedAudioDeviceId
        }
      });
    };

    if (!token.isHost) {
      enterRoom();
      return;
    }

    this.liveRoomService.openSession(this.sessionId()).subscribe({
      next: () => enterRoom(),
      error: err => {
        this.isJoining.set(false);
        this.errorMessage.set(err.error?.message || this.translationService.translate('live.lobby.authError'));
      }
    });
  }

  private stopMediaPreview(): void {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    if (this.previewVideoRef?.nativeElement) {
      this.previewVideoRef.nativeElement.srcObject = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
  }
}
