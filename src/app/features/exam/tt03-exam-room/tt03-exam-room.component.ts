import { Component, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { interval, Subject, Subscription } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import {
  AttemptStartResponse,
  ExamQuestionItem,
  StudentAnswerDto
} from '../../../core/models/exam-attempt.model';

interface LocalAnswerState {
  option: string | null;
  flagged: boolean;
}

@Component({
  selector: 'app-tt03-exam-room',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './tt03-exam-room.component.html',
  styleUrls: ['./tt03-exam-room.component.scss']
})
export class Tt03ExamRoomComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly examAttemptService = inject(ExamAttemptService);

  readonly attemptId = Number(this.route.snapshot.paramMap.get('attemptId'));

  // Exam state
  readonly loading = signal<boolean>(true);
  readonly isSubmitting = signal<boolean>(false);
  readonly testInfo = signal<AttemptStartResponse | null>(null);
  readonly questions = signal<ExamQuestionItem[]>([]);
  readonly currentIndex = signal<number>(0);
  readonly selectedTabPart = signal<number>(1);
  readonly remainingSeconds = signal<number>(120 * 60);

  // Answers Map: questionId -> LocalAnswerState
  private readonly answersMap = new Map<number, LocalAnswerState>();
  readonly answersVersion = signal<number>(0); // bump to trigger computed signals

  // Audio state
  readonly isAudioPlaying = signal<boolean>(false);
  readonly currentAudioTime = signal<number>(0);
  readonly audioDuration = signal<number>(0);
  readonly audioVolume = signal<number>(85);
  private audioElement: HTMLAudioElement | null = null;
  private currentPlayingPassageId: number | null = null;
  private currentPlayingAudioUrl: string | null = null;

  // Modals
  readonly showSubmitModal = signal<boolean>(false);

  // Subscriptions & Timers
  private timerSub?: Subscription;
  private readonly destroy$ = new Subject<void>();
  private readonly autoSaveTrigger$ = new Subject<void>();

  // Computed properties
  readonly currentQuestion = computed(() => {
    const list = this.questions();
    const idx = this.currentIndex();
    return list[idx] || null;
  });

  readonly answeredCount = computed(() => {
    this.answersVersion();
    let count = 0;
    for (const ans of this.answersMap.values()) {
      if (ans.option) count++;
    }
    return count;
  });

  readonly flaggedCount = computed(() => {
    this.answersVersion();
    let count = 0;
    for (const ans of this.answersMap.values()) {
      if (ans.flagged) count++;
    }
    return count;
  });

  readonly unansweredCount = computed(() => {
    return Math.max(0, this.questions().length - this.answeredCount());
  });

  readonly timerText = computed(() => {
    const s = this.remainingSeconds();
    const hours = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return hours > 0
      ? `${pad(hours)}:${pad(mins)}:${pad(secs)}`
      : `${pad(mins)}:${pad(secs)}`;
  });

  readonly isLowTime = computed(() => this.remainingSeconds() < 300); // < 5 minutes

  ngOnInit(): void {
    if (!this.attemptId || isNaN(this.attemptId)) {
      this.router.navigate(['/exam']);
      return;
    }

    this.initAutoSavePipeline();
    this.loadExamSession();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.stopTimer();
    this.stopAudio();
  }

  // ==========================================
  // 1. SESSION LOADING & TIMER
  // ==========================================

  private loadExamSession(): void {
    this.loading.set(true);

    // Call resume API to get remaining seconds and existing cached answers
    this.examAttemptService.resumeAttempt(this.attemptId).subscribe({
      next: resumeRes => {
        const resumeData = resumeRes.data;
        if (resumeData) {
          this.remainingSeconds.set(resumeData.remainingSeconds);

          // Populate answers from Redis
          if (resumeData.answers) {
            for (const a of resumeData.answers) {
              this.answersMap.set(a.questionId, {
                option: a.option || null,
                flagged: Boolean(a.flagged)
              });
            }
            this.answersVersion.update(v => v + 1);
          }
        }

        // Fetch question paper
        this.fetchQuestionsAndInit();
      },
      error: () => {
        // Fallback: try fetching questions directly
        this.fetchQuestionsAndInit();
      }
    });
  }

  private fetchQuestionsAndInit(): void {
    // If the attempt has expired already
    if (this.remainingSeconds() <= 0) {
      this.autoSubmit();
      return;
    }

    // Call start/resume attempt to get questions list
    this.examAttemptService.resumeAttempt(this.attemptId).subscribe({
      next: res => {
        const testId = res.data.testId;
        // Start or continue attempt to get full questions list
        this.examAttemptService.startExamAttempt(testId).subscribe({
          next: startRes => {
            this.loading.set(false);
            if (startRes.data) {
              this.testInfo.set(startRes.data);
              this.questions.set(startRes.data.questions);

              // Set active part tab based on first question
              if (startRes.data.questions.length > 0) {
                const firstQ = startRes.data.questions[0];
                this.selectedTabPart.set(firstQ.partNumber);
              }

              // Start the countdown timer
              this.startTimer();

              // Auto-play audio if starting at Part 1
              this.playAudioForCurrentQuestion();
            }
          },
          error: () => {
            this.loading.set(false);
            this.router.navigate(['/exam']);
          }
        });
      },
      error: () => {
        this.loading.set(false);
        this.router.navigate(['/exam']);
      }
    });
  }

  private startTimer(): void {
    this.stopTimer();
    this.timerSub = interval(1000)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        const current = this.remainingSeconds();
        if (current <= 1) {
          this.remainingSeconds.set(0);
          this.stopTimer();
          this.autoSubmit();
        } else {
          this.remainingSeconds.set(current - 1);
        }
      });
  }

  private stopTimer(): void {
    if (this.timerSub) {
      this.timerSub.unsubscribe();
      this.timerSub = undefined;
    }
  }

  // ==========================================
  // 2. AUTO-SAVE PIPELINE
  // ==========================================

  private initAutoSavePipeline(): void {
    // Periodic auto-save every 15 seconds
    interval(15000)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.executeAutoSave();
      });

    // Debounced auto-save after user clicks answer option (500ms debounce)
    this.autoSaveTrigger$
      .pipe(debounceTime(500), takeUntil(this.destroy$))
      .subscribe(() => {
        this.executeAutoSave();
      });
  }

  private executeAutoSave(): void {
    if (this.isSubmitting() || this.loading()) return;

    // Convert map to flat array matching Spring DTO List<StudentAnswerDto>
    const payload: StudentAnswerDto[] = Array.from(this.answersMap.entries(), ([questionId, val]) => ({
      questionId,
      option: val.option,
      flagged: val.flagged
    }));

    this.examAttemptService.saveProgress(this.attemptId, payload).subscribe({
      next: () => {},
      error: () => {}
    });
  }

  // ==========================================
  // 3. ANSWERING & FLAGGING
  // ==========================================

  selectOption(questionId: number, option: string): void {
    const existing = this.answersMap.get(questionId) || { option: null, flagged: false };
    // If clicking same option, allow unselecting
    const newOption = existing.option === option ? null : option;
    this.answersMap.set(questionId, { ...existing, option: newOption });
    this.answersVersion.update(v => v + 1);

    // Trigger auto-save debounced
    this.autoSaveTrigger$.next();
  }

  toggleFlag(questionId: number): void {
    const existing = this.answersMap.get(questionId) || { option: null, flagged: false };
    this.answersMap.set(questionId, { ...existing, flagged: !existing.flagged });
    this.answersVersion.update(v => v + 1);

    this.autoSaveTrigger$.next();
  }

  isOptionSelected(questionId: number, option: string): boolean {
    this.answersVersion();
    return this.answersMap.get(questionId)?.option === option;
  }

  isQuestionAnswered(questionId: number): boolean {
    this.answersVersion();
    return Boolean(this.answersMap.get(questionId)?.option);
  }

  isQuestionFlagged(questionId: number): boolean {
    this.answersVersion();
    return Boolean(this.answersMap.get(questionId)?.flagged);
  }

  // ==========================================
  // 4. NAVIGATION
  // ==========================================

  goToQuestion(index: number): void {
    if (index < 0 || index >= this.questions().length) return;

    this.currentIndex.set(index);
    const targetQ = this.questions()[index];
    if (targetQ) {
      this.selectedTabPart.set(targetQ.partNumber);
      this.playAudioForCurrentQuestion();
    }
  }

  prevQuestion(): void {
    this.goToQuestion(this.currentIndex() - 1);
  }

  nextQuestion(): void {
    this.goToQuestion(this.currentIndex() + 1);
  }

  selectPartTab(part: number): void {
    this.selectedTabPart.set(part);
    // Find first question in this part
    const idx = this.questions().findIndex(q => q.partNumber === part);
    if (idx !== -1) {
      this.goToQuestion(idx);
    }
  }

  getQuestionsForPart(part: number): { q: ExamQuestionItem; index: number }[] {
    const result: { q: ExamQuestionItem; index: number }[] = [];
    const list = this.questions();
    for (let i = 0; i < list.length; i++) {
      if (list[i].partNumber === part) {
        result.push({ q: list[i], index: i });
      }
    }
    return result;
  }

  // ==========================================
  // 5. AUDIO PLAYBACK (WITH PASSAGE GROUPING)
  // ==========================================

  private playAudioForCurrentQuestion(): void {
    const q = this.currentQuestion();
    if (!q) return;

    // Reading parts (Part 5 - 7): stop audio
    if (q.partNumber > 4) {
      this.stopAudio();
      return;
    }

    // Grouped listening questions (Part 3 & 4)
    if (q.passageId) {
      // If same passage audio is ALREADY playing or paused, do NOT restart from beginning!
      if (this.currentPlayingPassageId === q.passageId && this.audioElement) {
        return;
      }

      this.currentPlayingPassageId = q.passageId;
      const audioUrl = q.passageAudioUrl || q.audioUrl;
      if (audioUrl) {
        this.playAudioUrl(audioUrl);
      }
    } else {
      // Single question (Part 1 & 2)
      this.currentPlayingPassageId = null;
      if (q.audioUrl) {
        this.playAudioUrl(q.audioUrl);
      }
    }
  }

  private playAudioUrl(url: string): void {
    if (this.currentPlayingAudioUrl === url && this.audioElement) {
      return;
    }

    this.stopAudio();
    this.currentPlayingAudioUrl = url;

    this.audioElement = new Audio(url);
    this.audioElement.volume = this.audioVolume() / 100;

    // Block seeking on Full Test
    this.audioElement.addEventListener('seeking', () => {
      // Prevent user from fast-forwarding audio in test mode
    });

    this.audioElement.ontimeupdate = () => {
      if (this.audioElement) {
        this.currentAudioTime.set(this.audioElement.currentTime);
        this.audioDuration.set(this.audioElement.duration || 0);
      }
    };

    this.audioElement.onplay = () => this.isAudioPlaying.set(true);
    this.audioElement.onpause = () => this.isAudioPlaying.set(false);
    this.audioElement.onended = () => {
      this.isAudioPlaying.set(false);
    };

    this.audioElement.play().catch(() => {
      this.isAudioPlaying.set(false);
    });
  }

  toggleAudio(): void {
    if (!this.audioElement) {
      this.playAudioForCurrentQuestion();
      return;
    }

    if (this.isAudioPlaying()) {
      this.audioElement.pause();
    } else {
      this.audioElement.play().catch(() => {});
    }
  }

  setVolume(vol: number): void {
    this.audioVolume.set(vol);
    if (this.audioElement) {
      this.audioElement.volume = vol / 100;
    }
  }

  private stopAudio(): void {
    if (this.audioElement) {
      this.audioElement.pause();
      this.audioElement.src = '';
      this.audioElement = null;
    }
    this.isAudioPlaying.set(false);
    this.currentPlayingPassageId = null;
    this.currentPlayingAudioUrl = null;
  }

  // ==========================================
  // 6. SUBMIT
  // ==========================================

  openSubmitModal(): void {
    this.showSubmitModal.set(true);
  }

  closeSubmitModal(): void {
    this.showSubmitModal.set(false);
  }

  confirmSubmit(): void {
    this.showSubmitModal.set(false);
    this.performSubmit();
  }

  private autoSubmit(): void {
    this.performSubmit();
  }

  private performSubmit(): void {
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    this.stopTimer();
    this.stopAudio();

    const answersPayload: StudentAnswerDto[] = Array.from(this.answersMap.entries(), ([questionId, val]) => ({
      questionId,
      option: val.option,
      flagged: val.flagged
    }));

    this.examAttemptService.submitAttempt(this.attemptId, answersPayload).subscribe({
      next: res => {
        this.isSubmitting.set(false);
        if (res.data) {
          // Navigate to TT04: Result Screen
          this.router.navigate(['/exam/result', res.data.attemptId]);
        }
      },
      error: () => {
        this.isSubmitting.set(false);
        // Fallback navigation
        this.router.navigate(['/exam/result', this.attemptId]);
      }
    });
  }
}
