import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ExamService } from '../../../../core/services/exam.service';
import {
  RejectTestRequest,
  TestQuestionItem,
  TestStatus,
  ToeicTest,
  ToeicTestDetail
} from '../../../../core/models/exam.model';
import { TranslationService } from '../../../../core/services/translation.service';
import { TranslatePipe } from '../../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-admin-test-preview',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './admin-test-preview.component.html',
  styleUrl: './admin-test-preview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminTestPreviewComponent implements OnInit {
  private readonly examService = inject(ExamService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly translationService = inject(TranslationService);

  readonly test = signal<ToeicTest | null>(null);
  readonly questions = signal<TestQuestionItem[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  testId: number = 0;

  // View Mode: 'ADMIN' (Full answers & explanation) vs 'STUDENT' (Masked answers)
  readonly previewMode = signal<'ADMIN' | 'STUDENT'>('ADMIN');

  // Reject Modal
  readonly isRejectModalOpen = signal<boolean>(false);
  readonly isSubmittingReject = signal<boolean>(false);
  rejectionReason = '';

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      this.testId = Number(idParam);
      this.loadExamData();
    } else {
      this.errorMessage.set('Không tìm thấy mã đề thi');
      this.isLoading.set(false);
    }
  }

  loadExamData(): void {
    this.isLoading.set(true);

    if (this.previewMode() === 'STUDENT') {
      // Load masked exam paper
      this.examService.getExamPaperPreview(this.testId).subscribe({
        next: res => {
          this.test.set(res.data.test);
          this.questions.set(res.data.questions || []);
          this.isLoading.set(false);
        },
        error: err => {
          this.errorMessage.set(err.error?.message || 'Không thể tải đề thi xem trước');
          this.isLoading.set(false);
        }
      });
    } else {
      // Load full admin detail
      this.examService.getTestDetail(this.testId).subscribe({
        next: res => {
          this.test.set(res.data.test);
          this.questions.set(res.data.questions || []);
          this.isLoading.set(false);
        },
        error: err => {
          this.errorMessage.set(err.error?.message || 'Không thể tải chi tiết đề thi');
          this.isLoading.set(false);
        }
      });
    }
  }

  switchMode(mode: 'ADMIN' | 'STUDENT'): void {
    if (this.previewMode() !== mode) {
      this.previewMode.set(mode);
      this.loadExamData();
    }
  }

  // Workflow Actions
  onSubmitReview(): void {
    this.examService.submitReview(this.testId).subscribe({
      next: res => {
        this.test.set(res.data);
        this.showSuccess('Đã gửi đề thi lên phê duyệt');
      },
      error: err => this.showError(err.error?.message || 'Gửi phê duyệt thất bại')
    });
  }

  onApprove(): void {
    this.examService.approveTest(this.testId).subscribe({
      next: res => {
        this.test.set(res.data);
        this.showSuccess('Đề thi đã được phê duyệt thành công (APPROVED)');
      },
      error: err => this.showError(err.error?.message || 'Phê duyệt thất bại')
    });
  }

  openRejectModal(): void {
    this.rejectionReason = '';
    this.isRejectModalOpen.set(true);
  }

  submitReject(): void {
    if (!this.rejectionReason.trim()) {
      this.showError('Vui lòng nhập lý do từ chối đề thi');
      return;
    }

    const req: RejectTestRequest = { rejectionReason: this.rejectionReason.trim() };
    this.isSubmittingReject.set(true);

    this.examService.rejectTest(this.testId, req).subscribe({
      next: res => {
        this.isSubmittingReject.set(false);
        this.isRejectModalOpen.set(false);
        this.test.set(res.data);
        this.showSuccess('Đã từ chối đề thi kèm lý do');
      },
      error: err => {
        this.isSubmittingReject.set(false);
        this.showError(err.error?.message || 'Từ chối đề thi thất bại');
      }
    });
  }

  onPublish(): void {
    this.examService.publishTest(this.testId).subscribe({
      next: res => {
        this.test.set(res.data);
        this.showSuccess('Đã xuất bản đề thi cho học viên làm bài (PUBLISHED)');
      },
      error: err => this.showError(err.error?.message || 'Xuất bản thất bại')
    });
  }

  onArchive(): void {
    this.examService.archiveTest(this.testId).subscribe({
      next: res => {
        this.test.set(res.data);
        this.showSuccess('Đã chuyển đề thi vào kho lưu trữ (ARCHIVED)');
      },
      error: err => this.showError(err.error?.message || 'Lưu trữ thất bại')
    });
  }

  onUnarchive(): void {
    this.examService.unarchiveTest(this.testId).subscribe({
      next: res => {
        this.test.set(res.data);
        this.showSuccess('Đã khôi phục phát hành đề thi');
      },
      error: err => this.showError(err.error?.message || 'Khôi phục thất bại')
    });
  }

  goToEdit(): void {
    this.router.navigate(['/admin/tests', this.testId, 'edit']);
  }

  isFirstQuestionOfPassage(index: number): boolean {
    const list = this.questions();
    const current = list[index];
    if (!current?.passage) return false;
    if (index === 0) return true;
    const prev = list[index - 1];
    return prev?.passage?.id !== current.passage.id;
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
