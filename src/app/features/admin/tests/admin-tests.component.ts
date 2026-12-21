import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ExamService } from '../../../core/services/exam.service';
import {
  CreateRandomTestRequest,
  CreateTestSeriesRequest,
  CreateToeicTestRequest,
  TestSeries,
  TestStatus,
  TestType,
  ToeicTest
} from '../../../core/models/exam.model';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { AdminStatItem, AdminStatsSectionComponent } from '../../../shared/components/admin-stats-section/admin-stats-section.component';

export interface SeriesGroup {
  id: string; // e.g. 'ets-2024'
  name: string; // 'ETS 2024'
  rawSeries: string; // 'ets 2024'
  category: 'ETS' | 'HACKER' | 'OTHER';
  expanded: boolean;
  totalTests: number;
  publishedTests: number;
  totalQuestions: number;
  tests: ToeicTest[];
  seriesDbId?: number;
  imageUrl?: string;
  description?: string;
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

import {AdminPageHeaderComponent} from '../../../shared/components/admin-page-header/admin-page-header.component';
@Component({
  selector: 'app-admin-tests',
  standalone: true,
  imports: [AdminPageHeaderComponent, AdminStatsSectionComponent, CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './admin-tests.component.html',
  styleUrl: './admin-tests.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminTestsComponent implements OnInit {
  private readonly examService = inject(ExamService);
  private readonly router = inject(Router);
  readonly translationService = inject(TranslationService);

  readonly tests = signal<ToeicTest[]>([]);
  readonly seriesList = signal<TestSeries[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // View Mode: Mặc định cố định là dạng Cây Thư Mục ('TREE')
  readonly viewMode = signal<'TREE' | 'TABLE' | 'SPLIT'>('TREE');

  // Selected Exam Set (Bộ Đề) in SPLIT view mode
  readonly selectedSeriesId = signal<string>('ets-2024');

  // Filters
  readonly selectedCategory = signal<'ALL' | 'ETS' | 'HACKER' | 'OTHER'>('ALL');
  readonly seriesSearchKeyword = signal<string>(''); // Filter in left column (Bộ Đề)
  readonly searchKeyword = signal<string>(''); // Filter in right column (Bài Test)
  readonly statusFilter = signal<TestStatus | 'ALL'>('ALL');
  readonly testTypeFilter = signal<TestType | 'ALL'>('ALL');
  readonly seriesFilter = signal<string>('');

  // Expand state for Tree view mode
  readonly expandedCategoryMap = signal<Record<string, boolean>>({ ETS: true, HACKER: true, OTHER: true });
  readonly expandedSeriesMap = signal<Record<string, boolean>>({});

  // Stats
  readonly totalTestsCount = signal<number>(0);
  readonly publishedCount = signal<number>(0);
  readonly pendingReviewCount = signal<number>(0);
  readonly draftCount = signal<number>(0);
  readonly summaryItems = computed<AdminStatItem[]>(() => [
    { labelKey: 'admin.testStats.totalSeries', value: this.totalSetsCount(), icon: 'book', tone: 'primary' },
    { labelKey: 'admin.testStats.totalTests', value: this.totalTestsCount(), icon: 'test', tone: 'success' },
    { labelKey: 'admin.testStats.published', value: this.publishedCount(), icon: 'check', tone: 'info' },
    { labelKey: 'admin.testStats.pendingReview', value: this.pendingReviewCount(), icon: 'clock', tone: 'warning' }
  ]);

  // Pagination (For Table view)
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(100);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);

  // Modal Create Manual Test / Add Test to Set
  readonly isCreateModalOpen = signal<boolean>(false);
  readonly isSubmittingCreate = signal<boolean>(false);
  modalMode: 'ADD_TEST_TO_SET' | 'CREATE_NEW_SET' | 'MANUAL' = 'ADD_TEST_TO_SET';
  newTestCode = '';
  newTestTitle = '';
  newTestTitleVi = '';
  newTestType: TestType = 'FULL_TEST';
  newTotalQuestions = 200;
  newDurationMinutes = 120;
  newTargetScore = 700;
  newSeries = 'ETS 2024';
  newSeriesDbId?: number;
  newTestNumber = 1;
  newSeriesImageUrl = '';

  // Modal Quick Edit Test Title
  readonly isQuickEditTitleModalOpen = signal<boolean>(false);
  readonly isSubmittingQuickEditTitle = signal<boolean>(false);
  quickEditTest: ToeicTest | null = null;
  quickEditTitle = '';
  quickEditTitleVi = '';

  // Modal Change Series Cover
  readonly isChangeCoverModalOpen = signal<boolean>(false);
  readonly isSubmittingCover = signal<boolean>(false);
  targetSeriesForCover: SeriesGroup | null = null;
  selectedCoverFile: File | null = null;
  coverPreviewUrl: string | null = null;
  customCoverUrl = '';
  isDragOverCover = false;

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

  // ==========================================
  // COMPUTED SIGNALS FOR 2-COLUMN & TREE VIEWS
  // ==========================================

  // All Series Groups from tests & DB series (Consolidated case-insensitively and by seriesId)
  readonly allSeriesGroups = computed<SeriesGroup[]>(() => {
    const allTests = this.tests();
    const expSeries = this.expandedSeriesMap();
    const dbList = this.seriesList();

    // Map by normalized key: lower-cased trimmed seriesName
    const seriesMap = new Map<string, { info: Partial<SeriesGroup>; tests: ToeicTest[] }>();

    // 1. Initialize all DB series groups first
    for (const dbs of dbList) {
      const key = dbs.seriesName.trim().toLowerCase();
      let cat: 'ETS' | 'HACKER' | 'OTHER' = 'OTHER';
      if (dbs.category === 'ETS' || dbs.category === 'HACKER') {
        cat = dbs.category;
      } else if (dbs.seriesName.toLowerCase().includes('ets')) {
        cat = 'ETS';
      } else if (dbs.seriesName.toLowerCase().includes('hacker')) {
        cat = 'HACKER';
      }
      const sId = dbs.seriesName.toLowerCase().replace(/\s+/g, '-');
      seriesMap.set(key, {
        info: {
          id: sId,
          name: dbs.seriesName,
          rawSeries: dbs.seriesName,
          category: cat,
          seriesDbId: dbs.id,
          imageUrl: dbs.imageUrl || undefined,
          description: dbs.description
        },
        tests: []
      });
    }

    // 2. Distribute all tests into their matched series group
    for (const t of allTests) {
      let matchedKey: string | null = null;
      if (t.seriesId) {
        const foundDb = dbList.find(d => d.id === t.seriesId);
        if (foundDb) {
          matchedKey = foundDb.seriesName.trim().toLowerCase();
        }
      }
      if (!matchedKey && t.series) {
        const lower = t.series.trim().toLowerCase();
        if (seriesMap.has(lower)) {
          matchedKey = lower;
        } else {
          // Check stripped spaces
          const stripped = lower.replace(/\s+/g, '');
          for (const k of seriesMap.keys()) {
            if (k.replace(/\s+/g, '') === stripped) {
              matchedKey = k;
              break;
            }
          }
        }
      }

      if (!matchedKey) {
        const raw = (t.series || 'Bộ Đề Tự Do').trim();
        matchedKey = raw.toLowerCase();
        if (!seriesMap.has(matchedKey)) {
          let cat: 'ETS' | 'HACKER' | 'OTHER' = 'OTHER';
          if (matchedKey.includes('ets')) cat = 'ETS';
          else if (matchedKey.includes('hacker')) cat = 'HACKER';
          seriesMap.set(matchedKey, {
            info: {
              id: matchedKey.replace(/\s+/g, '-'),
              name: this.formatSeriesName(raw),
              rawSeries: raw,
              category: cat,
              seriesDbId: t.seriesId,
              imageUrl: t.imageUrl || undefined
            },
            tests: []
          });
        }
      }

      seriesMap.get(matchedKey)!.tests.push(t);
    }

    const groups: SeriesGroup[] = [];
    seriesMap.forEach((entry, key) => {
      const testsInSeries = entry.tests;
      const imageUrl = entry.info.imageUrl || testsInSeries.find(t => t.imageUrl)?.imageUrl || undefined;

      testsInSeries.forEach(t => {
        if (!t.imageUrl) {
          t.imageUrl = imageUrl;
        }
      });

      // Sort tests within series by testNumber ascending (1 -> 10)
      testsInSeries.sort((a, b) => {
        const numA = a.testNumber != null ? a.testNumber : (this.parseTestNumber(a.title) || 0);
        const numB = b.testNumber != null ? b.testNumber : (this.parseTestNumber(b.title) || 0);
        return numA - numB;
      });

      const seriesId = entry.info.id || key.replace(/\s+/g, '-');
      const totalQuestions = testsInSeries.reduce((acc, cur) => acc + (cur.totalQuestions || 0), 0);
      const published = testsInSeries.filter(t => t.status === 'PUBLISHED').length;

      groups.push({
        id: seriesId,
        name: entry.info.name || key,
        rawSeries: entry.info.rawSeries || key,
        category: entry.info.category || 'OTHER',
        expanded: expSeries[seriesId] !== undefined ? expSeries[seriesId] : true,
        totalTests: testsInSeries.length,
        publishedTests: published,
        totalQuestions,
        tests: testsInSeries,
        seriesDbId: entry.info.seriesDbId,
        imageUrl,
        description: entry.info.description
      });
    });

    // Sort series groups (ETS 2026, 2024, 2023 ... 2018; Hacker 3, 2)
    groups.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
    return groups;
  });

  // Filtered Series Groups (For Left Column: Bộ Đề)
  readonly filteredSeriesGroups = computed<SeriesGroup[]>(() => {
    const groups = this.allSeriesGroups();
    const cat = this.selectedCategory();
    const kw = this.seriesSearchKeyword().trim().toLowerCase();

    return groups.filter(g => {
      if (cat !== 'ALL' && g.category !== cat) return false;
      if (kw) {
        const matchName = g.name.toLowerCase().includes(kw);
        const matchRaw = g.rawSeries.toLowerCase().includes(kw);
        if (!matchName && !matchRaw) return false;
      }
      return true;
    });
  });

  // Currently Selected Series Group (For Right Column: Các Test trong bộ đề)
  readonly selectedSeriesGroup = computed<SeriesGroup | null>(() => {
    const groups = this.filteredSeriesGroups();
    if (groups.length === 0) {
      const all = this.allSeriesGroups();
      return all.length > 0 ? all[0] : null;
    }
    const currentId = this.selectedSeriesId();
    const found = groups.find(g => g.id === currentId);
    return found || groups[0];
  });

  // Tests of the currently selected Series, with search & status filter applied
  readonly selectedSeriesTests = computed<ToeicTest[]>(() => {
    const group = this.selectedSeriesGroup();
    if (!group) return [];

    const kw = this.searchKeyword().trim().toLowerCase();
    const status = this.statusFilter();
    const type = this.testTypeFilter();

    return group.tests.filter(t => {
      if (status !== 'ALL' && t.status !== status) return false;
      if (type !== 'ALL' && t.testType !== type) return false;
      if (kw) {
        const matchCode = (t.testCode || '').toLowerCase().includes(kw);
        const matchTitle = (t.title || '').toLowerCase().includes(kw);
        const matchTitleVi = (t.titleVi || '').toLowerCase().includes(kw);
        if (!matchCode && !matchTitle && !matchTitleVi) return false;
      }
      return true;
    });
  });

  // Total Exam Sets counts
  readonly totalSetsCount = computed<number>(() => this.allSeriesGroups().length);
  readonly etsSetsCount = computed<number>(() => this.allSeriesGroups().filter(s => s.category === 'ETS').length);
  readonly hackerSetsCount = computed<number>(() => this.allSeriesGroups().filter(s => s.category === 'HACKER').length);

  // Category Groups (For Tree view mode - with search keyword filtering)
  readonly categoryGroups = computed<CategoryGroup[]>(() => {
    const seriesGroups = this.allSeriesGroups();
    const expCat = this.expandedCategoryMap();
    const catFilter = this.selectedCategory();
    const kw = this.searchKeyword().trim().toLowerCase();
    const categories: CategoryGroup[] = [];

    const filterSeries = (list: SeriesGroup[]) => {
      if (!kw) return list;
      return list
        .map(s => {
          const nameMatches = s.name.toLowerCase().includes(kw) || s.rawSeries.toLowerCase().includes(kw);
          const matchingTests = s.tests.filter(
            t =>
              (t.testCode || '').toLowerCase().includes(kw) ||
              (t.title || '').toLowerCase().includes(kw) ||
              (t.titleVi || '').toLowerCase().includes(kw)
          );
          if (nameMatches || matchingTests.length > 0) {
            return {
              ...s,
              expanded: true,
              tests: nameMatches ? s.tests : matchingTests
            };
          }
          return null;
        })
        .filter((s): s is SeriesGroup => s !== null);
    };

    const etsSeries = filterSeries(seriesGroups.filter(s => s.category === 'ETS'));
    if (catFilter === 'ALL' || catFilter === 'ETS') {
      if (etsSeries.length > 0) {
        categories.push({
          key: 'ETS',
          title: 'BỘ ĐỀ ETS TOEIC CHÍNH THỨC',
          subtitle: 'Bộ đề thi chuẩn hóa từ Viện Khảo thí Giáo dục Hoa Kỳ (ETS)',
          badge: 'ETS Official',
          expanded: kw ? true : expCat['ETS'] !== false,
          totalTests: etsSeries.reduce((a, c) => a + c.totalTests, 0),
          publishedTests: etsSeries.reduce((a, c) => a + c.publishedTests, 0),
          seriesList: etsSeries
        });
      }
    }

    const hackerSeries = filterSeries(seriesGroups.filter(s => s.category === 'HACKER'));
    if (catFilter === 'ALL' || catFilter === 'HACKER') {
      if (hackerSeries.length > 0) {
        categories.push({
          key: 'HACKER',
          title: 'BỘ ĐỀ HACKERS TOEIC NÂNG CAO',
          subtitle: 'Bộ đề độ khó cao giúp chinh phục mục tiêu 800+ và 900+ TOEIC',
          badge: 'Hackers Exam',
          expanded: kw ? true : expCat['HACKER'] !== false,
          totalTests: hackerSeries.reduce((a, c) => a + c.totalTests, 0),
          publishedTests: hackerSeries.reduce((a, c) => a + c.publishedTests, 0),
          seriesList: hackerSeries
        });
      }
    }

    const otherSeries = filterSeries(seriesGroups.filter(s => s.category === 'OTHER'));
    if (catFilter === 'ALL' || catFilter === 'OTHER') {
      if (otherSeries.length > 0) {
        categories.push({
          key: 'OTHER',
          title: 'BỘ ĐỀ THI TỰ DO & KHÁC',
          subtitle: 'Đề thi tự biên soạn, đề mini-test và đề thi xếp lớp đầu vào',
          badge: 'Custom Sets',
          expanded: kw ? true : expCat['OTHER'] !== false,
          totalTests: otherSeries.reduce((a, c) => a + c.totalTests, 0),
          publishedTests: otherSeries.reduce((a, c) => a + c.publishedTests, 0),
          seriesList: otherSeries
        });
      }
    }

    return categories;
  });

  ngOnInit(): void {
    this.loadSeries();
    this.loadTests();
    this.loadStats();
  }

  loadSeries(): void {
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
          const list = res.data.content || [];
          this.tests.set(list);
          this.totalElements.set(res.data.totalElements || 0);
          this.totalPages.set(res.data.totalPages || 0);

          // Select first series if current selection not in list
          if (list.length > 0) {
            const currentSelected = this.selectedSeriesId();
            const exists = this.allSeriesGroups().some(g => g.id === currentSelected);
            if (!exists && this.allSeriesGroups().length > 0) {
              this.selectedSeriesId.set(this.allSeriesGroups()[0].id);
            }
          }

          this.isLoading.set(false);
        },
        error: err => {
          this.errorMessage.set(err.error?.message || 'Không thể tải danh sách bộ đề thi');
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

  // ==========================================
  // VIEW MODE & SELECTION HANDLERS
  // ==========================================

  switchViewMode(mode: 'TREE'): void {
    this.viewMode.set(mode);
    this.pageSize.set(100);
    this.currentPage.set(0);
    this.loadTests();
  }

  selectSeries(seriesId: string): void {
    this.selectedSeriesId.set(seriesId);
  }

  selectCategory(cat: 'ALL' | 'ETS' | 'HACKER' | 'OTHER'): void {
    this.selectedCategory.set(cat);
  }

  toggleCategory(catKey: 'ETS' | 'HACKER' | 'OTHER'): void {
    const current = this.expandedCategoryMap();
    const isExp = current[catKey] !== false;
    this.expandedCategoryMap.set({ ...current, [catKey]: !isExp });
  }

  toggleSeries(seriesId: string): void {
    const current = this.expandedSeriesMap();
    const isExp = current[seriesId] !== false;
    this.expandedSeriesMap.set({ ...current, [seriesId]: !isExp });
  }

  expandAll(): void {
    const currentCat = { ...this.expandedCategoryMap() };
    (['ETS', 'HACKER', 'OTHER'] as const).forEach(k => (currentCat[k] = true));
    this.expandedCategoryMap.set(currentCat);

    const seriesMap: Record<string, boolean> = {};
    this.tests().forEach(t => {
      if (t.series) {
        seriesMap[t.series.toLowerCase().replace(/\s+/g, '-')] = true;
      }
    });
    this.expandedSeriesMap.set(seriesMap);
  }

  collapseAll(): void {
    const seriesMap: Record<string, boolean> = {};
    this.tests().forEach(t => {
      if (t.series) {
        seriesMap[t.series.toLowerCase().replace(/\s+/g, '-')] = false;
      }
    });
    this.expandedSeriesMap.set(seriesMap);
  }

  // ==========================================
  // MODAL CREATION WORKFLOWS
  // ==========================================

  // Action: Thêm Bài Test Vào Bộ Đề Đang Chọn (Add test to selected set)
  openAddTestToSetModal(targetSeries?: SeriesGroup): void {
    const set = targetSeries || this.selectedSeriesGroup();
    const setName = set?.name || 'ETS 2024';

    // Find next available test number in series
    let nextNum = 1;
    const existingNums = new Set(
      (set?.tests || [])
        .map(t => t.testNumber || this.parseTestNumber(t.title) || 0)
        .filter(n => n > 0)
    );
    while (existingNums.has(nextNum)) {
      nextNum++;
    }

    const cleanPrefix = setName.replace(/\s+/g, '').toUpperCase();
    let candidateCode = `${cleanPrefix}-T${nextNum}`;
    const allExistingCodes = new Set(this.tests().map(t => (t.testCode || '').toUpperCase()));
    while (allExistingCodes.has(candidateCode.toUpperCase())) {
      nextNum++;
      candidateCode = `${cleanPrefix}-T${nextNum}`;
    }

    this.modalMode = 'ADD_TEST_TO_SET';
    this.newSeries = setName;
    this.newSeriesDbId = set?.seriesDbId;
    this.newTestNumber = nextNum;
    this.newTestCode = candidateCode;
    this.newTestTitle = `${setName} Test ${nextNum}`;
    this.newTestTitleVi = `Đề thi thử ${setName} Đề ${nextNum}`;
    this.newTestType = 'FULL_TEST';
    this.newTotalQuestions = 200;
    this.newDurationMinutes = 120;
    this.newTargetScore = 700;
    this.newSeriesImageUrl = set?.imageUrl || '';
    this.isCreateModalOpen.set(true);
  }

  // Action: Tạo Bộ Đề Mới (Create new Exam Set)
  openCreateSetModal(): void {
    this.modalMode = 'CREATE_NEW_SET';
    this.newSeries = 'ETS 2025';
    this.newSeriesDbId = undefined;

    let nextNum = 1;
    let candidateCode = 'ETS2025-T1';
    const allExistingCodes = new Set(this.tests().map(t => (t.testCode || '').toUpperCase()));
    while (allExistingCodes.has(candidateCode.toUpperCase())) {
      nextNum++;
      candidateCode = `ETS2025-T${nextNum}`;
    }

    this.newTestNumber = nextNum;
    this.newTestCode = candidateCode;
    this.newTestTitle = `ETS 2025 Test ${nextNum}`;
    this.newTestTitleVi = `Đề thi thử ETS 2025 Đề ${nextNum}`;
    this.newTestType = 'FULL_TEST';
    this.newTotalQuestions = 200;
    this.newDurationMinutes = 120;
    this.newTargetScore = 700;
    this.newSeriesImageUrl = '';
    this.isCreateModalOpen.set(true);
  }

  // Legacy manual create
  openCreateModal(): void {
    this.openAddTestToSetModal();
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
      this.showError('Mã bài test và tiêu đề không được để trống');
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
      seriesId: this.modalMode === 'ADD_TEST_TO_SET' ? this.newSeriesDbId : undefined,
      imageUrl: this.newSeriesImageUrl.trim() || undefined,
      testNumber: this.newTestNumber
    };

    this.isSubmittingCreate.set(true);
    this.examService.createTest(req).subscribe({
      next: res => {
        this.isSubmittingCreate.set(false);
        this.isCreateModalOpen.set(false);
        this.showSuccess(`Đã thêm bài test ${res.data.title} vào bộ đề ${res.data.series} thành công!`);

        // Select and expand the series of the created test
        if (res.data.series) {
          const sId = res.data.series.toLowerCase().replace(/\s+/g, '-');
          this.selectedSeriesId.set(sId);
          this.expandedSeriesMap.update(m => ({ ...m, [sId]: true }));
        }

        this.loadTests();
        this.loadStats();
        this.router.navigate(['/admin/tests', res.data.id, 'edit']);
      },
      error: err => {
        this.isSubmittingCreate.set(false);
        this.showError(err.error?.message || 'Tạo bài test thất bại');
      }
    });
  }

  // Random Generation
  openRandomModal(): void {
    const currentSet = this.selectedSeriesGroup();
    const setName = currentSet?.name || 'ETS 2024';
    this.randomTestCode = 'RND-' + Math.floor(1000 + Math.random() * 9000);
    this.randomTestTitle = `Đề ngẫu nhiên ${setName} ` + new Date().toLocaleDateString('vi-VN');
    this.randomTestType = 'FULL_TEST';
    this.randomSeries = setName;
    this.randomDiffEasy = 30;
    this.randomDiffMed = 50;
    this.randomDiffHard = 20;
    this.isRandomModalOpen.set(true);
  }

  submitRandomGeneration(): void {
    if (!this.randomTestCode.trim() || !this.randomTestTitle.trim()) {
      this.showError('Vui lòng nhập mã test và tiêu đề');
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
        this.showSuccess('Đã sinh đề thi ngẫu nhiên vào bộ đề thành công!');
        this.loadTests();
        this.loadStats();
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
    const currentSet = this.selectedSeriesGroup();
    this.importFile = null;
    this.importSeries = currentSet?.name || 'ETS 2024';
    this.importTestNumber = (currentSet?.tests.length || 0) + 1;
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
            `Import thành công! Đã xử lý ${res.data.totalQuestions} câu vào bộ đề ${this.importSeries}`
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
        this.showSuccess('Đã xóa mềm bài test khỏi bộ đề');
        this.loadTests();
        this.loadStats();
      },
      error: err => {
        this.deletingTest.set(null);
        this.showError(err.error?.message || 'Xóa bài test thất bại');
      }
    });
  }

  // Quick Workflow Actions
  onSubmitReview(test: ToeicTest): void {
    this.examService.submitReview(test.id).subscribe({
      next: () => {
        this.showSuccess('Đã gửi bài test lên phê duyệt');
        this.loadTests();
        this.loadStats();
      },
      error: err => this.showError(err.error?.message || 'Gửi phê duyệt thất bại')
    });
  }

  onPublish(test: ToeicTest): void {
    this.examService.publishTest(test.id).subscribe({
      next: () => {
        this.showSuccess('Đã phát hành bài test thành công');
        this.loadTests();
        this.loadStats();
      },
      error: err => this.showError(err.error?.message || 'Phát hành bài test thất bại')
    });
  }

  onArchive(test: ToeicTest): void {
    this.examService.archiveTest(test.id).subscribe({
      next: () => {
        this.showSuccess('Đã lưu trữ bài test');
        this.loadTests();
        this.loadStats();
      },
      error: err => this.showError(err.error?.message || 'Lưu trữ bài test thất bại')
    });
  }

  onUnarchive(test: ToeicTest): void {
    this.examService.unarchiveTest(test.id).subscribe({
      next: () => {
        this.showSuccess('Đã khôi phục bài test từ kho lưu trữ');
        this.loadTests();
        this.loadStats();
      },
      error: err => this.showError(err.error?.message || 'Khôi phục bài test thất bại')
    });
  }

  // Navigation
  openEdit(testId: number): void {
    this.router.navigate(['/admin/tests', testId, 'edit']);
  }

  openQuickEditTitleModal(test: ToeicTest): void {
    this.quickEditTest = test;
    this.quickEditTitle = test.title || '';
    this.quickEditTitleVi = test.titleVi || '';
    this.isQuickEditTitleModalOpen.set(true);
  }

  saveQuickEditTitle(): void {
    if (!this.quickEditTest || !this.quickEditTitle.trim()) {
      this.showError('Tiêu đề đề thi không được để trống.');
      return;
    }
    this.isSubmittingQuickEditTitle.set(true);
    this.examService.updateTest(this.quickEditTest.id, {
      title: this.quickEditTitle.trim(),
      titleVi: this.quickEditTitleVi.trim() || undefined
    }).subscribe({
      next: () => {
        this.isSubmittingQuickEditTitle.set(false);
        this.isQuickEditTitleModalOpen.set(false);
        this.showSuccess('Cập nhật tiêu đề đề thi thành công!');
        this.loadTests();
      },
      error: err => {
        this.isSubmittingQuickEditTitle.set(false);
        this.showError(err?.error?.message || 'Không thể cập nhật tiêu đề.');
      }
    });
  }

  openPreview(testId: number): void {
    this.router.navigate(['/admin/tests', testId, 'preview']);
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

  parseTestNumber(title: string): number {
    if (!title) return 0;
    const match = title.match(/test\s*(\d+)/i) || title.match(/t(\d+)/i) || title.match(/(\d+)$/);
    return match ? parseInt(match[1], 10) : 0;
  }

  formatSeriesName(raw: string): string {
    if (!raw) return 'Bộ Đề Tự Do';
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

  onCoverImgError(event: Event): void {
    const target = event.target as HTMLElement;
    if (target) {
      target.style.display = 'none';
    }
  }

  openChangeSeriesCoverModal(group: SeriesGroup): void {
    this.targetSeriesForCover = group;
    this.selectedCoverFile = null;
    this.coverPreviewUrl = group.imageUrl || null;
    this.customCoverUrl = group.imageUrl || '';
    this.isDragOverCover = false;
    this.isChangeCoverModalOpen.set(true);
  }

  onCoverFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.handleCoverFile(input.files[0]);
    }
  }

  onCoverDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOverCover = true;
  }

  onCoverDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOverCover = false;
  }

  onCoverFileDropped(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOverCover = false;
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      const file = event.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        this.handleCoverFile(file);
      } else {
        this.showError('Vui lòng chọn tệp định dạng hình ảnh (.png, .jpg, .jpeg, .webp)');
      }
    }
  }

  private handleCoverFile(file: File): void {
    if (file.size > 10 * 1024 * 1024) {
      this.showError('Kích thước ảnh không được vượt quá 10MB');
      return;
    }
    this.selectedCoverFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      this.coverPreviewUrl = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  }

  removeSelectedCover(): void {
    this.selectedCoverFile = null;
    this.coverPreviewUrl = null;
    this.customCoverUrl = '';
  }

  onCustomCoverUrlChange(url: string): void {
    this.customCoverUrl = url;
    if (url.trim()) {
      this.selectedCoverFile = null;
      this.coverPreviewUrl = url.trim();
    } else if (!this.selectedCoverFile) {
      this.coverPreviewUrl = null;
    }
  }

  saveSeriesCover(): void {
    if (!this.targetSeriesForCover) return;
    const dbId = this.targetSeriesForCover.seriesDbId;

    this.isSubmittingCover.set(true);

    // Case 1: Local file upload directly from user's computer
    if (this.selectedCoverFile) {
      if (dbId) {
        this.examService.uploadSeriesCover(dbId, this.selectedCoverFile).subscribe({
          next: (res) => {
            this.handleCoverSaveSuccess(res.data?.imageUrl);
          },
          error: (err) => {
            this.isSubmittingCover.set(false);
            this.showError(err.error?.message || 'Không thể upload ảnh bìa bộ đề');
          }
        });
      } else {
        // Upload media first, then create series
        this.examService.uploadMedia(this.selectedCoverFile, 'image').subscribe({
          next: (res) => {
            const uploadedUrl = res.data?.fileUrl;
            this.createOrUpdateSeriesWithUrl(uploadedUrl);
          },
          error: (err) => {
            this.isSubmittingCover.set(false);
            this.showError(err.error?.message || 'Không thể upload ảnh bìa bộ đề');
          }
        });
      }
      return;
    }

    // Case 2: URL or cleared image
    const finalUrl = this.customCoverUrl.trim();
    if (dbId) {
      this.examService.updateSeriesImage(dbId, finalUrl).subscribe({
        next: (res) => {
          this.handleCoverSaveSuccess(res.data?.imageUrl);
        },
        error: (err) => {
          this.isSubmittingCover.set(false);
          this.showError(err.error?.message || 'Lỗi khi cập nhật ảnh bìa bộ đề');
        }
      });
    } else {
      this.createOrUpdateSeriesWithUrl(finalUrl);
    }
  }

  private createOrUpdateSeriesWithUrl(url?: string): void {
    if (!this.targetSeriesForCover) return;
    const req: CreateTestSeriesRequest = {
      seriesName: this.targetSeriesForCover.name,
      category: this.targetSeriesForCover.category,
      imageUrl: url || undefined
    };
    this.examService.createSeries(req).subscribe({
      next: (res) => {
        this.handleCoverSaveSuccess(res.data?.imageUrl);
      },
      error: (err) => {
        this.isSubmittingCover.set(false);
        this.showError(err.error?.message || 'Lỗi khi tạo bộ đề');
      }
    });
  }

  private handleCoverSaveSuccess(imageUrl?: string): void {
    this.isSubmittingCover.set(false);
    this.isChangeCoverModalOpen.set(false);
    const seriesName = this.targetSeriesForCover?.name;
    const count = this.targetSeriesForCover?.totalTests || 0;
    if (imageUrl) {
      this.showSuccess(`Đã lưu ảnh bìa bộ đề ${seriesName} và áp dụng cho toàn bộ ${count} bài test!`);
    } else {
      this.showSuccess(`Đã gỡ ảnh bìa bộ đề ${seriesName} cho toàn bộ ${count} bài test!`);
    }
    this.loadSeries();
    this.loadTests();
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
