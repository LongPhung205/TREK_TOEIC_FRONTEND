import {
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Room, RoomEvent } from 'livekit-client';
import { LiveQuizService } from '../../../../../core/services/live-quiz.service';
import {
  CreateLiveQuizRequest,
  LiveQuizPollResult,
  LiveToeicQuiz
} from '../../../../../core/models/live-room.model';
import { TranslatePipe } from '../../../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-live-toeic-quiz',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: './live-toeic-quiz.component.html',
  styleUrls: ['./live-toeic-quiz.component.scss']
})
export class LiveToeicQuizComponent implements OnInit, OnDestroy {
  @Input() room!: Room;
  @Input() roomId!: number;
  @Input() isHost = false;
  @Input() currentUserId = 0;
  @Output() close = new EventEmitter<void>();

  private readonly quizService = inject(LiveQuizService);

  readonly activeQuiz = signal<LiveToeicQuiz | null>(null);
  readonly pollResults = signal<LiveQuizPollResult | null>(null);
  readonly selectedOption = signal<string | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly audioPlaying = signal<boolean>(false);

  // Teacher creation form model
  createForm: CreateLiveQuizRequest = {
    partNumber: 1,
    questionText: '',
    audioUrl: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctOption: 'A'
  };

  private boundOnDataReceived = this.onDataReceived.bind(this);
  private audioElement: HTMLAudioElement | null = null;

  ngOnInit(): void {
    this.setupDataChannelListeners();
    this.loadCurrentQuizState();
  }

  ngOnDestroy(): void {
    if (this.room) {
      this.room.off(RoomEvent.DataReceived, this.boundOnDataReceived);
    }
    this.stopAudio();
  }

  private setupDataChannelListeners(): void {
    if (!this.room) return;
    this.room.on(RoomEvent.DataReceived, this.boundOnDataReceived);
  }

  private onDataReceived(data: Uint8Array, _participant?: any, _kind?: any, topic?: string): void {
    if (topic !== 'toeic_quiz') return;
    try {
      const msg = JSON.parse(new TextDecoder().decode(data));
      if (msg.type === 'toeic_quiz_start') {
        this.activeQuiz.set(msg.quiz);
        this.pollResults.set(null);
        this.selectedOption.set(null);
        if (msg.quiz.audioUrl) {
          this.playAudio(msg.quiz.audioUrl);
        }
      } else if (msg.type === 'toeic_quiz_end') {
        this.pollResults.set(msg.results);
        if (this.activeQuiz()) {
          this.activeQuiz.update(q => q ? { ...q, quizStatus: 'CLOSED', correctOption: msg.results.correctOption } : null);
        }
        this.stopAudio();
      } else if (msg.type === 'quiz_answer' && this.isHost) {
        // Real-time counter update for host
        this.handleRemoteAnswer(msg.chosen);
      }
    } catch (err) {
      console.warn('Failed to parse quiz data packet', err);
    }
  }

