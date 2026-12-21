import { CommonModule } from '@angular/common';
import { Component, ElementRef, inject, OnDestroy, signal, ViewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { MyAttemptItem, StudentResultsSummary } from '../../../core/models/exam-attempt.model';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { TranslationService } from '../../../core/services/translation.service';

type ResultCategory = 'ALL' | 'TEST' | 'PRACTICE' | 'MOCK';

@Component({
  selector: 'app-student-results', standalone: true, imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './student-results.component.html', styleUrl: './student-results.component.scss'
})
export class StudentResultsComponent implements OnDestroy {
  private readonly attemptsApi = inject(ExamAttemptService);
  private readonly i18n = inject(TranslationService);
  @ViewChild('progressChart') private progressChart?: ElementRef<HTMLElement>;

  readonly attempts = signal<MyAttemptItem[]>([]);
  readonly summary = signal<StudentResultsSummary | null>(null);
  readonly category = signal<ResultCategory>('ALL');
  readonly range = signal('ALL');
  readonly searchTerm = signal('');
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(true);
  readonly summaryLoading = signal(true);
  readonly error = signal(false);
  readonly summaryError = signal(false);
  readonly Math = Math;
  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() { this.load(0); this.loadSummary(); }

  ngOnDestroy(): void { if (this.searchTimer) clearTimeout(this.searchTimer); }

  load(page: number): void {
    this.loading.set(true); this.error.set(false);
    const dates = this.dateRange();
    this.attemptsApi.getMyAttempts(page, 10, {
      category: this.category(),
      fromDate: dates.fromDate,
      toDate: dates.toDate,
      keyword: this.searchTerm().trim()
    }).subscribe({
      next: response => {
        const result = response.data;
        this.attempts.set(result?.content ?? []);
        this.page.set(result?.number ?? page);
        this.totalPages.set(result?.totalPages ?? 0);
        this.totalElements.set(result?.totalElements ?? 0);
        this.loading.set(false);
      },
      error: () => { this.loading.set(false); this.error.set(true); }
    });
  }

  loadSummary(): void {
    this.summaryLoading.set(true); this.summaryError.set(false);
    this.attemptsApi.getMyResultsSummary().subscribe({
      next: response => { this.summary.set(response.data); this.summaryLoading.set(false); },
      error: () => { this.summaryLoading.set(false); this.summaryError.set(true); }
    });
  }

  setCategory(category: ResultCategory): void {
    this.category.set(category);
    this.load(0);
  }

  setRange(range: string): void {
    this.range.set(range);
    this.load(0);
  }

  search(value: string): void {
    this.searchTerm.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(0), 350);
  }

  showProgress(): void { this.progressChart?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

  private dateRange(): { fromDate?: string; toDate?: string } {
    const days = Number(this.range());
    if (!days) return {};
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days + 1);
    return { fromDate: this.dateKey(from), toDate: this.dateKey(today) };
  }

  private dateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  formatDate(value?: string | null): string {
    if (!value) return '—';
    const locale = this.i18n.currentLang() === 'vi' ? 'vi-VN' : 'en-US';
    return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
  }

  private formatChartTime(value?: string | null): string {
    if (!value) return '—';
    const locale = this.i18n.currentLang() === 'vi' ? 'vi-VN' : 'en-US';
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(value));
  }

  private formatChartDate(value?: string | null): string {
    if (!value) return '—';
    const locale = this.i18n.currentLang() === 'vi' ? 'vi-VN' : 'en-US';
    return new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' }).format(new Date(value));
  }

  formatTime(seconds?: number | null): string {
    const value = seconds ?? 0;
    return `${Math.floor(value / 60)}m ${value % 60}s`;
  }

  accuracy(item: MyAttemptItem): number {
    return item.totalQuestions ? Math.round(item.totalCorrect * 100 / item.totalQuestions) : 0;
  }

  scoreDisplay(item: MyAttemptItem): string {
    if (item.mode === 'FULL_TEST' && item.totalScore != null) return `${item.totalScore} / 990`;
    return `${item.totalCorrect} / ${item.totalQuestions}`;
  }

  resultType(item: MyAttemptItem): string {
    if (item.mode !== 'FULL_TEST' || item.testType === 'SKILL_PRACTICE') return 'student.resultTypes.practice';
    if (item.testType === 'FULL_TEST') return 'student.resultTypes.mock';
    return 'student.resultTypes.test';
  }

  get chartScaleMax(): number {
    const scores = this.summary()?.scoreTrend.map(point => point.totalScore) ?? [];
    const maxScore = Math.max(0, ...scores);
    return Math.min(990, Math.max(20, Math.ceil(maxScore * 1.25 / 10) * 10));
  }

  accuracyPercent(point: { totalCorrect: number; totalQuestions: number }): number {
    return point.totalQuestions ? Math.round(point.totalCorrect * 100 / point.totalQuestions) : 0;
  }

  get chartPoints(): { x: number; y: number; width: number; time: string; date: string; score: number; title: string; totalCorrect: number; totalQuestions: number }[] {
    const trend = this.summary()?.scoreTrend ?? [];
    if (!trend.length) return [];
    const plotWidth = 366;
    const slotWidth = plotWidth / trend.length;
    const barWidth = Math.min(42, slotWidth * 0.58);
    return trend.map((item, index) => ({
      x: 34 + slotWidth * (index + 0.5),
      y: 125 - Math.max(3, (Math.max(0, Math.min(990, item.totalScore)) / this.chartScaleMax) * 101),
      width: barWidth,
      time: this.formatChartTime(item.submittedAt),
      date: this.formatChartDate(item.submittedAt),
      score: item.totalScore,
      title: item.testTitle,
      totalCorrect: item.totalCorrect,
      totalQuestions: item.totalQuestions
    }));
  }
  get listeningPercent(): number { return Math.max(0, Math.min(100, Math.round((this.summary()?.listeningScore ?? 0) * 100 / 495))); }
  get readingPercent(): number { return Math.max(0, Math.min(100, Math.round((this.summary()?.readingScore ?? 0) * 100 / 495))); }

  trackAttempt(_: number, item: MyAttemptItem): number { return item.attemptId; }
}
