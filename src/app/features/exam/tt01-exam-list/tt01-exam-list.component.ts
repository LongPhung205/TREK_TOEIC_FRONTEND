import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { ExamService } from '../../../core/services/exam.service';
import { StudentExamTestItem } from '../../../core/models/exam-attempt.model';
import { TestSeries } from '../../../core/models/exam.model';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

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
  imports: [CommonModule, FormsModule, RouterModule, HeaderComponent, FooterComponent],
  templateUrl: './tt01-exam-list.component.html',
  styleUrls: ['./tt01-exam-list.component.scss']
})
export class Tt01ExamListComponent implements OnInit {
  private readonly examAttemptService = inject(ExamAttemptService);
  private readonly examService = inject(ExamService);
  private readonly router = inject(Router);

  // State signals
  readonly tests = signal<StudentExamTestItem[]>([]);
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

  // Computed series groups (nhóm đề thi theo từng bộ đề chuẩn như /courses)
  readonly seriesGroups = computed<ExamSeriesGroup[]>(() => {
    const list = this.tests();
    const seriesData = this.seriesList();
    if (list.length === 0) return [];

    const seriesMetaMap = new Map<string, { id: number; name: string; desc: string }>();
    for (const s of seriesData) {
      const meta = { id: s.id, name: s.seriesName, desc: s.description || '' };
      seriesMetaMap.set(s.seriesCode, meta);
      seriesMetaMap.set(s.seriesName, meta);
      seriesMetaMap.set(s.seriesCode.replace(/_/g, ' '), meta);
    }

    const groupMap = new Map<string, ExamSeriesGroup>();

    for (const test of list) {
      const seriesKey = test.series?.trim() || 'ETS';
      if (!groupMap.has(seriesKey)) {
        const meta = seriesMetaMap.get(seriesKey);
        groupMap.set(seriesKey, {
          seriesId: meta?.id || test.seriesId || 0,
          seriesCode: seriesKey,
          seriesName: meta?.name || seriesKey,
          description: meta?.desc || `Bộ đề thi TOEIC chuẩn ${meta?.name || seriesKey}`,
          tests: []
        });
      }
      groupMap.get(seriesKey)!.tests.push(test);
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
    this.loadSeriesList();
    this.loadTests();
  }

  loadSeriesList(): void {
    this.examService.getAllSeries().subscribe({
      next: res => {
        if (res.data) {
          this.seriesList.set(res.data);
        }
      },
      error: () => {}
    });
  }

  loadTests(): void {
    this.loading.set(true);
    // Request up to 100 tests to group and display across series
    this.examAttemptService
      .getAvailableTests(this.selectedSeries(), this.selectedStatus(), this.searchKeyword(), 0, 100)
      .subscribe({
        next: res => {
          this.loading.set(false);
          if (res.data) {
            this.tests.set(res.data.content);
            this.totalElements.set(res.data.totalElements);
          }
        },
        error: () => {
          this.loading.set(false);
        }
      });
  }

  setSeries(seriesCode: string): void {
    this.selectedSeries.set(seriesCode);
    this.loadTests();
  }

  setStatus(status: string): void {
    this.selectedStatus.set(status);
    this.loadTests();
  }

  onSearch(): void {
    this.loadTests();
  }

  resetFilters(): void {
    this.searchKeyword.set('');
    this.selectedSeries.set('ALL');
    this.selectedStatus.set('ALL');
    this.loadTests();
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

  onStartTest(test: StudentExamTestItem): void {
    if (test.hasInProgressByMe && test.inProgressAttemptId) {
      this.pendingTest.set(test);
      this.showResumeModal.set(true);
      return;
    }

    this.router.navigate(['/exam/start', test.id]);
  }

  continueInProgress(): void {
    const test = this.pendingTest();
    if (test && test.inProgressAttemptId) {
      this.showResumeModal.set(false);
      this.router.navigate(['/exam/take', test.inProgressAttemptId]);
    }
  }

  startNewAttempt(): void {
    const test = this.pendingTest();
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
