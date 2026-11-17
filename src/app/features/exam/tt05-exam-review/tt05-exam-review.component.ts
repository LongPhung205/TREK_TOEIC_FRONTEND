import { Component, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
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
  readonly loading = signal<boolean>(true);
  readonly reviewData = signal<AttemptReviewResponse | null>(null);

  // Filters & State
  readonly filterMode = signal<FilterMode>('ALL');
  readonly selectedQuestionId = signal<number | null>(null);
  readonly expandedTranscripts = signal<Set<number>>(new Set());

  // Audio snippet player
  private audioElement: HTMLAudioElement | null = null;
  readonly activeAudioQuestionId = signal<number | null>(null);
  readonly isAudioPlaying = signal<boolean>(false);

  // Computed questions
  readonly allQuestions = computed(() => this.reviewData()?.questions || []);

  readonly filteredQuestions = computed(() => {
    const list = this.allQuestions();
    const mode = this.filterMode();
    if (mode === 'WRONG') {
      return list.filter(q => !q.isCorrect);
    }
    if (mode === 'FLAGGED') {
      return list.filter(q => q.isFlagged);
    }
    return list;
  });

  readonly wrongCount = computed(() => {
    return this.allQuestions().filter(q => !q.isCorrect).length;
  });

  readonly flaggedCount = computed(() => {
    return this.allQuestions().filter(q => q.isFlagged).length;
  });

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

  loadReview(): void {
    this.loading.set(true);
    this.examAttemptService.getAttemptReview(this.attemptId).subscribe({
      next: res => {
        this.loading.set(false);
        if (res.data) {
          this.reviewData.set(res.data);
          if (res.data.questions && res.data.questions.length > 0) {
            this.selectedQuestionId.set(res.data.questions[0].questionId);
          }
        }
      },
      error: () => {
        this.loading.set(false);
        this.router.navigate(['/exam']);
      }
    });
  }

  setFilter(mode: FilterMode): void {
    this.filterMode.set(mode);
  }

  scrollToQuestion(questionId: number): void {
    this.selectedQuestionId.set(questionId);
    const element = document.getElementById(`question-card-${questionId}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  toggleTranscript(questionId: number): void {
    this.expandedTranscripts.update(set => {
      const next = new Set(set);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
  }

  isTranscriptExpanded(questionId: number): boolean {
    return this.expandedTranscripts().has(questionId);
  }

  getDisplayImage(q: QuestionReviewItem): string | null {
    if (q.partNumber === 1) {
      if (q.imageUrl && q.imageUrl.trim().length > 0) {
        return q.imageUrl.trim();
      }
      if (q.passageImageUrls && q.passageImageUrls.length > 0) {
        return q.passageImageUrls[0].trim();
      }
      return null;
    }

    if (q.imageUrl && q.imageUrl.trim().length > 0) {
      return q.imageUrl.trim();
    }
    if (q.passageImageUrls && q.passageImageUrls.length > 0) {
      return q.passageImageUrls[0].trim();
    }
    return null;
  }

  getAdditionalPassageImages(q: QuestionReviewItem): string[] {
    if (q.partNumber <= 4) return [];

    const main = this.getDisplayImage(q);
    if (!q.passageImageUrls || q.passageImageUrls.length <= 1) return [];

    return q.passageImageUrls
      .map(url => url.trim())
      .filter(url => url.length > 0 && url !== main);
  }

  playAudioSnippet(q: QuestionReviewItem): void {
    const url = q.passageAudioUrl || q.audioUrl;
    if (!url) return;

    if (this.activeAudioQuestionId() === q.questionId && this.isAudioPlaying()) {
      this.stopAudio();
      return;
    }

    this.stopAudio();
    this.activeAudioQuestionId.set(q.questionId);
    this.isAudioPlaying.set(true);

    this.audioElement = new Audio(url);
    this.audioElement.onended = () => {
      this.activeAudioQuestionId.set(null);
      this.isAudioPlaying.set(false);
    };
    this.audioElement.onerror = () => {
      this.activeAudioQuestionId.set(null);
      this.isAudioPlaying.set(false);
    };
    this.audioElement.play().catch(() => {
      this.activeAudioQuestionId.set(null);
      this.isAudioPlaying.set(false);
    });
  }

  private stopAudio(): void {
    if (this.audioElement) {
      this.audioElement.pause();
      this.audioElement.src = '';
      this.audioElement = null;
    }
    this.activeAudioQuestionId.set(null);
    this.isAudioPlaying.set(false);
  }

  goBackToResult(): void {
    this.router.navigate(['/exam/result', this.attemptId]);
  }
}
