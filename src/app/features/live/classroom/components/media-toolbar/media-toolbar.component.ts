import {
  Component,
  Input,
  Output,
  EventEmitter,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-media-toolbar',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './media-toolbar.component.html',
  styleUrls: ['./media-toolbar.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MediaToolbarComponent {
  @Input() isMicOn = false;
  @Input() isCameraOn = false;
  @Input() isScreenSharing = false;
  @Input() isHandRaised = false;
  @Input() isChatOpen = false;
  @Input() isWhiteboardActive = false;
  @Input() isQuizActive = false;
  @Input() isRecording = false;
  @Input() isHost = false;

  @Output() toggleMic = new EventEmitter<void>();
  @Output() toggleCamera = new EventEmitter<void>();
  @Output() toggleScreenShare = new EventEmitter<void>();
  @Output() toggleHandRaise = new EventEmitter<void>();
  @Output() toggleChat = new EventEmitter<void>();
  @Output() toggleWhiteboard = new EventEmitter<void>();
  @Output() toggleQuiz = new EventEmitter<void>();
  @Output() toggleRecording = new EventEmitter<void>();
  @Output() leaveRoom = new EventEmitter<void>();
}