  private loadCurrentQuizState(): void {
    if (!this.roomId) return;
    this.isLoading.set(true);
    this.quizService.getActiveQuiz(this.roomId).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (res.data) {
          this.activeQuiz.set(res.data);
          this.fetchPollResults(res.data.id);
        }
      },
      error: () => this.isLoading.set(false)
    });
  }

  private fetchPollResults(quizId: number): void {
    this.quizService.getPollResults(this.roomId, quizId).subscribe({
      next: (res) => {
        if (res.data) {
          this.pollResults.set(res.data);
        }
      }
    });
  }

  // Teacher actions
  onPartChanged(part: number): void {
    this.createForm.partNumber = part;
    if (part === 2 && this.createForm.correctOption === 'D') {
      this.createForm.correctOption = 'C';
    }
  }

  launchQuiz(): void {
    if (!this.createForm.correctOption) return;
    this.isSubmitting.set(true);

    this.quizService.createQuiz(this.roomId, this.createForm).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        const quiz = res.data;
        this.activeQuiz.set(quiz);
        this.pollResults.set({
          quizId: quiz.id,
          roomId: this.roomId,
          totalAnswers: 0,
          countA: 0,
          countB: 0,
          countC: 0,
          countD: 0,
          percentA: 0,
          percentB: 0,
          percentC: 0,
          percentD: 0,
          correctOption: quiz.correctOption || this.createForm.correctOption,
          quizStatus: 'ACTIVE'
        });

        // Broadcast to all participants via DataChannel
        this.broadcastMessage({
          type: 'toeic_quiz_start',
          quiz: {
            ...quiz,
            correctOption: undefined // Hide answer from students
          }
        });

        if (quiz.audioUrl) {
          this.playAudio(quiz.audioUrl);
        }
      },
      error: (err) => {
        this.isSubmitting.set(false);
        console.error('Failed to create live quiz', err);
      }
    });
  }

  closeQuiz(): void {
    const quiz = this.activeQuiz();
    if (!quiz) return;

    this.isSubmitting.set(true);
    this.quizService.closeQuiz(this.roomId, quiz.id).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        const results = res.data;
        this.pollResults.set(results);
        this.activeQuiz.update(q => q ? { ...q, quizStatus: 'CLOSED', correctOption: results.correctOption } : null);
        this.stopAudio();

        // Broadcast end to reveal answers
        this.broadcastMessage({
          type: 'toeic_quiz_end',
          results
        });
      },
      error: (err) => {
        this.isSubmitting.set(false);
        console.error('Failed to close live quiz', err);
      }
    });
  }

  resetForm(): void {
    this.activeQuiz.set(null);
    this.pollResults.set(null);
    this.selectedOption.set(null);
    this.createForm = {
      partNumber: 1,
      questionText: '',
      audioUrl: '',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      correctOption: 'A'
    };
  }

  // Student action
  submitAnswer(option: string): void {
    const quiz = this.activeQuiz();
    if (!quiz || quiz.quizStatus === 'CLOSED' || this.isSubmitting()) return;

    this.selectedOption.set(option);
    this.isSubmitting.set(true);

    this.quizService.submitAnswer(this.roomId, quiz.id, option).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        // Notify host via DataChannel for instant poll animation
        this.broadcastMessage({
          type: 'quiz_answer',
          quizId: quiz.id,
          chosen: option,
          studentId: this.currentUserId
        });
      },
      error: (err) => {
        this.isSubmitting.set(false);
        console.error('Failed to submit answer', err);
      }
    });
  }

  private handleRemoteAnswer(chosen: string): void {
    const current = this.pollResults();
    if (!current) return;

    const opt = chosen.toUpperCase();
    const countA = current.countA + (opt === 'A' ? 1 : 0);
    const countB = current.countB + (opt === 'B' ? 1 : 0);
    const countC = current.countC + (opt === 'C' ? 1 : 0);
    const countD = current.countD + (opt === 'D' ? 1 : 0);
    const total = countA + countB + countC + countD;

    this.pollResults.set({
      ...current,
      totalAnswers: total,
      countA,
      countB,
      countC,
      countD,
      percentA: total > 0 ? Math.round((countA / total) * 1000) / 10 : 0,
      percentB: total > 0 ? Math.round((countB / total) * 1000) / 10 : 0,
      percentC: total > 0 ? Math.round((countC / total) * 1000) / 10 : 0,
      percentD: total > 0 ? Math.round((countD / total) * 1000) / 10 : 0
    });
  }

  private broadcastMessage(payload: any): void {
    if (!this.room || !this.room.localParticipant) return;
    try {
      const encoded = new TextEncoder().encode(JSON.stringify(payload));
      this.room.localParticipant.publishData(encoded, {
        reliable: true,
        topic: 'toeic_quiz'
      });
    } catch (e) {
      console.warn('Failed to publish quiz data', e);
    }
  }

  // Audio playback helpers
  playAudio(url: string): void {
    this.stopAudio();
    this.audioElement = new Audio(url);
    this.audioElement.onplay = () => this.audioPlaying.set(true);
    this.audioElement.onended = () => this.audioPlaying.set(false);
    this.audioElement.onpause = () => this.audioPlaying.set(false);
    this.audioElement.play().catch(e => console.warn('Autoplay prevented', e));
  }

  toggleAudio(): void {
    if (!this.audioElement) {
      const url = this.activeQuiz()?.audioUrl || this.createForm.audioUrl;
      if (url) this.playAudio(url);
      return;
    }
    if (this.audioPlaying()) {
      this.audioElement.pause();
    } else {
      this.audioElement.play();
    }
  }

  private stopAudio(): void {
    if (this.audioElement) {
      this.audioElement.pause();
      this.audioElement = null;
      this.audioPlaying.set(false);
    }
  }
}
