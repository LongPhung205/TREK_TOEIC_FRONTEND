import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { ExamService } from '../../../core/services/exam.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { StudentExamTestItem } from '../../../core/models/exam-attempt.model';
import { TestSeries } from '../../../core/models/exam.model';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';

export interface ExamSeriesGroup {
  seriesId: number;
  seriesCode: string;
  seriesName: string;
  description: string;
  tests: StudentExamTestItem[];
}

@Component({
  selector: 'app-tt01-exam-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, HeaderComponent, FooterComponent, TranslatePipe],
  templateUrl: './tt01-exam-list.component.html',
  styleUrls: ['./tt01-exam-list.component.scss']
})
export class Tt01ExamListComponent implements OnInit {
  private readonly examAttemptService = inject(ExamAttemptService);
  private readonly examService = inject(ExamService);
  private readonly userStateService = inject(UserStateService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(TranslationService);

  // Raw data signals
  readonly allTests = signal<StudentExamTestItem[]>([]);
  readonly seriesList = signal<TestSeries[]>([]);
  readonly loading = signal<boolean>(false);
  readonly totalElements = signal<number>(0);

  // Filter signals
  readonly selectedSeries = signal<string>('ALL');
  readonly selectedStatus = signal<string>('ALL');
  readonly searchKeyword = signal<string>('');

  // Resume modal state
  readonly showResumeModal = signal<boolean>(false);
  readonly pendingTest = signal<StudentExamTestItem | null>(null);

  /**
   * Computed Series List: Combines API data with dynamic series extracted from tests.
   * Guarantees series pills are never empty even if the metadata API is loading or fails.
   */
  readonly displaySeriesList = computed<TestSeries[]>(() => {
    const fromApi = this.seriesList();
    if (fromApi.length > 0) return fromApi;

    const tests = this.allTests();
    const seriesSet = new Set<string>();
    const generated: TestSeries[] = [];
    for (const t of tests) {
      const sName = t.series?.trim();
      if (sName && !seriesSet.has(sName)) {
        seriesSet.add(sName);
        generated.push({
          id: t.seriesId || 0,
          seriesCode: sName.toUpperCase().replace(/\s+/g, '_'),
          seriesName: sName,
          category: sName.toUpperCase().includes('HACKER') ? 'HACKER' : 'ETS',
          imageUrl: t.imageUrl,
          targetYear: parseInt((sName.match(/\d{4}/) || ['0'])[0]) || undefined,
          totalTests: 0,
          publishedTests: 0,
          totalQuestions: 0
        });
      }
    }
    return generated.sort((a, b) => {
      const yA = a.targetYear || 0;
      const yB = b.targetYear || 0;
      if (yA !== 0 && yB !== 0) return yB - yA;
      return a.seriesName.localeCompare(b.seriesName);
    });
  });

  /**
   * Filtered Tests: Reactively filters allTests based on selectedSeries, selectedStatus, searchKeyword.
   * Delivers zero-latency instant filtering for student interactions.
   */
  readonly filteredTests = computed<StudentExamTestItem[]>(() => {
    let list = this.allTests();
    const series = this.selectedSeries().trim();
    const status = this.selectedStatus().trim();
    const keyword = this.searchKeyword().trim().toLowerCase();

    // 1. Filter by Series
    if (series && series !== 'ALL') {
      const sNorm = series.replace(/_/g, ' ').toLowerCase();
      list = list.filter(t => {
        const tSeries = (t.series || '').replace(/_/g, ' ').toLowerCase();
        return tSeries.includes(sNorm) || sNorm.includes(tSeries);
      });
    }

    // 2. Filter by Status (Chưa Làm / Đã Làm)
    if (status === 'ATTEMPTED') {
      list = list.filter(t => t.hasCompletedByMe === true);
    } else if (status === 'NOT_ATTEMPTED') {
      list = list.filter(t => !t.hasCompletedByMe);
    }

    // 3. Filter by Search Keyword
    if (keyword) {
      list = list.filter(t => {
        const code = (t.testCode || '').toLowerCase();
        const title = (t.title || '').toLowerCase();
        const titleVi = (t.titleVi || '').toLowerCase();
        const seriesName = (t.series || '').toLowerCase();
        return (
          code.includes(keyword) ||
          title.includes(keyword) ||
          titleVi.includes(keyword) ||
          seriesName.includes(keyword)
        );
      });
    }

    return list;
  });

  /**
   * Computed Series Groups: Groups filteredTests into series rows similar to /courses.
   */
  readonly seriesGroups = computed<ExamSeriesGroup[]>(() => {
    const list = this.filteredTests();
    const seriesData = this.displaySeriesList();
    if (list.length === 0) return [];

    const seriesMetaMap = new Map<string, { id: number; name: string; desc: string }>();
    for (const s of seriesData) {
      const meta = { id: s.id, name: s.seriesName, desc: s.description || '' };
      seriesMetaMap.set(s.seriesCode.toLowerCase(), meta);
      seriesMetaMap.set(s.seriesName.toLowerCase(), meta);
      seriesMetaMap.set(s.seriesCode.replace(/_/g, ' ').toLowerCase(), meta);
    }

    const groupMap = new Map<string, ExamSeriesGroup>();

    for (const test of list) {
      const rawSeries = test.series?.trim() || 'ETS';
      const normKey = rawSeries.toLowerCase();
      if (!groupMap.has(normKey)) {
        const meta = seriesMetaMap.get(normKey);
        groupMap.set(normKey, {
          seriesId: meta?.id || test.seriesId || 0,
          seriesCode: rawSeries,
          seriesName: meta?.name || rawSeries,
          description: meta?.desc || '',
          tests: []
        });
      }
      groupMap.get(normKey)!.tests.push(test);
    }

    // Sort tests inside each series by testNumber, then by testCode
    for (const group of groupMap.values()) {
      group.tests.sort((a, b) => {
        if (a.testNumber && b.testNumber) return a.testNumber - b.testNumber;
        return a.testCode.localeCompare(b.testCode);
      });
    }

    // Sort series groups: ETS years in descending order (2026, 2024, 2023...), then Hackers
    return Array.from(groupMap.values()).sort((a, b) => {
      const yearA = (a.seriesName.match(/\d{4}/) || ['0'])[0];
      const yearB = (b.seriesName.match(/\d{4}/) || ['0'])[0];
      if (yearA !== '0' && yearB !== '0') {
        return Number(yearB) - Number(yearA);
      }
      return a.seriesName.localeCompare(b.seriesName);
    });
  });

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      const seriesParam = params['series'];
      if (seriesParam) {
        this.selectedSeries.set(seriesParam);
      }
    });
    this.loadSeriesList();
    this.loadTests();
  }

  loadSeriesList(): void {
    this.examAttemptService.getSeriesList().subscribe({
      next: res => {
        if (res.data && res.data.length > 0) {
          this.seriesList.set(res.data);
        }
      },
      error: () => {
        // Fallback to admin series API if available
        this.examService.getAllSeries().subscribe({
          next: res => {
            if (res.data) this.seriesList.set(res.data);
          },
          error: () => { }
        });
      }
    });
  }

  loadTests(): void {
    this.loading.set(true);
    // Request all published tests (up to 200) to populate the catalog for instant filtering
    this.examAttemptService
      .getAvailableTests('ALL', 'ALL', '', 0, 200)
      .subscribe({
        next: res => {
          this.loading.set(false);
          if (res.data) {
            this.allTests.set(res.data.content);
            this.totalElements.set(res.data.totalElements);
          }
        },
        error: () => {
          this.loading.set(false);
        }
      });
  }

  setSeries(seriesCode: string): void {
    if (this.selectedSeries() === seriesCode) {
      this.selectedSeries.set('ALL');
    } else {
      this.selectedSeries.set(seriesCode);
    }
  }

  isSeriesActive(s: TestSeries): boolean {
    const current = this.selectedSeries();
    if (!current || current === 'ALL') return false;
    const normCurrent = current.replace(/_/g, ' ').trim().toLowerCase();
    const normCode = s.seriesCode.replace(/_/g, ' ').trim().toLowerCase();
    const normName = s.seriesName.replace(/_/g, ' ').trim().toLowerCase();
    return normCurrent === normCode || normCurrent === normName;
  }

  setStatus(status: string): void {
    if (this.selectedStatus() === status) {
      this.selectedStatus.set('ALL');
    } else {
      this.selectedStatus.set(status);
    }
  }

  onSearchInput(value: string): void {
    this.searchKeyword.set(value);
  }

  onSearch(): void {
    // Reactive computed takes effect immediately
  }

  resetFilters(): void {
    this.searchKeyword.set('');
    this.selectedSeries.set('ALL');
    this.selectedStatus.set('ALL');
  }

  scrollRow(seriesKey: string, direction: 'left' | 'right'): void {
    const el = document.getElementById(`row-track-${seriesKey}`);
    if (!el) return;
    const scrollAmount = 320;
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth'
    });
  }

  getSeriesThemeClass(seriesCode: string): string {
    const code = (seriesCode || '').toUpperCase();
    if (code.includes('2026')) return 'theme-2026';
    if (code.includes('2024')) return 'theme-2024';
    if (code.includes('2023')) return 'theme-2023';
    if (code.includes('2022')) return 'theme-2022';
    if (code.includes('2020')) return 'theme-2020';
    if (code.includes('2019') || code.includes('2018')) return 'theme-legacy';
    if (code.includes('HACKER') || code.includes('HACKERS')) {
      if (code.includes('3')) return 'theme-hacker-3';
      return 'theme-hacker-2';
    }
    return 'theme-default';
  }

  getSeriesYear(seriesCode: string): string {
    const match = (seriesCode || '').match(/\d{4}/);
    if (match) return match[0];
    if (seriesCode?.toUpperCase().includes('HACKER')) return 'PRO';
    return 'ETS';
  }

  displayTestTitle(test: StudentExamTestItem): string {
    return this.i18n.currentLang() === 'vi' ? (test.titleVi || test.title) : test.title;
  }

  displaySeriesDescription(group: ExamSeriesGroup): string {
    const description = group.description?.trim();
    if (!description || (this.i18n.currentLang() === 'en' && /[\u00C0-\u1EF9]/u.test(description))) {
      return this.i18n.translate('examCatalog.seriesDescription', { series: group.seriesName });
    }
    return description;
  }

  private isAuthenticated(): boolean {
    return this.userStateService.isAuthenticated();
  }

  onStartTest(test: StudentExamTestItem): void {
    if (!this.isAuthenticated()) {
      this.router.navigate(['/auth/login'], {
        queryParams: { returnUrl: `/exam/start/${test.id}` }
      });
      return;
    }

    if (test.hasInProgressByMe && test.inProgressAttemptId) {
      this.pendingTest.set(test);
      this.showResumeModal.set(true);
      return;
    }

    this.router.navigate(['/exam/start', test.id]);
  }

  continueInProgress(): void {
    const test = this.pendingTest();
    if (!this.isAuthenticated()) {
      this.showResumeModal.set(false);
      this.router.navigate(['/auth/login'], {
        queryParams: { returnUrl: test?.inProgressAttemptId ? `/exam/take/${test.inProgressAttemptId}` : '/exam' }
      });
      return;
    }
    if (test && test.inProgressAttemptId) {
      this.showResumeModal.set(false);
      this.router.navigate(['/exam/take', test.inProgressAttemptId]);
    }
  }

  startNewAttempt(): void {
    const test = this.pendingTest();
    if (!this.isAuthenticated()) {
      this.showResumeModal.set(false);
      this.router.navigate(['/auth/login'], {
        queryParams: { returnUrl: test ? `/exam/start/${test.id}` : '/exam' }
      });
      return;
    }
    if (test) {
      this.showResumeModal.set(false);
      this.router.navigate(['/exam/start', test.id]);
    }
  }

  closeModal(): void {
    this.showResumeModal.set(false);
    this.pendingTest.set(null);
  }
}
