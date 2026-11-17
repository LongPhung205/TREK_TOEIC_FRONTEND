import { Component, OnInit, OnDestroy, HostListener, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { AttemptReviewResponse, QuestionReviewItem } from '../../../core/models/exam-attempt.model';

type FilterMode = 'ALL' | 'WRONG' | 'FLAGGED';

@Component({
  selector: 'app-tt05-exam-review',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './tt05-exam-review.component.html',
  styleUrls: ['./tt05-exam-review.component.scss']
})
export class Tt05ExamReviewComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly examAttemptService = inject(ExamAttemptService);

  readonly attemptId = Number(this.route.snapshot.paramMap.get('attemptId'));

  // Main state
  readonly loading = signal<boolean>(true);
  readonly reviewData = signal<AttemptReviewResponse | null>(null);
  readonly currentIndex = signal<number>(0);
  readonly filterMode = signal<FilterMode>('ALL');
  readonly selectedPartFilter = signal<number | 'ALL'>('ALL');
  readonly textZoom = signal<number>(100);

  // Modals & UI toggles
  readonly showMatrixModal = signal<boolean>(false);
  readonly expandedTranscript = signal<boolean>(false);
  readonly isStartingPractice = signal<boolean>(false);

  // Audio snippet player
  readonly isAudioPlaying = signal<boolean>(false);
  readonly currentAudioTime = signal<number>(0);
  readonly audioDuration = signal<number>(0);
  readonly audioPlaybackRate = signal<number>(1.0);
  private audioElement: HTMLAudioElement | null = null;
  private currentPlayingPassageId: number | null = null;
  private currentPlayingAudioUrl: string | null = null;

  // Pre-calculated waveform bar heights (36 bars)
  readonly waveformHeights: number[] = [
    8, 14, 22, 16, 10, 18, 26, 20, 12, 16, 24, 28, 18, 12, 22, 26, 14, 10,
    18, 24, 28, 20, 16, 22, 26, 18, 12, 14, 20, 24, 16, 10, 16, 22, 18, 10
  ];

  // ==========================================
  // COMPUTED PROPERTIES
  // ==========================================

  readonly allQuestions = computed(() => this.reviewData()?.questions || []);

  readonly correctCount = computed(() => {
    return this.allQuestions().filter(q => q.isCorrect).length;
  });

  readonly wrongCount = computed(() => {
    return this.allQuestions().filter(q => !q.isCorrect && q.selectedOption).length;
  });

  readonly unattemptedCount = computed(() => {
    return this.allQuestions().filter(q => !q.selectedOption).length;
  });

  readonly flaggedCount = computed(() => {
    return this.allQuestions().filter(q => q.isFlagged).length;
  });

  readonly availableParts = computed<number[]>(() => {
    const parts = new Set<number>();
    for (const q of this.allQuestions()) {
      parts.add(q.partNumber);
    }
    return Array.from(parts).sort((a, b) => a - b);
  });

  readonly filteredQuestions = computed(() => {
    let list = this.allQuestions();
    const mode = this.filterMode();

    if (mode === 'WRONG') {
      list = list.filter(q => !q.isCorrect);
    } else if (mode === 'FLAGGED') {
      list = list.filter(q => q.isFlagged);
    }

    const part = this.selectedPartFilter();
    if (part !== 'ALL') {
      list = list.filter(q => q.partNumber === part);
    }

    return list;
  });

  readonly currentQuestion = computed(() => {
    const list = this.filteredQuestions();
    const idx = this.currentIndex();
    return list[idx] || null;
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

  // Deduplicated Single Image: For clusters (Part 3/4/6/7) or Part 1, strictly 1 image is returned
  readonly displayImage = computed<string | null>(() => {
    const q = this.currentQuestion();
    if (!q) return null;

    // Part 1: strictly single image
    if (q.partNumber === 1) {
      if (q.imageUrl && q.imageUrl.trim().length > 0) {
        return q.imageUrl.trim();
      }
      if (q.passageImageUrls && q.passageImageUrls.length > 0) {
        return q.passageImageUrls[0].trim();
      }
      return null;
    }

    // Cluster questions (Part 3, 4, 6, 7): prioritize passage image so all questions in the cluster share the single image
    if (q.passageImageUrls && q.passageImageUrls.length > 0) {
      return q.passageImageUrls[0].trim();
    }
    if (q.imageUrl && q.imageUrl.trim().length > 0) {
      return q.imageUrl.trim();
    }
    return null;
  });

  readonly passageAdditionalImages = computed<string[]>(() => {
    const q = this.currentQuestion();
    if (!q || q.partNumber <= 4) return []; // Listening parts strictly 1 image

    const main = this.displayImage();
    if (!q.passageImageUrls || q.passageImageUrls.length <= 1) return [];

    return q.passageImageUrls
      .map(url => url.trim())
      .filter(url => url.length > 0 && url !== main);
  });

  readonly audioProgressPercent = computed(() => {
    const dur = this.audioDuration();
    if (dur <= 0) return 0;
    return Math.min(100, (this.currentAudioTime() / dur) * 100);
  });

  // ==========================================
  // LIFECYCLE
  // ==========================================

  ngOnInit(): void {
    if (!this.attemptId || isNaN(this.attemptId)) {
      this.router.navigate(['/exam']);
      return;
    }

    this.loadReview();
  }

  ngOnDestroy(): void {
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
      if (this.showMatrixModal()) this.closeMatrixModal();
      return;
    }

    if (event.code === 'Space') {
      event.preventDefault();
      this.toggleAudio();
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      const q = this.currentQuestion();
      if (q && q.partNumber <= 4 && this.audioElement && this.isAudioPlaying()) {
        this.seekRelative(-3);
      } else {
        this.prevQuestion();
      }
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      const q = this.currentQuestion();
      if (q && q.partNumber <= 4 && this.audioElement && this.isAudioPlaying()) {
        this.seekRelative(5);
      } else {
        this.nextQuestion();
      }
      return;
    }
  }

  // ==========================================
  // DATA LOADING
  // ==========================================

  loadReview(): void {
    this.loading.set(true);
    this.examAttemptService.getAttemptReview(this.attemptId).subscribe({
      next: res => {
        this.loading.set(false);
        if (res.data) {
          this.reviewData.set(res.data);
          this.currentIndex.set(0);
        }
      },
      error: () => {
        this.loading.set(false);
        this.router.navigate(['/exam']);
      }
    });
  }

  // ==========================================
  // NAVIGATION & FILTERS
  // ==========================================

  goToQuestion(index: number): void {
    if (index < 0 || index >= this.filteredQuestions().length) return;
    this.currentIndex.set(index);
    this.playAudioForCurrentQuestion();
  }

  prevQuestion(): void {
    if (this.currentIndex() > 0) {
      this.goToQuestion(this.currentIndex() - 1);
    }
  }

  nextQuestion(): void {
    if (this.currentIndex() < this.filteredQuestions().length - 1) {
      this.goToQuestion(this.currentIndex() + 1);
    }
  }

  setFilter(mode: FilterMode): void {
    this.filterMode.set(mode);
    this.currentIndex.set(0);
  }

  setPartFilter(part: number | 'ALL'): void {
    this.selectedPartFilter.set(part);
    this.currentIndex.set(0);
  }

  openMatrixModal(): void {
    this.showMatrixModal.set(true);
  }

  closeMatrixModal(): void {
    this.showMatrixModal.set(false);
  }

  jumpFromModal(targetDisplayOrder: number): void {
    // Find index in current filtered list
    const idx = this.filteredQuestions().findIndex(q => q.displayOrder === targetDisplayOrder);
    if (idx !== -1) {
      this.goToQuestion(idx);
    } else {
      // If question was filtered out, switch filter to ALL and find index
      this.filterMode.set('ALL');
      this.selectedPartFilter.set('ALL');
      const allIdx = this.allQuestions().findIndex(q => q.displayOrder === targetDisplayOrder);
      if (allIdx !== -1) {
        this.goToQuestion(allIdx);
      }
    }
    this.closeMatrixModal();
  }

  toggleTranscript(): void {
    this.expandedTranscript.update(v => !v);
  }

  // ==========================================
  // AUDIO PLAYBACK & WAVEFORM
  // ==========================================

  private playAudioForCurrentQuestion(): void {
    const q = this.currentQuestion();
    if (!q || q.partNumber > 4) {
      this.stopAudio();
      return;
    }

    const audioUrl = q.passageAudioUrl || q.audioUrl;
    if (!audioUrl) {
      this.stopAudio();
      return;
    }

    // If same passage audio is ALREADY playing or loaded, don't restart from 0
    if (q.passageId && this.currentPlayingPassageId === q.passageId && this.audioElement) {
      return;
    }

    this.stopAudio();
    this.currentPlayingPassageId = q.passageId || null;
    this.currentPlayingAudioUrl = audioUrl;

    this.audioElement = new Audio(audioUrl);
    this.audioElement.playbackRate = this.audioPlaybackRate();

    this.audioElement.ontimeupdate = () => {
      if (this.audioElement) {
        this.currentAudioTime.set(this.audioElement.currentTime);
        this.audioDuration.set(this.audioElement.duration || 0);
      }
    };

    this.audioElement.onplay = () => this.isAudioPlaying.set(true);
    this.audioElement.onpause = () => this.isAudioPlaying.set(false);
    this.audioElement.onended = () => this.isAudioPlaying.set(false);

    this.audioElement.play().catch(() => {
      this.isAudioPlaying.set(false);
    });
  }

  toggleAudio(): void {
    const q = this.currentQuestion();
    if (!q || q.partNumber > 4) return;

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
  // TEXT ZOOM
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
  // PRACTICE WRONG QUESTIONS
  // ==========================================

  startPracticeWrong(): void {
    const data = this.reviewData();
    if (!data || this.isStartingPractice()) return;

    const wrongIds = data.questions
      .filter(q => !q.isCorrect)
      .map(q => q.questionId);

    if (wrongIds.length === 0) return;

    this.isStartingPractice.set(true);
    this.stopAudio();

    this.examAttemptService.startPracticeAttempt({
      testId: data.testId,
      questionIds: wrongIds
    }).subscribe({
      next: res => {
        this.isStartingPractice.set(false);
        if (res.data) {
          this.router.navigate(['/exam/take', res.data.attemptId]);
        }
      },
      error: () => {
        this.isStartingPractice.set(false);
      }
    });
  }

  goBackToResult(): void {
    this.stopAudio();
    this.router.navigate(['/exam/result', this.attemptId]);
  }
}
