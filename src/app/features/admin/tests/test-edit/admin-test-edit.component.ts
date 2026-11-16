import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ExamService } from '../../../../core/services/exam.service';
import {
  AddTestQuestionsRequest,
  DifficultyLevel,
  Question,
  RandomTestGenerateRequest,
  ReorderTestQuestionsRequest,
  TestQuestionItem,
  TestStatus,
  TestType,
  ToeicTest
} from '../../../../core/models/exam.model';
import { TranslationService } from '../../../../core/services/translation.service';
import { TranslatePipe } from '../../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-admin-test-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './admin-test-edit.component.html',
  styleUrl: './admin-test-edit.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminTestEditComponent implements OnInit {
  private readonly examService = inject(ExamService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly translationService = inject(TranslationService);

  readonly test = signal<ToeicTest | null>(null);
  readonly questions = signal<TestQuestionItem[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly isSaving = signal<boolean>(false);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  testId: number = 0;

  // Question Picker Modal (Thêm từ ngân hàng)
  readonly isPickerModalOpen = signal<boolean>(false);
  readonly pickerQuestions = signal<Question[]>([]);
  readonly isPickerLoading = signal<boolean>(false);
  readonly selectedQuestionIds = signal<Set<number>>(new Set());
  pickerPartFilter: number | 'ALL' = 'ALL';
  pickerDiffFilter: DifficultyLevel | 'ALL' = 'ALL';
  pickerKeyword = '';

  // Random Matrix Modal
  readonly isRandomMatrixModalOpen = signal<boolean>(false);
  readonly isSubmittingRandomMatrix = signal<boolean>(false);
  randomDiffEasy = 30;
  randomDiffMed = 50;
  randomDiffHard = 20;

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      this.testId = Number(idParam);
      this.loadTestDetail();
    } else {
      this.errorMessage.set('Không tìm thấy mã đề thi');
      this.isLoading.set(false);
    }
  }

  loadTestDetail(): void {
    this.isLoading.set(true);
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

  // Remove question from test
  removeQuestion(questionId: number): void {
    this.examService.removeQuestionFromTest(this.testId, questionId).subscribe({
      next: res => {
        this.questions.set(res.data.questions || []);
        if (res.data.test) this.test.set(res.data.test);
        this.showSuccess('Đã gỡ câu hỏi khỏi đề thi');
      },
      error: err => this.showError(err.error?.message || 'Gỡ câu hỏi thất bại')
    });
  }

  // Move display order
  moveQuestion(index: number, direction: 'UP' | 'DOWN'): void {
    const list = [...this.questions()];
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= list.length) return;

    // Swap displayOrder
    const currentItem = list[index];
    const targetItem = list[targetIndex];

    const currentOrder = currentItem.displayOrder;
    currentItem.displayOrder = targetItem.displayOrder;
    targetItem.displayOrder = currentOrder;

    const orders = [
      { questionId: currentItem.questionId, displayOrder: currentItem.displayOrder },
      { questionId: targetItem.questionId, displayOrder: targetItem.displayOrder }
    ];

    const req: ReorderTestQuestionsRequest = { orders };
    this.examService.reorderTestQuestions(this.testId, req).subscribe({
      next: res => {
        this.questions.set(res.data.questions || []);
        this.showSuccess('Đã cập nhật thứ tự câu hỏi');
      },
      error: err => this.showError(err.error?.message || 'Cập nhật thứ tự thất bại')
    });
  }

  // Question Picker Modal
  openQuestionPicker(): void {
    this.selectedQuestionIds.set(new Set());
    this.pickerPartFilter = 'ALL';
    this.pickerDiffFilter = 'ALL';
    this.pickerKeyword = '';
    this.isPickerModalOpen.set(true);
    this.loadPickerQuestions();
  }

  loadPickerQuestions(): void {
    this.isPickerLoading.set(true);
    this.examService
      .filterQuestions(
        this.pickerPartFilter,
        this.pickerDiffFilter,
        undefined,
        undefined,
        this.pickerKeyword,
        0,
        100
      )
      .subscribe({
        next: res => {
          // Exclude questions already in test
          const existingIds = new Set(this.questions().map(q => q.questionId));
          const available = (res.data.content || []).filter(q => !existingIds.has(q.id));
          this.pickerQuestions.set(available);
          this.isPickerLoading.set(false);
        },
        error: () => this.isPickerLoading.set(false)
      });
  }

  toggleSelectQuestion(id: number): void {
    const current = new Set(this.selectedQuestionIds());
    if (current.has(id)) {
      current.delete(id);
    } else {
      current.add(id);
    }
    this.selectedQuestionIds.set(current);
  }

  toggleSelectAll(): void {
    const available = this.pickerQuestions();
    const current = new Set(this.selectedQuestionIds());
    if (current.size === available.length) {
      this.selectedQuestionIds.set(new Set());
    } else {
      this.selectedQuestionIds.set(new Set(available.map(q => q.id)));
    }
  }

  submitAddSelectedQuestions(): void {
    const ids = Array.from(this.selectedQuestionIds());
    if (ids.length === 0) {
      this.showError('Vui lòng chọn ít nhất 1 câu hỏi để gán vào đề');
      return;
    }

    const req: AddTestQuestionsRequest = { questionIds: ids };
    this.examService.addQuestionsToTest(this.testId, req).subscribe({
      next: res => {
        this.questions.set(res.data.questions || []);
        if (res.data.test) this.test.set(res.data.test);
        this.isPickerModalOpen.set(false);
        this.showSuccess(`Đã thêm thành công ${ids.length} câu hỏi vào đề thi!`);
      },
      error: err => this.showError(err.error?.message || 'Thêm câu hỏi vào đề thi thất bại')
    });
  }

  // Random Matrix Modal
  openRandomMatrix(): void {
    this.isRandomMatrixModalOpen.set(true);
  }

  submitRandomMatrix(): void {
    const req: RandomTestGenerateRequest = {
      testType: this.test()?.testType,
      seriesFilter: this.test()?.series,
      difficultyMix: {
        EASY: this.randomDiffEasy,
        MEDIUM: this.randomDiffMed,
        HARD: this.randomDiffHard
      }
    };

    this.isSubmittingRandomMatrix.set(true);
    this.examService.generateRandomTest(this.testId, req).subscribe({
      next: res => {
        this.isSubmittingRandomMatrix.set(false);
        this.isRandomMatrixModalOpen.set(false);
        this.questions.set(res.data.questions || []);
        if (res.data.test) this.test.set(res.data.test);
        this.showSuccess('Đã sinh ngẫu nhiên câu hỏi theo ma trận thành công!');
      },
      error: err => {
        this.isSubmittingRandomMatrix.set(false);
        this.showError(err.error?.message || 'Sinh câu hỏi ngẫu nhiên thất bại');
      }
    });
  }

  // Submit Review Workflow
  onSubmitReview(): void {
    this.examService.submitReview(this.testId).subscribe({
      next: res => {
        this.test.set(res.data);
        this.showSuccess('Đề thi đã được gửi lên Hội đồng Khảo thí phê duyệt!');
      },
      error: err => this.showError(err.error?.message || 'Gửi phê duyệt thất bại')
    });
  }

  goToPreview(): void {
    this.router.navigate(['/admin/tests', this.testId, 'preview']);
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
