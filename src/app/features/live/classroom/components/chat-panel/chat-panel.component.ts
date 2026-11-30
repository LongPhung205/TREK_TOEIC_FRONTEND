import {
  Component,
  Input,
  Output,
  EventEmitter,
  ElementRef,
  ViewChild,
  signal,
  AfterViewChecked,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Participant } from 'livekit-client';
import { ChatMessage } from '../../../../../core/models/live-room.model';
import { TranslatePipe } from '../../../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-chat-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: './chat-panel.component.html',
  styleUrls: ['./chat-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChatPanelComponent implements AfterViewChecked {
  @Input({ required: true }) roomId!: number;
  @Input({ required: true }) messages: ChatMessage[] = [];
  @Input() participants: Participant[] = [];
  @Input() currentUserId = 0;
  @Input() isHost = false;

  @Output() sendMessage = new EventEmitter<string>();
  @Output() closePanel = new EventEmitter<void>();
  @Output() muteAll = new EventEmitter<void>();
  @Output() kickParticipant = new EventEmitter<string>();

  @ViewChild('messagesScroll', { static: false }) messagesScrollRef?: ElementRef<HTMLDivElement>;

  readonly activeTab = signal<'chat' | 'participants'>('chat');
  newMessageText = '';
  private shouldScrollToBottom = true;

  ngAfterViewChecked(): void {
    if (this.shouldScrollToBottom && this.activeTab() === 'chat') {
      this.scrollToBottom();
      this.shouldScrollToBottom = false;
    }
  }

  setTab(tab: 'chat' | 'participants'): void {
    this.activeTab.set(tab);
    if (tab === 'chat') {
      this.shouldScrollToBottom = true;
    }
  }

  onSend(): void {
    const text = this.newMessageText.trim();
    if (!text) return;

    this.sendMessage.emit(text);
    this.newMessageText = '';
    this.shouldScrollToBottom = true;
  }

  private scrollToBottom(): void {
    if (this.messagesScrollRef?.nativeElement) {
      this.messagesScrollRef.nativeElement.scrollTop = this.messagesScrollRef.nativeElement.scrollHeight;
    }
  }
}
