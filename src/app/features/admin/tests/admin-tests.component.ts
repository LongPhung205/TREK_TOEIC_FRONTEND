import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ExamService } from '../../../core/services/exam.service';
import {
  CreateRandomTestRequest,
  CreateToeicTestRequest,
  TestStatus,
  TestType,
  ToeicTest
} from '../../../core/models/exam.model';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

export interface SeriesGroup {
  id: string;
  name: string;
  rawSeries: string;
  category: 'ETS' | 'HACKER' | 'OTHER';
  expanded: boolean;
  totalTests: number;
  publishedTests: number;
  totalQuestions: number;
  tests: ToeicTest[];
}

export interface CategoryGroup {
  key: 'ETS' | 'HACKER' | 'OTHER';
  title: string;
  subtitle: string;
  badge: string;
  expanded: boolean;
  totalTests: number;
  publishedTests: number;
  seriesList: SeriesGroup[];
}

@Component({
  selector: 'app-admin-tests',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './admin-tests.component.html',
  styleUrl: './admin-tests.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminTestsComponent implements OnInit {
  private readonly examService = inject(ExamService);
  private readonly router = inject(Router);
  readonly translationService = inject(TranslationService);

  readonly tests = signal<ToeicTest[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // View Mode: 'TREE' (hierarchical parent-child) vs 'TABLE' (flat tabular)
  readonly viewMode = signal<'TREE' | 'TABLE'>('TREE');
  readonly selectedCategory = signal<'ALL' | 'ETS' | 'HACKER' | 'OTHER'>('ALL');
  readonly expandedCategoryMap = signal<Record<string, boolean>>({ ETS: true, HACKER: true, OTHER: true });
  readonly expandedSeriesMap = signal<Record<string, boolean>>({});

  // Stats
  readonly totalTestsCount = signal<number>(0);
  readonly publishedCount = signal<number>(0);
  readonly pendingReviewCount = signal<number>(0);
  readonly draftCount = signal<number>(0);

  // Filters
  readonly searchKeyword = signal<string>('');
  readonly statusFilter = signal<TestStatus | 'ALL'>('ALL');
  readonly testTypeFilter = signal<TestType | 'ALL'>('ALL');
  readonly seriesFilter = signal<string>('');

  // Pagination (For Table view)
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(100); // 100 on tree view to include all 76 tests
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);

  // Modal Create Manual Test
  readonly isCreateModalOpen = signal<boolean>(false);
  readonly isSubmittingCreate = signal<boolean>(false);
  newTestCode = '';
  newTestTitle = '';
  newTestTitleVi = '';
  newTestType: TestType = 'FULL_TEST';
  newTotalQuestions = 200;
  newDurationMinutes = 120;
  newTargetScore = 700;
  newSeries = 'ETS 2024';
  newTestNumber = 1;

  // Modal Random Test Generation
  readonly isRandomModalOpen = signal<boolean>(false);
  readonly isSubmittingRandom = signal<boolean>(false);
  randomTestCode = '';
  randomTestTitle = '';
  randomTestType: TestType = 'FULL_TEST';
  randomSeries = 'ETS 2024';
  randomDiffEasy = 30;
  randomDiffMed = 50;
  randomDiffHard = 20;

  // Modal Import JSON
  readonly isImportModalOpen = signal<boolean>(false);
  readonly isSubmittingImport = signal<boolean>(false);
  importFile: File | null = null;
  importSeries = 'ETS 2024';
  importTestNumber = 1;
  importTitle = '';
  importSkipExisting = true;
  importCreateTest = true;
  readonly importLogs = signal<string[]>([]);

  // Modal Confirm Delete
  readonly deletingTest = signal<ToeicTest | null>(null);

  // Computed Tree Structure
  readonly categoryGroups = computed<CategoryGroup[]>(() => {
    const allTests = this.tests();
    const kw = this.searchKeyword().trim().toLowerCase();
    const catFilter = this.selectedCategory();
    const seriesFilt = this.seriesFilter().trim().toLowerCase();
    const statusFilt = this.statusFilter();
    const typeFilt = this.testTypeFilter();
    const expSeries = this.expandedSeriesMap();
    const expCat = this.expandedCategoryMap();

    // 1. Filter tests
    const filtered = allTests.filter(t => {
      if (statusFilt !== 'ALL' && t.status !== statusFilt) return false;
      if (typeFilt !== 'ALL' && t.testType !== typeFilt) return false;
      if (seriesFilt && !(t.series || '').toLowerCase().includes(seriesFilt)) return false;
      if (kw) {
        const matchCode = (t.testCode || '').toLowerCase().includes(kw);
        const matchTitle = (t.title || '').toLowerCase().includes(kw);
        const matchTitleVi = (t.titleVi || '').toLowerCase().includes(kw);
        const matchSeries = (t.series || '').toLowerCase().includes(kw);
        if (!matchCode && !matchTitle && !matchTitleVi && !matchSeries) return false;
      }
      return true;
    });

    // 2. Group tests by series
    const seriesMap = new Map<string, ToeicTest[]>();
    for (const t of filtered) {
      const s = (t.series || 'Tự do').trim();
      if (!seriesMap.has(s)) {
        seriesMap.set(s, []);
      }
      seriesMap.get(s)!.push(t);
    }

    // 3. Build SeriesGroup objects
    const seriesGroups: SeriesGroup[] = [];
    seriesMap.forEach((testsInSeries, rawSeries) => {
      const lower = rawSeries.toLowerCase();
      let category: 'ETS' | 'HACKER' | 'OTHER' = 'OTHER';
      if (lower.includes('ets')) {
        category = 'ETS';
      } else if (lower.includes('hacker')) {
        category = 'HACKER';
      }

      // Sort tests within series by testNumber ascending (1 -> 10)
      testsInSeries.sort((a, b) => {
        const numA = a.testNumber != null ? a.testNumber : (this.parseTestNumber(a.title) || 0);
        const numB = b.testNumber != null ? b.testNumber : (this.parseTestNumber(b.title) || 0);
        return numA - numB;
      });

      const formattedName = this.formatSeriesName(rawSeries);
      const seriesId = rawSeries.toLowerCase().replace(/\s+/g, '-');
      const totalQuestions = testsInSeries.reduce((acc, cur) => acc + (cur.totalQuestions || 0), 0);
      const published = testsInSeries.filter(t => t.status === 'PUBLISHED').length;

      // If user typed a search keyword, auto-expand series with matches
      const isExpanded = kw.length > 0 ? true : (expSeries[seriesId] !== undefined ? expSeries[seriesId] : true);

      seriesGroups.push({
        id: seriesId,
        name: formattedName,
        rawSeries,
        category,
        expanded: isExpanded,
        totalTests: testsInSeries.length,
        publishedTests: published,
        totalQuestions,
        tests: testsInSeries
      });
    });

    // Sort series groups (e.g. ETS 2026, 2024, 2023 ... 2018; Hacker 3, 2)
    seriesGroups.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));

    // 4. Assemble into Categories (ETS, Hacker, Other)
    const categories: CategoryGroup[] = [];

    const etsSeries = seriesGroups.filter(s => s.category === 'ETS');
    if (catFilter === 'ALL' || catFilter === 'ETS') {
      if (etsSeries.length > 0 || catFilter === 'ETS') {
        const totalTests = etsSeries.reduce((acc, cur) => acc + cur.totalTests, 0);
        const published = etsSeries.reduce((acc, cur) => acc + cur.publishedTests, 0);
        categories.push({
          key: 'ETS',
          title: 'BỘ ĐỀ ETS TOEIC CHÍNH THỨC',
          subtitle: 'Bộ đề thi chuẩn hóa từ Viện Khảo thí Giáo dục Hoa Kỳ (ETS)',
          badge: 'ETS Official',
          expanded: expCat['ETS'] !== false,
          totalTests,
          publishedTests: published,
          seriesList: etsSeries
        });
      }
    }

    const hackerSeries = seriesGroups.filter(s => s.category === 'HACKER');
    if (catFilter === 'ALL' || catFilter === 'HACKER') {
      if (hackerSeries.length > 0 || catFilter === 'HACKER') {
        const totalTests = hackerSeries.reduce((acc, cur) => acc + cur.totalTests, 0);
        const published = hackerSeries.reduce((acc, cur) => acc + cur.publishedTests, 0);
        categories.push({
          key: 'HACKER',
          title: 'BỘ ĐỀ HACKERS TOEIC NÂNG CAO',
          subtitle: 'Bộ đề độ khó cao giúp chinh phục mục tiêu 800+ và 900+ TOEIC',
          badge: 'Hackers Exam',
          expanded: expCat['HACKER'] !== false,
          totalTests,
          publishedTests: published,
          seriesList: hackerSeries
        });
      }
    }

    const otherSeries = seriesGroups.filter(s => s.category === 'OTHER');
    if (catFilter === 'ALL' || catFilter === 'OTHER') {
      if (otherSeries.length > 0) {
        const totalTests = otherSeries.reduce((acc, cur) => acc + cur.totalTests, 0);
        const published = otherSeries.reduce((acc, cur) => acc + cur.publishedTests, 0);
        categories.push({
          key: 'OTHER',
          title: 'BỘ ĐỀ THI TỰ DO & KHÁC',
          subtitle: 'Đề thi tự biên soạn, đề mini-test và đề thi xếp lớp đầu vào',
          badge: 'Custom Tests',
          expanded: expCat['OTHER'] !== false,
          totalTests,
          publishedTests: published,
          seriesList: otherSeries
        });
      }
    }

    return categories;
  });

  ngOnInit(): void {
    this.loadTests();
    this.loadStats();
  }

  loadTests(): void {
    this.isLoading.set(true);
    this.examService
      .getTests(
        this.statusFilter(),
        this.testTypeFilter(),
        this.seriesFilter(),
        this.searchKeyword(),
        this.currentPage(),
        this.pageSize()
      )
      .subscribe({
        next: res => {
          this.tests.set(res.data.content || []);
          this.totalElements.set(res.data.totalElements || 0);
          this.totalPages.set(res.data.totalPages || 0);
          this.isLoading.set(false);
        },
        error: err => {
          this.errorMessage.set(err.error?.message || 'Không thể tải danh sách đề thi');
          this.isLoading.set(false);
        }
      });
  }

  loadStats(): void {
    this.examService.getStats().subscribe({
      next: res => {
        if (res.data) {
          this.totalTestsCount.set(res.data.totalTests || 0);
          if (res.data.testsByStatus) {
            this.publishedCount.set(res.data.testsByStatus['PUBLISHED'] || 0);
            this.pendingReviewCount.set(res.data.testsByStatus['PENDING_REVIEW'] || 0);
            this.draftCount.set(res.data.testsByStatus['DRAFT'] || 0);
          }
        }
      },
      error: () => {}
    });
  }

  // Tree & View Mode Controls
  switchViewMode(mode: 'TREE' | 'TABLE'): void {
    this.viewMode.set(mode);
    if (mode === 'TREE') {
      this.pageSize.set(100);
    } else {
      this.pageSize.set(15);
    }
    this.currentPage.set(0);
    this.loadTests();
  }

  selectCategory(cat: 'ALL' | 'ETS' | 'HACKER' | 'OTHER'): void {
    this.selectedCategory.set(cat);
  }

  toggleCategory(catKey: 'ETS' | 'HACKER' | 'OTHER'): void {
    const current = this.expandedCategoryMap();
    const isExp = current[catKey] !== false;
    this.expandedCategoryMap.set({
      ...current,
      [catKey]: !isExp
    });
  }

  toggleSeries(seriesId: string): void {
    const current = this.expandedSeriesMap();
    const isExp = current[seriesId] !== false; // default true
    this.expandedSeriesMap.set({
      ...current,
      [seriesId]: !isExp
    });
  }

  expandAll(): void {
    const currentCat = { ...this.expandedCategoryMap() };
    (['ETS', 'HACKER', 'OTHER'] as const).forEach(k => {
      currentCat[k] = true;
    });
    this.expandedCategoryMap.set(currentCat);

    const seriesMap: Record<string, boolean> = {};
    this.tests().forEach(t => {
      if (t.series) {
        const id = t.series.toLowerCase().replace(/\s+/g, '-');
        seriesMap[id] = true;
      }
    });
    this.expandedSeriesMap.set(seriesMap);
  }

  collapseAll(): void {
    const seriesMap: Record<string, boolean> = {};
    this.tests().forEach(t => {
      if (t.series) {
        const id = t.series.toLowerCase().replace(/\s+/g, '-');
        seriesMap[id] = false;
      }
    });
    this.expandedSeriesMap.set(seriesMap);
  }

  parseTestNumber(title: string): number {
    if (!title) return 0;
    const match = title.match(/test\s*(\d+)/i) || title.match(/t(\d+)/i) || title.match(/(\d+)$/);
    return match ? parseInt(match[1], 10) : 0;
  }

  formatSeriesName(raw: string): string {
    if (!raw) return 'Tự do';
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (lower.startsWith('ets')) {
      return 'ETS ' + trimmed.substring(3).trim();
    }
    if (lower.startsWith('hacker')) {
      return 'Hacker ' + trimmed.substring(6).trim();
    }
    return trimmed;
  }

  openCreateModalForSeries(seriesName: string): void {
    this.openCreateModal();
    this.newSeries = this.formatSeriesName(seriesName);
  }

  onSearchChange(): void {
    if (this.viewMode() === 'TABLE') {
      this.currentPage.set(0);
      this.loadTests();
    }
  }

  onFilterChange(): void {
    if (this.viewMode() === 'TABLE') {
      this.currentPage.set(0);
      this.loadTests();
    }
  }

  goToPage(p: number): void {
    if (p >= 0 && p < this.totalPages()) {
      this.currentPage.set(p);
      this.loadTests();
    }
  }

  // Quick Workflow Actions
  onSubmitReview(test: ToeicTest): void {
    this.examService.submitReview(test.id).subscribe({
      next: () => {
        this.showSuccess('Đã gửi đề thi lên phê duyệt');
        this.loadTests();
        this.loadStats();
      },
      error: err => this.showError(err.error?.message || 'Gửi phê duyệt thất bại')
    });
  }

  onPublish(test: ToeicTest): void {
    this.examService.publishTest(test.id).subscribe({
      next: () => {
        this.showSuccess('Đã phát hành đề thi thành công');
        this.loadTests();
        this.loadStats();
      },
      error: err => this.showError(err.error?.message || 'Phát hành đề thi thất bại')
    });
  }

  onArchive(test: ToeicTest): void {
    this.examService.archiveTest(test.id).subscribe({
      next: () => {
        this.showSuccess('Đã lưu trữ đề thi');
        this.loadTests();
        this.loadStats();
      },
      error: err => this.showError(err.error?.message || 'Lưu trữ đề thi thất bại')
    });
  }

  onUnarchive(test: ToeicTest): void {
    this.examService.unarchiveTest(test.id).subscribe({
      next: () => {
        this.showSuccess('Đã khôi phục đề thi từ kho lưu trữ');
        this.loadTests();
        this.loadStats();
      },
      error: err => this.showError(err.error?.message || 'Khôi phục đề thi thất bại')
    });
  }

  // Navigation
  openEdit(testId: number): void {
    this.router.navigate(['/admin/tests', testId, 'edit']);
  }

  openPreview(testId: number): void {
    this.router.navigate(['/admin/tests', testId, 'preview']);
  }

  // Create Manual Test
  openCreateModal(): void {
    this.newTestCode = 'TEST-' + Math.floor(1000 + Math.random() * 9000);
    this.newTestTitle = '';
    this.newTestTitleVi = '';
    this.newTestType = 'FULL_TEST';
    this.newTotalQuestions = 200;
    this.newDurationMinutes = 120;
    this.newTargetScore = 700;
    this.newSeries = 'ETS 2024';
    this.newTestNumber = 1;
    this.isCreateModalOpen.set(true);
  }

  onTestTypeChange(type: TestType): void {
    this.newTestType = type;
    if (type === 'FULL_TEST') {
      this.newTotalQuestions = 200;
      this.newDurationMinutes = 120;
    } else if (type === 'MINI_TEST') {
      this.newTotalQuestions = 50;
      this.newDurationMinutes = 45;
    } else {
      this.newTotalQuestions = 30;
      this.newDurationMinutes = 30;
    }
  }

  submitCreateTest(): void {
    if (!this.newTestCode.trim() || !this.newTestTitle.trim()) {
      this.showError('Mã đề thi và tiêu đề không được để trống');
      return;
    }

    const req: CreateToeicTestRequest = {
      testCode: this.newTestCode.trim().toUpperCase(),
      title: this.newTestTitle.trim(),
      titleVi: this.newTestTitleVi.trim() || undefined,
      testType: this.newTestType,
      totalQuestions: this.newTotalQuestions,
      durationMinutes: this.newDurationMinutes,
      targetScore: this.newTargetScore,
      series: this.newSeries.trim() || undefined,
      testNumber: this.newTestNumber
    };

    this.isSubmittingCreate.set(true);
    this.examService.createTest(req).subscribe({
      next: res => {
        this.isSubmittingCreate.set(false);
        this.isCreateModalOpen.set(false);
        this.showSuccess('Đã tạo khung đề thi thành công!');
        this.router.navigate(['/admin/tests', res.data.id, 'edit']);
      },
      error: err => {
        this.isSubmittingCreate.set(false);
        this.showError(err.error?.message || 'Tạo đề thi thất bại');
      }
    });
  }

  // Random Test Generation
  openRandomModal(): void {
    this.randomTestCode = 'RND-' + Math.floor(1000 + Math.random() * 9000);
    this.randomTestTitle = 'Đề thi ngẫu nhiên ETS ' + new Date().toLocaleDateString('vi-VN');
    this.randomTestType = 'FULL_TEST';
    this.randomSeries = 'ETS 2024';
    this.randomDiffEasy = 30;
    this.randomDiffMed = 50;
    this.randomDiffHard = 20;
    this.isRandomModalOpen.set(true);
  }

  submitRandomGeneration(): void {
    if (!this.randomTestCode.trim() || !this.randomTestTitle.trim()) {
      this.showError('Vui lòng nhập mã đề và tiêu đề');
      return;
    }

    const req: CreateRandomTestRequest = {
      testCode: this.randomTestCode.trim().toUpperCase(),
      title: this.randomTestTitle.trim(),
      testType: this.randomTestType,
      series: this.randomSeries,
      seriesFilter: this.randomSeries,
      difficultyMix: {
        EASY: this.randomDiffEasy,
        MEDIUM: this.randomDiffMed,
        HARD: this.randomDiffHard
      }
    };

    this.isSubmittingRandom.set(true);
    this.examService.createAndGenerateRandomTest(req).subscribe({
      next: res => {
        this.isSubmittingRandom.set(false);
        this.isRandomModalOpen.set(false);
        this.showSuccess('Đã sinh đề ngẫu nhiên thành công!');
        this.router.navigate(['/admin/tests', res.data.test.id, 'edit']);
      },
      error: err => {
        this.isSubmittingRandom.set(false);
        this.showError(err.error?.message || 'Sinh đề ngẫu nhiên thất bại');
      }
    });
  }

  // Import JSON Modal
  openImportModal(): void {
    this.importFile = null;
    this.importSeries = 'ETS 2024';
    this.importTestNumber = 1;
    this.importTitle = '';
    this.importSkipExisting = true;
    this.importCreateTest = true;
    this.importLogs.set([]);
    this.isImportModalOpen.set(true);
  }

  onImportFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.importFile = input.files[0];
    }
  }

  submitImportJson(): void {
    if (!this.importFile) {
      this.showError('Vui lòng chọn tệp questions_and_answers.json để import');
      return;
    }

    this.isSubmittingImport.set(true);
    this.examService
      .importQuestionsFromJson(
        this.importFile,
        this.importSeries,
        this.importTestNumber,
        this.importTitle,
        this.importSkipExisting,
        this.importCreateTest
      )
      .subscribe({
        next: res => {
          this.isSubmittingImport.set(false);
          this.importLogs.set(res.data.logs || []);
          this.showSuccess(
            `Import thành công! Đã xử lý ${res.data.totalQuestions} câu (Thành công: ${res.data.successCount}, Bỏ qua: ${res.data.failedCount})`
          );
          this.loadTests();
          this.loadStats();
        },
        error: err => {
          this.isSubmittingImport.set(false);
          this.showError(err.error?.message || 'Import JSON thất bại');
        }
      });
  }

  // Delete
  confirmDelete(test: ToeicTest): void {
    this.deletingTest.set(test);
  }

  executeDelete(): void {
    const test = this.deletingTest();
    if (!test) return;

    this.examService.deleteTest(test.id).subscribe({
      next: () => {
        this.deletingTest.set(null);
        this.showSuccess('Đã xóa mềm đề thi');
        this.loadTests();
        this.loadStats();
      },
      error: err => {
        this.deletingTest.set(null);
        this.showError(err.error?.message || 'Xóa đề thi thất bại');
      }
    });
  }

  private showSuccess(msg: string): void {
    this.successMessage.set(msg);
    setTimeout(() => this.successMessage.set(null), 4000);
  }

  private showError(msg: string): void {
    this.errorMessage.set(msg);
    setTimeout(() => this.errorMessage.set(null), 5000);
  }
}
