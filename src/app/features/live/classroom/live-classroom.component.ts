import {
  Component,
  OnInit,
  OnDestroy,
  signal,
  computed,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  Room,
  RoomEvent,
  DisconnectReason,
  VideoPresets,
  Participant,
  LocalParticipant,
  RemoteParticipant
} from 'livekit-client';
import { LiveRoomService } from '../../../core/services/live-room.service';
import { ChatMessage } from '../../../core/models/live-room.model';
import { ParticipantTileComponent } from './components/participant-tile/participant-tile.component';
import { MediaToolbarComponent } from './components/media-toolbar/media-toolbar.component';
import { ChatPanelComponent } from './components/chat-panel/chat-panel.component';
import { InteractiveWhiteboardComponent } from './components/whiteboard/interactive-whiteboard.component';
import { LiveExamSessionComponent } from './components/live-exam/live-exam-session.component';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';

@Component({
  selector: 'app-live-classroom',
  standalone: true,
  imports: [
    CommonModule,
    ParticipantTileComponent,
    MediaToolbarComponent,
    ChatPanelComponent,
    InteractiveWhiteboardComponent,
    LiveExamSessionComponent,
    TranslatePipe
  ],
  templateUrl: './live-classroom.component.html',
  styleUrls: ['./live-classroom.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LiveClassroomComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly liveRoomService = inject(LiveRoomService);
  private readonly translationService = inject(TranslationService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly sessionId = signal<number>(0);
  readonly roomId = signal<number>(0);
  readonly roomName = signal<string>('');
  readonly isConnected = signal<boolean>(false);
  readonly isConnecting = signal<boolean>(true);
  readonly connectionError = signal<string | null>(null);
  readonly isDuplicateIdentityDisconnect = signal<boolean>(false);

  readonly isHost = signal<boolean>(false);
  readonly participantIdentity = signal<string>('');
  readonly participantName = signal<string>('');

  readonly isMicOn = signal<boolean>(true);
  readonly isCameraOn = signal<boolean>(true);
  readonly isScreenSharing = signal<boolean>(false);
  readonly isHandRaised = signal<boolean>(false);
  readonly isChatOpen = signal<boolean>(true);
  readonly isRecording = signal<boolean>(false);

  // Active feature tabs (PH-M01 whiteboard, PH-M02 quiz)
  readonly activeFeature = signal<'NONE' | 'WHITEBOARD' | 'QUIZ'>('NONE');

  readonly localParticipant = signal<LocalParticipant | null>(null);
  readonly remoteParticipants = signal<RemoteParticipant[]>([]);
  readonly allParticipants = signal<Participant[]>([]);
  readonly screenShareParticipant = computed(
    () => this.allParticipants().find((participant) => participant.isScreenShareEnabled) ?? null
  );
  readonly stageParticipant = computed(
    () => this.screenShareParticipant() ?? this.localParticipant() ?? this.allParticipants()[0] ?? null
  );
  readonly visibleParticipants = computed(() => {
    const stage = this.stageParticipant();
    return this.allParticipants().filter((participant) => participant.identity !== stage?.identity).slice(0, 7);
  });
  readonly hiddenParticipantCount = computed(() =>
    Math.max(0, this.allParticipants().length - 1 - this.visibleParticipants().length)
  );
  readonly messages = signal<ChatMessage[]>([]);
  readonly raisedHandIdentities = signal<Set<string>>(new Set());

  private room: Room | null = null;
  private token = '';
  private livekitUrl = '';

  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordStartTime = 0;
  private recordingStream: MediaStream | null = null;
  private selectedVideoDeviceId = '';
  private selectedAudioDeviceId = '';

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('sessionId');
    if (!idParam) {
      this.connectionError.set(this.translationService.translate('live.classroom.invalidSessionId'));
      this.isConnecting.set(false);
      return;
    }

    const sId = Number(idParam);
    this.sessionId.set(sId);

    // Retrieve state passed from Lobby if present
    const navState = history.state || {};
    this.selectedVideoDeviceId = navState.videoDeviceId || '';
    this.selectedAudioDeviceId = navState.audioDeviceId || '';
    if (navState.token) {
      this.token = navState.token;
      this.livekitUrl = navState.livekitUrl || 'ws://localhost:7880';
      this.roomName.set(navState.roomName || '');
      this.isHost.set(!!navState.isHost);
      this.participantIdentity.set(navState.participantIdentity || '');
      this.participantName.set(navState.participantName || '');
      this.isCameraOn.set(navState.initialCamera ?? true);
      this.isMicOn.set(navState.initialMic ?? true);

      this.initRoomConnection();
    } else {
      // Direct access: fetch token
      this.liveRoomService.getToken(sId).subscribe({
        next: (res) => {
          if (res.data) {
            const connect = () => {
              this.token = res.data.token;
              this.livekitUrl = res.data.livekitUrl;
              this.roomName.set(res.data.roomName);
              this.isHost.set(res.data.isHost);
              this.participantIdentity.set(res.data.participantIdentity);
              this.participantName.set(res.data.participantName);
              this.initRoomConnection();
            };
            if (res.data.isHost) {
              this.liveRoomService.openSession(sId).subscribe({
                next: connect,
                error: (err) => {
                  this.connectionError.set(err.error?.message || this.translationService.translate('live.classroom.authPermissionFailed'));
                  this.isConnecting.set(false);
                  this.cdr.markForCheck();
                }
              });
            } else {
              connect();
            }
          }
        },
        error: (err) => {
          const msg = err.error?.message || this.translationService.translate('live.classroom.authPermissionFailed');
          this.connectionError.set(msg);
          this.isConnecting.set(false);
          this.cdr.markForCheck();
        }
      });
    }

    this.loadInitialRoomData(sId);
  }

  ngOnDestroy(): void {
    this.disconnectRoom();
  }

  private loadInitialRoomData(sessionId: number): void {
    this.liveRoomService.getRoomStateBySessionId(sessionId).subscribe({
      next: (res) => {
        if (res.data) {
          this.roomId.set(res.data.id);
          this.loadChatHistory(res.data.id);
        }
      },
      error: () => {}
    });
  }

  private loadChatHistory(roomId: number): void {
    this.liveRoomService.getChatMessages(roomId).subscribe({
      next: (res) => {
        if (res.data) {
          this.messages.set(res.data);
          this.cdr.markForCheck();
        }
      }
    });
  }

  private async initRoomConnection(): Promise<void> {
    try {
      this.room = new Room({
        adaptiveStream: true,
        dynacast: true,
        videoCaptureDefaults: {
          resolution: VideoPresets.h720.resolution
        }
      });

      this.setupRoomEventListeners(this.room);

      await this.room.connect(this.livekitUrl, this.token);
      this.isConnected.set(true);
      this.isConnecting.set(false);
      this.localParticipant.set(this.room.localParticipant);

      // Switch to devices selected in Lobby if provided
      if (this.selectedVideoDeviceId) {
        try {
          await this.room.switchActiveDevice('videoinput', this.selectedVideoDeviceId);
        } catch (e) {
          console.warn('Could not set initial video device', e);
        }
      }
      if (this.selectedAudioDeviceId) {
        try {
          await this.room.switchActiveDevice('audioinput', this.selectedAudioDeviceId);
        } catch (e) {
          console.warn('Could not set initial audio device', e);
        }
      }

      // Publish local tracks according to lobby choice with safe error handling
      if (this.isCameraOn()) {
        try {
          await new Promise((r) => setTimeout(r, 150));
          await this.room.localParticipant.setCameraEnabled(true);
        } catch (camErr: any) {
          console.warn('Could not auto-enable camera on room join', camErr);
          this.isCameraOn.set(false);
        }
      } else {
        await this.room.localParticipant.setCameraEnabled(false).catch(() => {});
      }

      if (this.isMicOn()) {
        try {
          await this.room.localParticipant.setMicrophoneEnabled(true);
        } catch (micErr: any) {
          console.warn('Could not auto-enable mic on room join', micErr);
          this.isMicOn.set(false);
        }
      } else {
        await this.room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
      }

      this.syncLocalMediaState();
      this.updateParticipantsList();
      this.cdr.markForCheck();
    } catch (err: any) {
      console.error('Failed to connect to LiveKit room', err);
      this.connectionError.set(this.translationService.translate('live.classroom.connectionFailed', { error: err.message || 'Network error' }));
      this.isConnecting.set(false);
      this.cdr.markForCheck();
    }
  }

  private setupRoomEventListeners(room: Room): void {
    room.on(RoomEvent.Connected, () => {
      this.isConnected.set(true);
      this.updateParticipantsList();
    });

    room.on(RoomEvent.Disconnected, (reason) => this.handleRoomDisconnected(reason));

    room.on(RoomEvent.ParticipantConnected, (p) => {
      this.updateParticipantsList();
      this.addSystemMessage(this.translationService.translate('live.classroom.participantJoined', { name: p.name || p.identity }));
    });

    room.on(RoomEvent.ParticipantDisconnected, (p) => {
      this.updateParticipantsList();
      this.addSystemMessage(this.translationService.translate('live.classroom.participantLeft', { name: p.name || p.identity }));
    });

    room.on(RoomEvent.TrackPublished, () => {
      this.updateParticipantsList();
    });

    room.on(RoomEvent.TrackUnpublished, () => {
      this.updateParticipantsList();
    });

    room.on(RoomEvent.TrackSubscribed, () => {
      this.updateParticipantsList();
    });

    room.on(RoomEvent.TrackUnsubscribed, () => {
      this.updateParticipantsList();
    });

    room.on(RoomEvent.LocalTrackPublished, () => {
      this.syncLocalMediaState();
      this.updateParticipantsList();
    });

    room.on(RoomEvent.LocalTrackUnpublished, () => {
      this.syncLocalMediaState();
      this.updateParticipantsList();
    });

    room.on(RoomEvent.TrackMuted, () => {
      this.syncLocalMediaState();
      this.updateParticipantsList();
    });

    room.on(RoomEvent.TrackUnmuted, () => {
      this.syncLocalMediaState();
      this.updateParticipantsList();
    });

    room.on(RoomEvent.DataReceived, (payload: Uint8Array, participant?: RemoteParticipant) => {
      try {
        const text = new TextDecoder().decode(payload);
        const data = JSON.parse(text);

        if (data.type === 'chat_message') {
          this.messages.update((prev) => [...prev, data.message]);
          this.cdr.markForCheck();
        } else if (data.type === 'raise_hand') {
          if (participant?.identity && String(data.senderId) === participant.identity) {
            this.raisedHandIdentities.update(current => new Set(current).add(participant.identity));
            this.addSystemMessage(this.translationService.translate('live.classroom.participantRaisedHand', { name: participant.name || data.name }));
          }
        } else if (data.type === 'lower_hand') {
          if (participant?.identity && String(data.senderId) === participant.identity) this.raisedHandIdentities.update(current => {
            const next = new Set(current);
            next.delete(participant.identity);
            return next;
          });
        } else if (data.type === 'live_exam_start') {
          this.activeFeature.set('QUIZ');
          this.cdr.markForCheck();
        } else if (data.type === 'toeic_quiz_start') {
          // Automatically bring up the quiz for students
          this.activeFeature.set('QUIZ');
          this.cdr.markForCheck();
        }
      } catch (e) {
        console.warn('Data packet parse error', e);
      }
    });
  }

  private updateParticipantsList(): void {
    if (!this.room) return;

    const remotes = Array.from(this.room.remoteParticipants.values());
    this.remoteParticipants.set(remotes);

    const all: Participant[] = [];
    if (this.room.localParticipant) {
      all.push(this.room.localParticipant);
    }
    all.push(...remotes);
    this.allParticipants.set(all);
    const activeIdentities = new Set(all.map(participant => participant.identity));
    this.raisedHandIdentities.update(current => new Set([...current].filter(identity => activeIdentities.has(identity))));

    this.cdr.markForCheck();
  }

  private handleRoomDisconnected(reason?: DisconnectReason): void {
    this.isConnected.set(false);
    this.isConnecting.set(false);

    if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
      this.isDuplicateIdentityDisconnect.set(true);
      this.connectionError.set(this.translationService.translate('live.classroom.duplicateIdentityDisconnected'));
    }

    this.cdr.markForCheck();
  }

  private syncLocalMediaState(): void {
    if (!this.room?.localParticipant) return;
    this.isCameraOn.set(this.room.localParticipant.isCameraEnabled);
    this.isMicOn.set(this.room.localParticipant.isMicrophoneEnabled);
    this.isScreenSharing.set(this.room.localParticipant.isScreenShareEnabled);
    this.cdr.markForCheck();
  }

  private addSystemMessage(text: string): void {
    const sysMsg: ChatMessage = {
      senderName: this.translationService.translate('live.common.systemSender'),
      messageType: 'SYSTEM',
      content: text,
      sentAt: new Date().toISOString()
    };
    this.messages.update((prev) => [...prev, sysMsg]);
    this.cdr.markForCheck();
  }

  async toggleMic(): Promise<void> {
    if (!this.room || !this.room.localParticipant) return;
    const next = !this.isMicOn();
    try {
      await this.room.localParticipant.setMicrophoneEnabled(next);
      this.isMicOn.set(this.room.localParticipant.isMicrophoneEnabled);
      this.updateParticipantsList();
    } catch (err: any) {
      console.error('Failed to toggle mic', err);
      alert(this.translationService.translate('live.classroom.micToggleFailed', { error: err.message || 'Error' }));
      this.isMicOn.set(this.room.localParticipant.isMicrophoneEnabled);
      this.cdr.markForCheck();
    }
  }

  async toggleCamera(): Promise<void> {
    if (!this.room || !this.room.localParticipant) return;
    const next = !this.isCameraOn();
    try {
      await this.room.localParticipant.setCameraEnabled(next);
      this.isCameraOn.set(this.room.localParticipant.isCameraEnabled);
      this.updateParticipantsList();
    } catch (err: any) {
      console.error('Failed to toggle camera', err);
      alert(this.translationService.translate('live.classroom.cameraToggleFailed', { error: err.message || 'Error' }));
      this.isCameraOn.set(this.room.localParticipant.isCameraEnabled);
      this.cdr.markForCheck();
    }
  }

  async toggleScreenShare(): Promise<void> {
    if (!this.room || !this.room.localParticipant || !this.isHost()) return;
    const next = !this.isScreenSharing();
    try {
      const publication = await this.room.localParticipant.setScreenShareEnabled(next);
      const isEnabled = this.room.localParticipant.isScreenShareEnabled;
      // LiveKit can resolve without publishing when capture could not be started.
      if (next && (!publication || !isEnabled)) {
        throw new Error(this.translationService.translate('live.classroom.screenShareNoTrack'));
      }
      this.isScreenSharing.set(isEnabled);
      this.updateParticipantsList();
    } catch (e) {
      const error = e as Error;
      console.warn('Screen sharing failed', error);
      this.isScreenSharing.set(this.room.localParticipant.isScreenShareEnabled);
      if (error.name !== 'AbortError') {
        const reason = error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError'
          ? this.translationService.translate('live.classroom.screenSharePermissionDenied')
          : error.message || this.translationService.translate('live.classroom.screenShareUnknownError');
        alert(this.translationService.translate('live.classroom.screenShareFailed', { error: reason }));
      }
      this.updateParticipantsList();
    }
  }

  toggleHandRaise(): void {
    if (!this.room) return;
    const next = !this.isHandRaised();
    this.isHandRaised.set(next);

    const identity = this.participantIdentity();
    this.raisedHandIdentities.update(current => {
      const updated = new Set(current);
      if (next) updated.add(identity);
      else updated.delete(identity);
      return updated;
    });
    const encoded = new TextEncoder().encode(JSON.stringify({
      type: next ? 'raise_hand' : 'lower_hand',
      senderId: identity,
      name: this.participantName()
    }));
    void this.room.localParticipant.publishData(encoded, { reliable: true });
    if (next) {
      this.addSystemMessage(this.translationService.translate('live.classroom.youRaisedHand'));
    }
  }

  isHandRaisedFor(identity: string): boolean {
    return this.raisedHandIdentities().has(identity);
  }

  toggleChat(): void {
    this.isChatOpen.update((v) => !v);
  }

  toggleWhiteboard(): void {
    this.activeFeature.update((current) => (current === 'WHITEBOARD' ? 'NONE' : 'WHITEBOARD'));
  }

  toggleQuiz(): void {
    this.activeFeature.update((current) => (current === 'QUIZ' ? 'NONE' : 'QUIZ'));
  }

  onSendMessage(content: string): void {
    const rId = this.roomId();
    const chatMsg: ChatMessage = {
      senderId: Number(this.participantIdentity()) || 0,
      senderName: this.participantName() || this.translationService.translate('live.common.student'),
      messageType: 'TEXT',
      content: content,
      sentAt: new Date().toISOString()
    };

    // Optimistic UI update
    this.messages.update((prev) => [...prev, chatMsg]);

    // Save to backend if roomId exists
    if (rId > 0) {
      this.liveRoomService.sendChatMessage(rId, { content, messageType: 'TEXT' }).subscribe();
    }

    // Broadcast over LiveKit DataChannel
    if (this.room) {
      const payload = { type: 'chat_message', message: chatMsg };
      const encoded = new TextEncoder().encode(JSON.stringify(payload));
      this.room.localParticipant.publishData(encoded, { reliable: true });
    }
  }

  async toggleRecording(): Promise<void> {
    if (!this.isHost()) return;
    if (this.isRecording()) {
      this.stopRecording();
    } else {
      await this.startRecording();
    }
  }

  private async startRecording(): Promise<void> {
    try {
      this.recordedChunks = [];
      this.recordingStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true
      });

      this.mediaRecorder = new MediaRecorder(this.recordingStream, {
        mimeType: 'video/webm;codecs=vp8,opus'
      });

      this.recordStartTime = Date.now();
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.recordedChunks.push(e.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        this.finishRecordingUpload();
      };

      this.mediaRecorder.start(1000);
      this.isRecording.set(true);
      this.addSystemMessage(this.translationService.translate('live.classroom.recordingStarted'));
      this.cdr.markForCheck();
    } catch (e) {
      console.warn('Screen recording cancelled or failed', e);
      this.isRecording.set(false);
    }
  }

  private stopRecording(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    if (this.recordingStream) {
      this.recordingStream.getTracks().forEach((t) => t.stop());
      this.recordingStream = null;
    }
    this.isRecording.set(false);
    this.addSystemMessage(this.translationService.translate('live.classroom.recordingSaving'));
    this.cdr.markForCheck();
  }

  private finishRecordingUpload(): void {
    const duration = Math.round((Date.now() - this.recordStartTime) / 1000);
    const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
    const rId = this.roomId();

    if (rId > 0 && blob.size > 0) {
      this.liveRoomService.uploadRecording(rId, blob, duration).subscribe({
        next: () => {
          this.addSystemMessage(this.translationService.translate('live.classroom.recordingSaved'));
          this.cdr.markForCheck();
        },
        error: (err) => {
          console.error('Failed to upload classroom recording', err);
          this.addSystemMessage(this.translationService.translate('live.classroom.recordingSaveFailed'));
          this.cdr.markForCheck();
        }
      });
    }
  }

  onMuteAll(): void {
    if (!this.isHost() || this.roomId() <= 0) return;
    this.liveRoomService.muteAll(this.roomId()).subscribe({
      next: () => {
        this.addSystemMessage(this.translationService.translate('live.classroom.muteAllIssued'));
      }
    });
  }

  onKickParticipant(identity: string): void {
    if (!this.isHost() || this.roomId() <= 0) return;
    if (confirm(this.translationService.translate('live.classroom.confirmKick', { identity }))) {
      this.liveRoomService.kickParticipant(this.roomId(), identity).subscribe({
        next: () => {
          this.addSystemMessage(this.translationService.translate('live.classroom.kickSuccess', { identity }));
        }
      });
    }
  }

  getRoom(): Room | null {
    return this.room;
  }

  returnToLobby(): void {
    this.disconnectRoom();
    void this.router.navigate(['/live/sessions', this.sessionId(), 'lobby']);
  }

  leaveRoom(): void {
    if (this.isHost()) {
      const choice = confirm(this.translationService.translate('live.classroom.confirmTeacherEnd'));
      if (choice) {
        if (this.isRecording()) {
          this.stopRecording();
        }
        const sId = this.sessionId();
        const rId = this.roomId();
        if (rId > 0) {
          this.liveRoomService.endRoom(rId).subscribe({
            next: () => {
              this.disconnectRoom();
              this.router.navigate(['/live/sessions', sId, 'summary']);
            },
            error: () => {
              this.disconnectRoom();
              this.router.navigate(['/live/sessions', sId, 'summary']);
            }
          });
        } else {
          this.disconnectRoom();
          this.router.navigate(['/live/sessions', sId, 'summary']);
        }
        return;
      } else {
        if (confirm(this.translationService.translate('live.classroom.confirmTempLeave'))) {
          this.disconnectRoom();
          this.router.navigate(['/home']);
        }
        return;
      }
    }

    if (confirm(this.translationService.translate('live.classroom.confirmStudentLeave'))) {
      this.disconnectRoom();
      this.router.navigate(['/home']);
    }
  }

  private disconnectRoom(): void {
    if (this.room) {
      this.room.disconnect();
      this.room = null;
    }
  }
}
