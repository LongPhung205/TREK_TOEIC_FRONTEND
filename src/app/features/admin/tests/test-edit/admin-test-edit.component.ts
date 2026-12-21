import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ExamService } from '../../../../core/services/exam.service';
import {
  AddTestQuestionsRequest,
  CreateGroupedQuestionRequest,
  CreatePassageWithQuestionsRequest,
  CreateSingleQuestionRequest,
  DifficultyLevel,
  PassageType,
  Question,
  RandomTestGenerateRequest,
  ReorderTestQuestionsRequest,
  TestQuestionItem,
  ToeicTest,
  UpdateQuestionRequest,
  UpdateToeicTestRequest
} from '../../../../core/models/exam.model';
import { TranslationService } from '../../../../core/services/translation.service';
import { TranslatePipe } from '../../../../core/pipes/translate.pipe';

import {AdminPageHeaderComponent} from '../../../../shared/components/admin-page-header/admin-page-header.component';
@Component({
  selector: 'app-admin-test-edit',
  standalone: true,
  imports: [AdminPageHeaderComponent, CommonModule, FormsModule, RouterLink, TranslatePipe],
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

  testId = 0;

  // 0. Sửa Thông Tin Cơ Bản Đề Thi (Tiêu đề, bộ đề, thời lượng)
  readonly isEditingBasicInfo = signal<boolean>(false);
  readonly isSavingBasicInfo = signal<boolean>(false);
  editTitle = '';
  editTitleVi = '';
  editDurationMinutes = 120;
  editTargetScore = 700;
  editSeries = '';

  // 0.1 Sửa Trực Tiếp Câu Hỏi Trong Đề Thi
  readonly isEditQuestionModalOpen = signal<boolean>(false);
  readonly isSubmittingEditQuestion = signal<boolean>(false);
  editingQuestionId = 0;
  editingPassageId: number | null = null;
  editingPartNumber = 5;
  editingQuestionCode = '';
  editingQuestionText = '';
  editingOptionA = '';
  editingOptionB = '';
  editingOptionC = '';
  editingOptionD = '';
  editingCorrectOption = 'A';
  editingDifficulty: DifficultyLevel = 'MEDIUM';
  editingExplanation = '';
  editingTranscript = '';
  editingAudioUrl = '';
  editingImageUrl = '';

  // Helper: Đề thi có cho phép chỉnh sửa không (DRAFT, REJECTED, ARCHIVED)
  isTestModifiable(): boolean {
    const s = this.test()?.status;
    return s === 'DRAFT' || s === 'REJECTED' || s === 'ARCHIVED';
  }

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

  // 1. Quick Excel Import Modal
  readonly isExcelModalOpen = signal<boolean>(false);
  readonly isSubmittingExcel = signal<boolean>(false);
  excelFile: File | null = null;
  readonly excelLogs = signal<string[]>([]);

  // 2. Single Question Modal
  readonly isSingleModalOpen = signal<boolean>(false);
  readonly isSubmittingSingle = signal<boolean>(false);
  readonly isUploadingSingleImg = signal<boolean>(false);
  readonly isUploadingSingleAudio = signal<boolean>(false);

  singlePartNumber = 5;
  singleQuestionText = '';
  singleImageUrl = '';
  singleAudioUrl = '';
  singleOptionA = '';
  singleOptionB = '';
  singleOptionC = '';
  singleOptionD = '';
  singleCorrectOption = 'A';
  singleDifficulty: DifficultyLevel = 'MEDIUM';
  singleTopicTag = '';
  singleExplanation = '';
  singleTranscript = '';

  // 3. Grouped Question / Passage Modal
  readonly isGroupedModalOpen = signal<boolean>(false);
  readonly isSubmittingGrouped = signal<boolean>(false);
  readonly isUploadingGroupedAudio = signal<boolean>(false);
  readonly isUploadingGroupedImg = signal<boolean>(false);

  groupedPartNumber = 7;
  groupedPassageTitle = '';
  groupedPassageText = '';
  groupedAudioUrl = '';
  groupedImageUrl = '';
  groupedPassageType: PassageType = 'ARTICLE';
  groupedQuestions: CreateGroupedQuestionRequest[] = [];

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

  // Sửa Thông Tin Cơ Bản Đề Thi (Tiêu đề, bộ đề, thời lượng)
  openEditBasicInfo(): void {
    const t = this.test();
    if (!t) return;
    this.editTitle = t.title || '';
    this.editTitleVi = t.titleVi || '';
    this.editDurationMinutes = t.durationMinutes || 120;
    this.editTargetScore = t.targetScore || 700;
    this.editSeries = t.series || '';
    this.isEditingBasicInfo.set(true);
  }

  cancelEditBasicInfo(): void {
    this.isEditingBasicInfo.set(false);
  }

  saveBasicInfo(): void {
    if (!this.editTitle.trim()) {
      this.showError('Tiêu đề đề thi không được để trống.');
      return;
    }
    this.isSavingBasicInfo.set(true);
    const req: UpdateToeicTestRequest = {
      title: this.editTitle.trim(),
      titleVi: this.editTitleVi.trim() || undefined,
      durationMinutes: this.editDurationMinutes,
      targetScore: this.editTargetScore,
      series: this.editSeries.trim() || undefined
    };

    this.examService.updateTest(this.testId, req).subscribe({
      next: () => {
        this.isSavingBasicInfo.set(false);
        this.isEditingBasicInfo.set(false);
        this.showSuccess('Cập nhật tiêu đề và thông tin đề thi thành công!');
        this.loadTestDetail();
      },
      error: err => {
        this.isSavingBasicInfo.set(false);
        this.showError(err?.error?.message || 'Không thể cập nhật thông tin đề thi.');
      }
    });
  }

  // Sửa Trực Tiếp Câu Hỏi Trong Đề
  openEditQuestionModal(item: TestQuestionItem): void {
    const q = item.question;
    this.editingQuestionId = q.id;
    this.editingPassageId = q.passageId ?? item.passage?.id ?? null;
    this.editingPartNumber = q.partNumber;
    this.editingQuestionCode = q.questionCode;
    this.editingQuestionText = q.questionText || '';
    this.editingOptionA = q.optionA || '';
    this.editingOptionB = q.optionB || '';
    this.editingOptionC = q.optionC || '';
    this.editingOptionD = q.optionD || '';
    this.editingCorrectOption = q.correctOption || 'A';
    this.editingDifficulty = q.difficulty || 'MEDIUM';
    this.editingExplanation = q.explanation || '';
    this.editingTranscript = q.transcript || '';
    this.editingAudioUrl = q.audioUrl || '';
    this.editingImageUrl = q.imageUrl || '';
    this.isEditQuestionModalOpen.set(true);
  }

  saveQuestionEdit(): void {
    if (!this.editingQuestionText.trim()) {
      this.showError('Nội dung câu hỏi không được để trống.');
      return;
    }
    this.isSubmittingEditQuestion.set(true);
    const req: UpdateQuestionRequest = {
      passageId: this.editingPassageId,
      partNumber: this.editingPartNumber,
      questionText: this.editingQuestionText.trim(),
      optionA: this.editingOptionA.trim(),
      optionB: this.editingOptionB.trim(),
      optionC: this.editingOptionC.trim(),
      optionD: this.editingOptionD.trim(),
      correctOption: this.editingCorrectOption,
      difficulty: this.editingDifficulty,
      explanation: this.editingExplanation.trim() || undefined,
      transcript: this.editingTranscript.trim() || undefined,
      audioUrl: this.editingAudioUrl.trim() || undefined,
      imageUrl: this.editingImageUrl.trim() || undefined
    };

    this.examService.updateQuestion(this.editingQuestionId, req).subscribe({
      next: () => {
        this.isSubmittingEditQuestion.set(false);
        this.isEditQuestionModalOpen.set(false);
        this.showSuccess('Đã cập nhật nội dung câu hỏi thành công!');
        this.loadTestDetail();
      },
      error: err => {
        this.isSubmittingEditQuestion.set(false);
        this.showError(err?.error?.message || 'Không thể cập nhật câu hỏi.');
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

  // ==========================================
  // 1. EXCEL IMPORT WORKFLOW
  // ==========================================
  openExcelModal(): void {
    this.excelFile = null;
    this.excelLogs.set([]);
    this.isExcelModalOpen.set(true);
  }

  onExcelFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.excelFile = input.files[0];
    }
  }

  downloadExcelTemplate(): void {
    this.examService.downloadExcelTemplate().subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'toeic_questions_template.xlsx';
        a.click();
        window.URL.revokeObjectURL(url);
        this.showSuccess('Đã tải xuống tệp mẫu Excel thành công');
      },
      error: () => this.showError('Không thể tải về tệp mẫu Excel')
    });
  }

  submitExcelImport(): void {
    if (!this.excelFile) {
      this.showError('Vui lòng chọn tệp Excel (.xlsx, .xls) để import');
      return;
    }

    this.isSubmittingExcel.set(true);
    this.examService.importExcelToTest(this.testId, this.excelFile).subscribe({
      next: (res) => {
        this.isSubmittingExcel.set(false);
        this.excelLogs.set(res.data.logs || []);
        this.showSuccess(`Import thành công! Đã thêm ${res.data.totalQuestions} câu hỏi vào đề thi!`);
        this.loadTestDetail();
      },
      error: (err) => {
        this.isSubmittingExcel.set(false);
        this.showError(err.error?.message || 'Import Excel thất bại');
      }
    });
  }

  // ==========================================
  // 2. SINGLE QUESTION WORKFLOW
  // ==========================================
  openSingleQuestionModal(): void {
    this.singlePartNumber = 5;
    this.singleQuestionText = '';
    this.singleImageUrl = '';
    this.singleAudioUrl = '';
    this.singleOptionA = '';
    this.singleOptionB = '';
    this.singleOptionC = '';
    this.singleOptionD = '';
    this.singleCorrectOption = 'A';
    this.singleDifficulty = 'MEDIUM';
    this.singleTopicTag = '';
    this.singleExplanation = '';
    this.singleTranscript = '';
    this.isSingleModalOpen.set(true);
  }

  onSingleImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.isUploadingSingleImg.set(true);
      this.examService.uploadMedia(input.files[0], 'image').subscribe({
        next: (res) => {
          this.isUploadingSingleImg.set(false);
          this.singleImageUrl = res.data?.fileUrl || '';
          this.showSuccess('Đã tải ảnh câu hỏi thành công');
        },
        error: (err) => {
          this.isUploadingSingleImg.set(false);
          this.showError(err.error?.message || 'Tải ảnh thất bại');
        }
      });
    }
  }

  onSingleAudioSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.isUploadingSingleAudio.set(true);
      this.examService.uploadMedia(input.files[0], 'audio').subscribe({
        next: (res) => {
          this.isUploadingSingleAudio.set(false);
          this.singleAudioUrl = res.data?.fileUrl || '';
          this.showSuccess('Đã tải âm thanh câu hỏi thành công');
        },
        error: (err) => {
          this.isUploadingSingleAudio.set(false);
          this.showError(err.error?.message || 'Tải âm thanh thất bại');
        }
      });
    }
  }

  submitSingleQuestion(): void {
    if (!this.singleOptionA.trim() || !this.singleOptionB.trim()) {
      this.showError('Vui lòng nhập ít nhất đáp án A và B');
      return;
    }
    if (this.singlePartNumber !== 2 && !this.singleOptionC.trim()) {
      this.showError('Vui lòng nhập đầy đủ các lựa chọn đáp án');
      return;
    }

    const req: CreateSingleQuestionRequest = {
      partNumber: this.singlePartNumber,
      questionText: this.singleQuestionText.trim(),
      imageUrl: this.singleImageUrl.trim() || undefined,
      audioUrl: this.singleAudioUrl.trim() || undefined,
      optionA: this.singleOptionA.trim(),
      optionB: this.singleOptionB.trim(),
      optionC: this.singleOptionC.trim(),
      optionD: this.singleOptionD.trim() || undefined,
      correctOption: this.singleCorrectOption,
      difficulty: this.singleDifficulty,
      topicTag: this.singleTopicTag.trim() || undefined,
      explanation: this.singleExplanation.trim() || 'Chưa có lời giải chi tiết',
      transcript: this.singleTranscript.trim() || undefined
    };

    this.isSubmittingSingle.set(true);
    this.examService.addSingleQuestionToTest(this.testId, req).subscribe({
      next: (res) => {
        this.isSubmittingSingle.set(false);
        this.isSingleModalOpen.set(false);
        this.questions.set(res.data.questions || []);
        if (res.data.test) this.test.set(res.data.test);
        this.showSuccess('Đã thêm câu hỏi vào đề thi thành công!');
      },
      error: (err) => {
        this.isSubmittingSingle.set(false);
        this.showError(err.error?.message || 'Thêm câu hỏi thất bại');
      }
    });
  }

  // ==========================================
  // 3. GROUPED QUESTION / PASSAGE WORKFLOW
  // ==========================================
  openGroupedQuestionModal(): void {
    this.groupedPartNumber = 7;
    this.groupedPassageTitle = '';
    this.groupedPassageText = '';
    this.groupedAudioUrl = '';
    this.groupedImageUrl = '';
    this.groupedPassageType = 'ARTICLE';
    this.groupedQuestions = [
      {
        questionText: '',
        optionA: '',
        optionB: '',
        optionC: '',
        optionD: '',
        correctOption: 'A',
        difficulty: 'MEDIUM',
        explanation: ''
      },
      {
        questionText: '',
        optionA: '',
        optionB: '',
        optionC: '',
        optionD: '',
        correctOption: 'A',
        difficulty: 'MEDIUM',
        explanation: ''
      }
    ];
    this.isGroupedModalOpen.set(true);
  }

  addSubQuestion(): void {
    this.groupedQuestions.push({
      questionText: '',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      correctOption: 'A',
      difficulty: 'MEDIUM',
      explanation: ''
    });
  }

  removeSubQuestion(index: number): void {
    if (this.groupedQuestions.length > 1) {
      this.groupedQuestions.splice(index, 1);
    } else {
      this.showError('Một bài đọc/chùm câu phải có ít nhất 1 câu hỏi');
    }
  }

  onGroupedAudioSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.isUploadingGroupedAudio.set(true);
      this.examService.uploadMedia(input.files[0], 'audio').subscribe({
        next: (res) => {
          this.isUploadingGroupedAudio.set(false);
          this.groupedAudioUrl = res.data?.fileUrl || '';
          this.showSuccess('Đã tải âm thanh đoạn văn thành công');
        },
        error: (err) => {
          this.isUploadingGroupedAudio.set(false);
          this.showError(err.error?.message || 'Tải âm thanh thất bại');
        }
      });
    }
  }

  onGroupedImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.isUploadingGroupedImg.set(true);
      this.examService.uploadMedia(input.files[0], 'image').subscribe({
        next: (res) => {
          this.isUploadingGroupedImg.set(false);
          this.groupedImageUrl = res.data?.fileUrl || '';
          this.showSuccess('Đã tải ảnh đoạn văn thành công');
        },
        error: (err) => {
          this.isUploadingGroupedImg.set(false);
          this.showError(err.error?.message || 'Tải ảnh thất bại');
        }
      });
    }
  }

  submitGroupedQuestions(): void {
    if (this.groupedQuestions.length === 0) {
      this.showError('Vui lòng thêm ít nhất 1 câu hỏi trong chùm');
      return;
    }

    const req: CreatePassageWithQuestionsRequest = {
      partNumber: this.groupedPartNumber,
      passageTitle: this.groupedPassageTitle.trim() || undefined,
      passageText: this.groupedPassageText.trim() || undefined,
      audioUrl: this.groupedAudioUrl.trim() || undefined,
      imageUrls: this.groupedImageUrl.trim() ? [this.groupedImageUrl.trim()] : [],
      passageType: this.groupedPassageType,
      questions: this.groupedQuestions.map((q, idx) => ({
        questionNumberInPart: idx + 1,
        questionText: q.questionText?.trim() || `Câu hỏi con #${idx + 1}`,
        optionA: q.optionA?.trim() || 'Đáp án A',
        optionB: q.optionB?.trim() || 'Đáp án B',
        optionC: q.optionC?.trim() || 'Đáp án C',
        optionD: q.optionD?.trim() || 'Đáp án D',
        correctOption: q.correctOption || 'A',
        difficulty: q.difficulty || 'MEDIUM',
        explanation: q.explanation?.trim() || 'Chưa có lời giải chi tiết'
      }))
    };

    this.isSubmittingGrouped.set(true);
    this.examService.addGroupedQuestionsToTest(this.testId, req).subscribe({
      next: (res) => {
        this.isSubmittingGrouped.set(false);
        this.isGroupedModalOpen.set(false);
        this.questions.set(res.data.questions || []);
        if (res.data.test) this.test.set(res.data.test);
        this.showSuccess(`Đã thêm thành công đoạn văn và ${this.groupedQuestions.length} câu hỏi vào đề thi!`);
      },
      error: (err) => {
        this.isSubmittingGrouped.set(false);
        this.showError(err.error?.message || 'Thêm chùm câu hỏi thất bại');
      }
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
