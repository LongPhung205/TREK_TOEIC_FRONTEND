import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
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

  // Pagination
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(15);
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

  onSearchChange(): void {
    this.currentPage.set(0);
    this.loadTests();
  }

  onFilterChange(): void {
    this.currentPage.set(0);
    this.loadTests();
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
