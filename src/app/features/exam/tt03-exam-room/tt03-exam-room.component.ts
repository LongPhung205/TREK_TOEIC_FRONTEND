import { Component, OnInit, OnDestroy, HostListener, EventEmitter, Input, Output, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { interval, Subject, Subscription } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { resolveMediaUrl } from '../../../core/utils/media-url.util';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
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
  imports: [CommonModule, FormsModule, RouterModule, TranslatePipe],
  templateUrl: './tt03-exam-room.component.html',
  styleUrls: ['./tt03-exam-room.component.scss']
})
export class Tt03ExamRoomComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly examAttemptService = inject(ExamAttemptService);

  @Input() attemptId = 0;
  @Input() embedded = false;
  @Output() attemptCompleted = new EventEmitter<number>();
  @Output() closeEmbedded = new EventEmitter<void>();
  private readonly planId = Number(this.route.snapshot.queryParamMap.get('planId')) || null;
  private readonly planDay = Number(this.route.snapshot.queryParamMap.get('day')) || null;

  // Exam state
  readonly loading = signal<boolean>(true);
  readonly isSubmitting = signal<boolean>(false);
  readonly testInfo = signal<AttemptStartResponse | null>(null);
  readonly questions = signal<ExamQuestionItem[]>([]);
  readonly currentIndex = signal<number>(0);
  readonly selectedTabPart = signal<number>(1);
  readonly sheetTab = signal<number | 'ALL'>('ALL');
  readonly remainingSeconds = signal<number>(120 * 60);
  readonly textZoom = signal<number>(100);

  // Answers Map: questionId -> LocalAnswerState
  private readonly answersMap = new Map<number, LocalAnswerState>();
  readonly answersVersion = signal<number>(0); // bump to trigger computed signals

  // Audio state
  readonly isAudioPlaying = signal<boolean>(false);
  readonly audioAutoplayBlocked = signal<boolean>(false);
  readonly currentAudioTime = signal<number>(0);
  readonly audioDuration = signal<number>(0);
  readonly audioPlaybackRate = signal<number>(1.0);
  private audioElement: HTMLAudioElement | null = null;
  private currentPlayingPassageId: number | null = null;
  private currentPlayingAudioUrl: string | null = null;

  // Waveform pre-generated visual bar heights (36 bars)
  readonly waveformHeights: number[] = [
    8, 14, 22, 16, 10, 18, 26, 20, 12, 16, 24, 28, 18, 12, 22, 26, 14, 10,
    18, 24, 28, 20, 16, 22, 26, 18, 12, 14, 20, 24, 16, 10, 16, 22, 18, 10
  ];

  // Modals
  readonly showSubmitModal = signal<boolean>(false);
  readonly showAnswerSheetModal = signal<boolean>(false);
  readonly showExitModal = signal<boolean>(false);

  // Subscriptions & Timers
  private timerSub?: Subscription;
  private readonly destroy$ = new Subject<void>();
  private readonly autoSaveTrigger$ = new Subject<void>();

  // ==========================================
  // COMPUTED PROPERTIES
  // ==========================================

  readonly currentQuestion = computed(() => {
    const list = this.questions();
    const idx = this.currentIndex();
    return list[idx] || null;
  });

  readonly currentQuestionGroupRange = computed(() => {
    const list = this.questions();
    const index = this.currentIndex();
    const question = list[index];
    const key = question && !this.embedded ? this.getPassageGroupKey(question) : null;
    let start = index;
    let end = index;

    if (key) {
      while (start > 0 && this.getPassageGroupKey(list[start - 1]) === key) start--;
      while (end < list.length - 1 && this.getPassageGroupKey(list[end + 1]) === key) end++;
    }

    return { start, end };
  });

  readonly currentQuestionGroup = computed(() => {
    const { start, end } = this.currentQuestionGroupRange();
    return this.questions().slice(start, end + 1);
  });

  readonly groupAnsweredCount = computed(() => {
    this.answersVersion();
    return this.currentQuestionGroup().filter(question =>
      Boolean(this.answersMap.get(question.questionId)?.option)
    ).length;
  });

  readonly currentPartName = computed<string>(() => {
    const q = this.currentQuestion();
    if (!q) return 'Part 1: Photographs';
    switch (q.partNumber) {
      case 1:
        return 'Part 1: Photographs';
      case 2:
        return 'Part 2: Question - Response';
      case 3:
        return 'Part 3: Short Conversations';
      case 4:
        return 'Part 4: Short Talks';
      case 5:
        return 'Part 5: Incomplete Sentences';
      case 6:
        return 'Part 6: Text Completion';
      case 7:
        return 'Part 7: Reading Comprehension';
      default:
        return `Part ${q.partNumber}`;
    }
  });

  readonly displayImage = computed<string | null>(() => {
    const q = this.currentQuestion();
    if (!q) return null;

    // For Part 1 (Photographs): strictly single image
    if (q.partNumber === 1) {
      if (q.imageUrl && q.imageUrl.trim().length > 0) {
        return q.imageUrl.trim();
      }
      if (q.passageImageUrls && q.passageImageUrls.length > 0) {
        return q.passageImageUrls[0].trim();
      }
      return null;
    }

    // For other parts (Part 3, 4, 6, 7):
    if (q.imageUrl && q.imageUrl.trim().length > 0) {
      return q.imageUrl.trim();
    }
    if (q.passageImageUrls && q.passageImageUrls.length > 0) {
      return q.passageImageUrls[0].trim();
    }
    return null;
  });

  readonly passageAdditionalImages = computed<string[]>(() => {
    const q = this.currentQuestion();
    if (!q || q.partNumber <= 4) return [];

    const main = this.displayImage();
    const imageUrls = [q.imageUrl, ...(q.passageImageUrls ?? [])]
      .map(url => url?.trim())
      .filter((url): url is string => Boolean(url));

    return [...new Set(imageUrls)].filter(url => url !== main);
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

  readonly availableParts = computed<number[]>(() => {
    const parts = new Set<number>();
    for (const q of this.questions()) {
      parts.add(q.partNumber);
    }
    return Array.from(parts).sort((a, b) => a - b);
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

  readonly audioProgressPercent = computed(() => {
    const dur = this.audioDuration();
    if (dur <= 0) return 0;
    return Math.min(100, (this.currentAudioTime() / dur) * 100);
  });

  // ==========================================
  // LIFECYCLE
  // ==========================================

  ngOnInit(): void {
    if (!this.attemptId) this.attemptId = Number(this.route.snapshot.paramMap.get('attemptId'));
    if (!this.attemptId || isNaN(this.attemptId)) {
      this.leaveExamView();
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
  // KEYBOARD ACCESSIBILITY
  // ==========================================

  @HostListener('window:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    if (event.key === 'Escape') {
      if (this.showAnswerSheetModal()) this.closeAnswerSheetModal();
      if (this.showSubmitModal()) this.closeSubmitModal();
      if (this.showExitModal()) this.closeExitModal();
      return;
    }

    if (event.code === 'Space') {
      if (this.embedded) return;
      event.preventDefault();
      this.toggleAudio();
      return;
    }

    if (event.key === 'ArrowLeft') {
      if (this.embedded) return;
      event.preventDefault();
      const q = this.currentQuestion();
      if (q && q.partNumber <= 4 && this.audioElement) {
        this.seekRelative(-3);
      } else {
        this.prevQuestion();
      }
      return;
    }

    if (event.key === 'ArrowRight') {
      if (this.embedded) return;
      event.preventDefault();
      const q = this.currentQuestion();
      if (q && q.partNumber <= 4 && this.audioElement) {
        this.seekRelative(5);
      } else {
        this.nextQuestion();
      }
      return;
    }

    const q = this.currentQuestion();
    if (!q) return;

    const key = event.key.toUpperCase();
    if (key === 'A' || key === '1') {
      if (q.optionA) this.selectOption(q.questionId, 'A');
    } else if (key === 'B' || key === '2') {
      if (q.optionB) this.selectOption(q.questionId, 'B');
    } else if (key === 'C' || key === '3') {
      if (q.optionC) this.selectOption(q.questionId, 'C');
    } else if (key === 'D' || key === '4') {
      if (q.optionD && q.partNumber !== 2) this.selectOption(q.questionId, 'D');
    }
  }

  // ==========================================
  // 1. SESSION LOADING & TIMER
  // ==========================================

  private loadExamSession(): void {
    this.loading.set(true);

    this.examAttemptService.resumeAttempt(this.attemptId).subscribe({
      next: resumeRes => {
        const resumeData = resumeRes.data;
        if (resumeData) {
          this.remainingSeconds.set(resumeData.remainingSeconds);

          if (resumeData.answers) {
            for (const a of resumeData.answers) {
              this.answersMap.set(a.questionId, {
                option: a.option || null,
                flagged: Boolean(a.flagged)
              });
            }
            this.answersVersion.update(v => v + 1);
          }

          // If backend provided embedded questions, initialize immediately
          if (resumeData.questions && resumeData.questions.length > 0) {
            this.loading.set(false);
            this.questions.set(resumeData.questions);
            this.testInfo.set({
              attemptId: resumeData.attemptId,
              testId: resumeData.testId,
              testCode: resumeData.testCode,
              testTitle: resumeData.testTitle,
              mode: resumeData.mode,
              durationSeconds: 120 * 60,
              remainingSeconds: resumeData.remainingSeconds,
              startedAt: resumeData.startedAt,
              totalQuestions: resumeData.questions.length,
              questions: resumeData.questions
            });

            this.selectedTabPart.set(resumeData.questions[0].partNumber);
            this.startTimer();
            this.playAudioForCurrentQuestion();
            return;
          }
        }

        // Fallback: fetch questions via startExamAttempt
        this.fetchQuestionsAndInit();
      },
      error: () => {
        this.fetchQuestionsAndInit();
      }
    });
  }

  private fetchQuestionsAndInit(): void {
    if (this.remainingSeconds() <= 0) {
      this.autoSubmit();
      return;
    }

    this.examAttemptService.resumeAttempt(this.attemptId).subscribe({
      next: res => {
        const testId = res.data.testId;
        this.examAttemptService.startExamAttempt(testId).subscribe({
          next: startRes => {
            this.loading.set(false);
            if (startRes.data) {
              this.testInfo.set(startRes.data);
              this.questions.set(startRes.data.questions);

              if (startRes.data.questions.length > 0) {
                this.selectedTabPart.set(startRes.data.questions[0].partNumber);
              }

              this.startTimer();
              this.playAudioForCurrentQuestion();
            }
          },
          error: () => {
            this.loading.set(false);
            this.leaveExamView();
          }
        });
      },
      error: () => {
        this.loading.set(false);
        this.leaveExamView();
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
    interval(15000)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.executeAutoSave();
      });

    this.autoSaveTrigger$
      .pipe(debounceTime(400), takeUntil(this.destroy$))
      .subscribe(() => {
        this.executeAutoSave();
      });
  }

  private executeAutoSave(): void {
    if (this.isSubmitting() || this.loading()) return;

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
    const newOption = existing.option === option ? null : option;
    this.answersMap.set(questionId, { ...existing, option: newOption });
    this.answersVersion.update(v => v + 1);

    this.autoSaveTrigger$.next();
    if (this.embedded && newOption && (this.currentQuestion()?.partNumber ?? 0) > 4) {
      const selectedIndex = this.currentIndex();
      window.setTimeout(() => {
        if (this.currentIndex() === selectedIndex) this.goToQuestion(selectedIndex + 1);
      }, 350);
    }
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

  getQuestionAnswer(questionId: number): string | null {
    this.answersVersion();
    return this.answersMap.get(questionId)?.option || null;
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
    const previousIndex = this.embedded
      ? this.currentIndex() - 1
      : this.currentQuestionGroupRange().start - 1;
    this.goToQuestion(previousIndex);
  }

  nextQuestion(): void {
    const nextIndex = this.embedded
      ? this.currentIndex() + 1
      : this.currentQuestionGroupRange().end + 1;
    this.goToQuestion(nextIndex);
  }

  private getPassageGroupKey(question: ExamQuestionItem): string | null {
    if (![3, 4, 6, 7].includes(question.partNumber)) return null;
    if (question.passageId != null) return `${question.partNumber}:passage-${question.passageId}`;

    const fallback = question.passageText?.trim()
      || question.passageAudioUrl?.trim()
      || (question.partNumber <= 4 ? question.audioUrl?.trim() : '');
    return fallback
      ? `${question.partNumber}:${fallback}`
      : question.passageCode?.trim() || question.passageTitle?.trim()
        ? `${question.partNumber}:${question.passageCode?.trim() || question.passageTitle?.trim()}`
        : null;
  }

  setSheetTab(tab: number | 'ALL'): void {
    this.sheetTab.set(tab);
  }

  getQuestionsForSheet(): { q: ExamQuestionItem; index: number }[] {
    const tab = this.sheetTab();
    const list = this.questions();
    const result: { q: ExamQuestionItem; index: number }[] = [];

    for (let i = 0; i < list.length; i++) {
      if (tab === 'ALL' || list[i].partNumber === tab) {
        result.push({ q: list[i], index: i });
      }
    }
    return result;
  }

  jumpFromSheet(index: number): void {
    this.goToQuestion(index);
    this.closeAnswerSheetModal();
  }

  // ==========================================
  // 5. AUDIO PLAYBACK & WAVEFORM
  // ==========================================

  private playAudioForCurrentQuestion(): void {
    const q = this.currentQuestion();
    if (!q) return;

    if (q.partNumber > 4) {
      this.stopAudio();
      return;
    }

    if (q.passageId) {
      if (this.currentPlayingPassageId === q.passageId && this.audioElement) {
        const audioUrl = resolveMediaUrl(q.passageAudioUrl || q.audioUrl);
        if (this.embedded && this.audioElement.ended && audioUrl) this.playAudioUrl(audioUrl);
        return;
      }

      this.currentPlayingPassageId = q.passageId;
      const audioUrl = resolveMediaUrl(q.passageAudioUrl || q.audioUrl);
      if (audioUrl) {
        this.playAudioUrl(audioUrl);
      }
    } else {
      this.currentPlayingPassageId = null;
      const audioUrl = resolveMediaUrl(q.audioUrl);
      if (audioUrl) {
        this.playAudioUrl(audioUrl);
      }
    }
  }

  private playAudioUrl(url: string): void {
    if (this.currentPlayingAudioUrl === url && this.audioElement) {
      if (this.embedded && this.audioElement.ended) {
        this.audioElement.currentTime = 0;
        this.currentAudioTime.set(0);
        this.audioElement.play()
          .then(() => this.audioAutoplayBlocked.set(false))
          .catch(() => {
            this.isAudioPlaying.set(false);
            this.audioAutoplayBlocked.set(true);
          });
      }
      return;
    }

    this.stopAudio();
    this.currentPlayingAudioUrl = url;

    this.audioElement = new Audio(url);
    this.audioElement.playbackRate = this.audioPlaybackRate();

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
      if (!this.embedded) return;
      const nextIndex = this.currentIndex() + 1;
      if (nextIndex < this.questions().length) this.goToQuestion(nextIndex);
    };

    this.audioElement.play().then(() => this.audioAutoplayBlocked.set(false)).catch(() => {
      this.isAudioPlaying.set(false);
      this.audioAutoplayBlocked.set(this.embedded);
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

  enableLiveAudio(): void {
    if (!this.audioElement) {
      this.playAudioForCurrentQuestion();
      return;
    }
    this.audioElement.play().then(() => this.audioAutoplayBlocked.set(false))
      .catch(() => this.audioAutoplayBlocked.set(true));
  }

  seekRelative(seconds: number): void {
    if (!this.audioElement) return;
    const dur = this.audioDuration();
    const target = Math.max(0, Math.min(dur || 9999, this.audioElement.currentTime + seconds));
    this.audioElement.currentTime = target;
    this.currentAudioTime.set(target);
  }

  seekToPercent(event: MouseEvent): void {
    if (!this.audioElement || this.audioDuration() <= 0) return;
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const percent = Math.max(0, Math.min(1, clickX / rect.width));
    const seekTime = percent * this.audioDuration();

    this.audioElement.currentTime = seekTime;
    this.currentAudioTime.set(seekTime);
  }

  togglePlaybackRate(): void {
    const rates = [1.0, 1.25, 1.5, 0.75];
    const current = this.audioPlaybackRate();
    const nextIdx = (rates.indexOf(current) + 1) % rates.length;
    const nextRate = rates[nextIdx];

    this.audioPlaybackRate.set(nextRate);
    if (this.audioElement) {
      this.audioElement.playbackRate = nextRate;
    }
  }

  formatTime(seconds: number): string {
    if (!seconds || isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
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
  // 6. TEXT ZOOM
  // ==========================================

  zoomIn(): void {
    if (this.textZoom() < 130) {
      this.textZoom.update(z => z + 10);
    }
  }

  zoomOut(): void {
    if (this.textZoom() > 80) {
      this.textZoom.update(z => z - 10);
    }
  }

  // ==========================================
  // 7. MODALS
  // ==========================================

  openAnswerSheetModal(): void {
    this.showAnswerSheetModal.set(true);
  }

  closeAnswerSheetModal(): void {
    this.showAnswerSheetModal.set(false);
  }

  openExitModal(): void {
    this.showExitModal.set(true);
  }

  closeExitModal(): void {
    this.showExitModal.set(false);
  }

  confirmExit(): void {
    this.stopAudio();
    this.stopTimer();
    this.leaveExamView();
  }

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
          this.navigateAfterSubmit(res.data.attemptId);
        }
      },
      error: () => {
        this.isSubmitting.set(false);
        this.navigateAfterSubmit(this.attemptId);
      }
    });
  }

  private navigateAfterSubmit(attemptId: number): void {
    if (this.embedded) {
      this.attemptCompleted.emit(attemptId);
      return;
    }
    const context = { queryParams: { planId: this.planId, day: this.planDay } };
    if (this.planId && this.planDay && this.testInfo()?.mode === 'PRACTICE_REMEDIATION') {
      this.router.navigate(['/exam/learning-plan', this.planId], { queryParams: { day: this.planDay, updated: 1 } });
      return;
    }
    this.router.navigate(['/exam/result', attemptId], this.planId ? context : undefined);
  }

  private leaveExamView(): void {
    if (this.embedded) this.closeEmbedded.emit();
    else this.router.navigate(['/exam']);
  }
}
