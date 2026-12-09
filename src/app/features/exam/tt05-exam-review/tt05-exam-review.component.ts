import { Component, OnInit, OnDestroy, HostListener, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { resolveMediaUrl } from '../../../core/utils/media-url.util';
import { AttemptReviewResponse, QuestionReviewItem } from '../../../core/models/exam-attempt.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { RagChatLauncherService } from '../../../shared/services/rag-chat-launcher.service';

type FilterMode = 'ALL' | 'WRONG' | 'FLAGGED';

export type ExamReviewQuestion = QuestionReviewItem;

export interface ReviewQuestionCluster {
  clusterId: string;
  partNumber: number;
  partName: string;
  section: string;
  displayRangeText: string;
  startOrder: number;
  endOrder: number;
  questions: ExamReviewQuestion[];
  audioUrl?: string | null;
  displayImage?: string | null;
  additionalImages: string[];
  passageText?: string | null;
  passageTitle?: string | null;
  sharedTranscript?: string | null;
  sharedTranslation?: string | null;
  sharedSummary?: string | null;
  sharedRawExplanation?: string | null;
}

export function parseQuestionExplanation(rawText: string | null | undefined): {
  questionSpecific: string;
  sharedExplanation: string | null;
} {
  if (!rawText) return { questionSpecific: '', sharedExplanation: null };
  const text = rawText.trim();

  // Pattern 1: has range pattern like "\n\n32-34\n\n" or "\n32-34\n"
  const rangeMatch = text.match(/(?:\r?\n){2,}\s*(\d{1,3}\s*-\s*\d{1,3})\s*(?:\r?\n)+/);
  if (rangeMatch && rangeMatch.index !== undefined) {
    const specific = text.slice(0, rangeMatch.index).trim();
    const shared = text.slice(rangeMatch.index).trim();
    return { questionSpecific: specific, sharedExplanation: shared };
  }

  // Pattern 2: has "Lời dịch:" or "Bản dịch:" or "Transcript:" or "Tóm Tắt:"
  const transMatch = text.match(/(?:\r?\n){2,}\s*(Lời dịch|Bản dịch|Transcript|Tóm Tắt)\s*:/i);
  if (transMatch && transMatch.index !== undefined) {
    const specific = text.slice(0, transMatch.index).trim();
    const shared = text.slice(transMatch.index).trim();
    return { questionSpecific: specific, sharedExplanation: shared };
  }

  // Pattern 3: Separator after option (D)
  const optDMatch = text.match(/\(D\)[^\r\n]*(?:\r?\n){2,}/);
  if (optDMatch && optDMatch.index !== undefined) {
    const splitPoint = optDMatch.index + optDMatch[0].length;
    const afterD = text.slice(splitPoint).trim();
    if (afterD.length > 40) {
      return { questionSpecific: text.slice(0, splitPoint).trim(), sharedExplanation: afterD };
    }
  }

  return { questionSpecific: text, sharedExplanation: null };
}

export function parseSharedPassage(shared: string | null | undefined): {
  transcript: string | null;
  translation: string | null;
  summary: string | null;
  raw: string | null;
} {
  if (!shared) return { transcript: null, translation: null, summary: null, raw: null };

  let transcript: string | null = null;
  let translation: string | null = null;
  let summary: string | null = null;

  // Check for Tóm Tắt
  const summaryIdx = shared.search(/(?:\r?\n)+\s*Tóm Tắt\s*:/i);
  let beforeSummary = shared;
  if (summaryIdx !== -1) {
    summary = shared.slice(summaryIdx).replace(/^[\r\n\s]*Tóm Tắt\s*:\s*/i, '').trim();
    beforeSummary = shared.slice(0, summaryIdx).trim();
  }

  // Check for Lời dịch or Bản dịch
  const transIdx = beforeSummary.search(/(?:\r?\n)+\s*(Lời dịch|Bản dịch)\s*:/i);
  if (transIdx !== -1) {
    translation = beforeSummary.slice(transIdx).replace(/^[\r\n\s]*(Lời dịch|Bản dịch)\s*:\s*/i, '').trim();
    transcript = beforeSummary.slice(0, transIdx).replace(/^[\r\n\s]*\d{1,3}\s*-\s*\d{1,3}[\r\n\s]*/i, '').trim();
  } else {
    // If no explicit "Lời dịch:", check if beforeSummary contains range header
    translation = beforeSummary.replace(/^[\r\n\s]*\d{1,3}\s*-\s*\d{1,3}[\r\n\s]*/i, '').trim();
  }

  return { transcript, translation, summary, raw: shared };
}

@Component({
  selector: 'app-tt05-exam-review',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, TranslatePipe],
  templateUrl: './tt05-exam-review.component.html',
  styleUrls: ['./tt05-exam-review.component.scss']
})
export class Tt05ExamReviewComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly examAttemptService = inject(ExamAttemptService);
  private readonly ragChatLauncher = inject(RagChatLauncherService);

  readonly attemptId = Number(this.route.snapshot.paramMap.get('attemptId'));

  // Main state
  readonly loading = signal<boolean>(true);
  readonly reviewData = signal<AttemptReviewResponse | null>(null);
  readonly currentClusterIndex = signal<number>(0);
  readonly filterMode = signal<FilterMode>('ALL');
  readonly selectedPartFilter = signal<number | 'ALL'>('ALL');
  readonly textZoom = signal<number>(100);

  // Modals & UI toggles
  readonly showMatrixModal = signal<boolean>(false);
  readonly expandedTranscript = signal<boolean>(true);
  readonly isStartingPractice = signal<boolean>(false);

  // Audio snippet player
  readonly isAudioPlaying = signal<boolean>(false);
  readonly currentAudioTime = signal<number>(0);
  readonly audioDuration = signal<number>(0);
  readonly audioPlaybackRate = signal<number>(1.0);
  private audioElement: HTMLAudioElement | null = null;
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

  readonly matrixQuestions = computed(() => {
    const part = this.selectedPartFilter();
    const questions = this.allQuestions();
    return part === 'ALL' ? questions : questions.filter(question => question.partNumber === part);
  });

  readonly matrixCorrectCount = computed(() => this.matrixQuestions().filter(question => question.isCorrect).length);
  readonly matrixWrongCount = computed(() => this.matrixQuestions().filter(question => !question.isCorrect && question.selectedOption).length);
  readonly matrixUnattemptedCount = computed(() => this.matrixQuestions().filter(question => !question.selectedOption).length);
  readonly matrixFlaggedCount = computed(() => this.matrixQuestions().filter(question => question.isFlagged).length);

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

  // Group questions into Clusters (Single question for Part 1, 2, 5; Grouped for Part 3, 4, 6, 7)
  readonly allClusters = computed<ReviewQuestionCluster[]>(() => {
    const questions = this.allQuestions();
    if (questions.length === 0) return [];

    const clusters: ReviewQuestionCluster[] = [];
    let currentGroup: ExamReviewQuestion[] = [];

    const flushGroup = () => {
      if (currentGroup.length === 0) return;
      const first = currentGroup[0];
      const last = currentGroup[currentGroup.length - 1];

      // Audio URL: first question with audio or passageAudio
      const audioUrl = currentGroup.find(q => q.passageAudioUrl || q.audioUrl)?.passageAudioUrl
        || currentGroup.find(q => q.passageAudioUrl || q.audioUrl)?.audioUrl
        || null;

      // Display image: strictly single image per cluster
      let displayImage: string | null = null;
      if (first.partNumber === 1) {
        displayImage = first.imageUrl?.trim() || first.passageImageUrls?.[0]?.trim() || null;
      } else {
        displayImage = first.passageImageUrls?.[0]?.trim() || first.imageUrl?.trim() || null;
      }

      // Additional images (Part 7 multi-text graphics)
      const additionalImages = first.passageImageUrls
        ? first.passageImageUrls
            .map(u => u.trim())
            .filter(u => u.length > 0 && u !== displayImage)
        : [];

      // Find shared explanation across questions in currentGroup
      let sharedRaw: string | null = null;
      for (let i = currentGroup.length - 1; i >= 0; i--) {
        const parsed = parseQuestionExplanation(currentGroup[i].explanation);
        if (parsed.sharedExplanation) {
          sharedRaw = parsed.sharedExplanation;
          break;
        }
      }

      const parsedShared = parseSharedPassage(sharedRaw);
      const explicitTranscript = currentGroup.find(q => q.transcript && q.transcript.trim().length > 0)?.transcript?.trim() || null;
      const sharedTranscript = explicitTranscript || parsedShared.transcript;

      const partName = this.getPartName(first.partNumber);
      const displayRangeText = currentGroup.length === 1
        ? `Câu ${first.displayOrder}`
        : `Câu ${first.displayOrder} - ${last.displayOrder}`;

      clusters.push({
        clusterId: first.passageId ? `passage-${first.passageId}` : `q-${first.displayOrder}`,
        partNumber: first.partNumber,
        partName,
        section: first.section || (first.partNumber <= 4 ? 'LISTENING' : 'READING'),
        displayRangeText,
        startOrder: first.displayOrder,
        endOrder: last.displayOrder,
        questions: [...currentGroup],
        audioUrl,
        displayImage,
        additionalImages,
        passageText: first.passageText || null,
        passageTitle: first.passageTitle || null,
        sharedTranscript,
        sharedTranslation: parsedShared.translation,
        sharedSummary: parsedShared.summary,
        sharedRawExplanation: sharedRaw
      });

      currentGroup = [];
    };

    for (const q of questions) {
      if (currentGroup.length === 0) {
        currentGroup.push(q);
        continue;
      }

      const prev = currentGroup[currentGroup.length - 1];

      // Decision: does `q` belong to `prev`'s cluster?
      let belongsToSame = false;

      // Part 1, 2, 5 are strictly single questions
      if (q.partNumber <= 2 || q.partNumber === 5) {
        belongsToSame = false;
      } else if (q.partNumber === prev.partNumber) {
        if (q.passageId && prev.passageId) {
          belongsToSame = q.passageId === prev.passageId;
        } else if (q.passageAudioUrl && prev.passageAudioUrl) {
          belongsToSame = q.passageAudioUrl === prev.passageAudioUrl;
        } else if (q.partNumber === 3 || q.partNumber === 4) {
          belongsToSame = currentGroup.length < 3;
        } else if (q.partNumber === 6) {
          belongsToSame = currentGroup.length < 4;
        }
      }

      if (belongsToSame) {
        currentGroup.push(q);
      } else {
        flushGroup();
        currentGroup.push(q);
      }
    }

    flushGroup();
    return clusters;
  });

  readonly filteredClusters = computed<ReviewQuestionCluster[]>(() => {
    let list = this.allClusters();
    const mode = this.filterMode();

    if (mode === 'WRONG') {
      list = list.filter(c => c.questions.some(q => !q.isCorrect));
    } else if (mode === 'FLAGGED') {
      list = list.filter(c => c.questions.some(q => q.isFlagged));
    }

    const part = this.selectedPartFilter();
    if (part !== 'ALL') {
      list = list.filter(c => c.partNumber === part);
    }

    return list;
  });

  readonly currentCluster = computed<ReviewQuestionCluster | null>(() => {
    const list = this.filteredClusters();
    const idx = this.currentClusterIndex();
    return list[idx] || null;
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

    if (event.code === 'Space') {
      const cluster = this.currentCluster();
      if (cluster && cluster.partNumber <= 4) {
        event.preventDefault();
        this.toggleAudio();
      }
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.prevCluster();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.nextCluster();
    } else if (event.key === 'Escape') {
      if (this.showMatrixModal()) {
        this.closeMatrixModal();
      }
    }
  }

  // ==========================================
  // DATA LOADING
  // ==========================================

  loadReview(): void {
    this.loading.set(true);
    this.examAttemptService.getAttemptReview(this.attemptId).subscribe({
      next: (res) => {
        this.reviewData.set(res.data);
        this.loading.set(false);
        this.currentClusterIndex.set(0);
        setTimeout(() => this.playAudioForCurrentCluster(), 200);
      },
      error: () => {
        this.loading.set(false);
        this.router.navigate(['/exam']);
      }
    });
  }

  isQuestionInCurrentCluster(questionId: number): boolean {
    const cluster = this.currentCluster();
    if (!cluster) return false;
    return cluster.questions.some(item => item.questionId === questionId);
  }

  // ==========================================
  // NAVIGATION & CLUSTER CONTROLS
  // ==========================================

  prevCluster(): void {
    if (this.currentClusterIndex() > 0) {
      this.goToCluster(this.currentClusterIndex() - 1);
    }
  }

  nextCluster(): void {
    if (this.currentClusterIndex() < this.filteredClusters().length - 1) {
      this.goToCluster(this.currentClusterIndex() + 1);
    }
  }

  goToCluster(idx: number): void {
    this.currentClusterIndex.set(idx);
    this.playAudioForCurrentCluster();
  }

  setFilter(mode: FilterMode): void {
    this.filterMode.set(mode);
    this.currentClusterIndex.set(0);
    this.playAudioForCurrentCluster();
  }

  setPartFilter(part: number | 'ALL'): void {
    this.selectedPartFilter.set(part);
    this.currentClusterIndex.set(0);
    this.playAudioForCurrentCluster();
  }

  openMatrixModal(): void {
    this.showMatrixModal.set(true);
  }

  closeMatrixModal(): void {
    this.showMatrixModal.set(false);
  }

  jumpFromModal(targetDisplayOrder: number): void {
    const clusters = this.filteredClusters();
    const foundIdx = clusters.findIndex(c =>
      c.questions.some(q => q.displayOrder === targetDisplayOrder)
    );

    if (foundIdx !== -1) {
      this.goToCluster(foundIdx);
    } else {
      // If question was filtered out, switch filter to ALL
      this.filterMode.set('ALL');
      this.selectedPartFilter.set('ALL');
      const allClusters = this.allClusters();
      const allIdx = allClusters.findIndex(c =>
        c.questions.some(q => q.displayOrder === targetDisplayOrder)
      );
      if (allIdx !== -1) {
        this.goToCluster(allIdx);
      }
    }

    this.closeMatrixModal();

    setTimeout(() => {
      const card = document.getElementById(`question-card-${targetDisplayOrder}`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 150);
  }

  toggleTranscript(): void {
    this.expandedTranscript.update(v => !v);
  }

  getSpecificExplanation(q: ExamReviewQuestion): string {
    const parsed = parseQuestionExplanation(q.explanation);
    return parsed.questionSpecific || q.explanation || '';
  }

  askAiAboutQuestion(q: ExamReviewQuestion): void {
    const data = this.reviewData();
    if (!data) return;

    const examDetails = `${data.testTitle} ${data.testCode}`;
    const etsTest = examDetails.match(/ETS\s*(\d{4})[\s_-]*(?:TEST|T)\s*(\d+)/i);
    const examLabel = etsTest
      ? `ETS ${etsTest[1]} Test ${etsTest[2]}`
      : (data.testTitle || data.testCode).trim();

    this.ragChatLauncher.openWithPrompt(`Câu ${q.displayOrder} ${examLabel} Part ${q.partNumber}: `);
  }

  getPartName(partNumber: number): string {
    switch (partNumber) {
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
        return `Part ${partNumber}`;
    }
  }

  // ==========================================
  // AUDIO PLAYBACK & WAVEFORM
  // ==========================================

  private playAudioForCurrentCluster(): void {
    const cluster = this.currentCluster();
    if (!cluster || cluster.partNumber > 4 || !cluster.audioUrl) {
      this.stopAudio();
      return;
    }

    const audioUrl = resolveMediaUrl(cluster.audioUrl);
    if (!audioUrl) return;

    // If same audio is ALREADY playing or loaded, don't restart from 0
    if (this.currentPlayingAudioUrl === audioUrl && this.audioElement) {
      return;
    }

    this.stopAudio();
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
    const cluster = this.currentCluster();
    if (!cluster || cluster.partNumber > 4) return;

    if (!this.audioElement) {
      this.playAudioForCurrentCluster();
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

    const wrongIds = data.questions.filter(q => !q.isCorrect).map(q => q.questionId);
    if (wrongIds.length === 0) return;

    this.isStartingPractice.set(true);

    this.examAttemptService.startPracticeAttempt({
      testId: data.testId,
      questionIds: wrongIds
    }).subscribe({
      next: (res) => {
        this.isStartingPractice.set(false);
        this.router.navigate(['/exam/take', res.data.attemptId]);
      },
      error: () => {
        this.isStartingPractice.set(false);
      }
    });
  }

  goBackToResult(): void {
    this.router.navigate(['/exam/result', this.attemptId]);
  }
}
