import { ChangeDetectionStrategy, Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ExamService } from '../../../core/services/exam.service';
import {
  CreatePassageRequest,
  PassageType,
  Question
} from '../../../core/models/exam.model';
import { QuestionModalComponent } from './question-modal/question-modal.component';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { forkJoin } from 'rxjs';

type QuestionBankDifficultyFilter = 'ALL' | 'EASY' | 'MEDIUM' | 'HARD';

import {AdminPageHeaderComponent} from '../../../shared/components/admin-page-header/admin-page-header.component';
@Component({
  selector: 'app-admin-questions',
  standalone: true,
  imports: [AdminPageHeaderComponent, CommonModule, FormsModule, RouterLink, QuestionModalComponent, TranslatePipe],
  templateUrl: './admin-questions.component.html',
  styleUrl: './admin-questions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminQuestionsComponent implements OnInit {
  private readonly examService = inject(ExamService);
  readonly translationService = inject(TranslationService);

  readonly questions = signal<Question[]>([]);
  readonly selectedQuestion = signal<Question | null>(null);
  readonly isQuestionPreviewOpen = signal<boolean>(false);
  readonly partTabs = [
    { number: 1, icon: 'image' },
    { number: 2, icon: 'headphones' },
    { number: 3, icon: 'forum' },
    { number: 4, icon: 'mic' },
    { number: 5, icon: 'edit_note' },
    { number: 6, icon: 'article' },
    { number: 7, icon: 'menu_book' }
  ] as const;
  readonly partCounts = signal<Partial<Record<number, number>>>({});
  readonly isLoading = signal<boolean>(true);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Tab Part: 0 = ALL, 1-7 = Part 1-7
  readonly activePartTab = signal<number>(0);

  // Filters
  readonly difficultyFilter = signal<QuestionBankDifficultyFilter>('ALL');
  readonly topicTagFilter = signal<string>('');
  readonly searchKeyword = signal<string>('');

  // Pagination
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(5);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);

  // Stats
  readonly totalQuestionsCount = signal<number>(0);
  readonly totalPassagesCount = signal<number>(0);
  readonly totalTestsCount = signal<number>(0);
  readonly totalBatchesCount = signal<number>(0);

  // Question Modal (QD-M01)
  readonly isQuestionModalOpen = signal<boolean>(false);
  readonly editingQuestion = signal<Question | null>(null);
  readonly defaultModalPart = signal<number>(1);

  // Passage Modal
  readonly isPassageModalOpen = signal<boolean>(false);
  readonly isSubmittingPassage = signal<boolean>(false);
  passagePartNumber = 7;
  passageType: PassageType = 'SINGLE_PASSAGE';
  passageTitle = '';
  passageContent = '';
  passageAudioUrl = '';

  // Delete Confirm
  readonly deletingQuestion = signal<Question | null>(null);

  ngOnInit(): void {
    this.loadQuestions();
    this.loadStats();
    this.loadPartCounts();
  }

  loadQuestions(): void {
    this.isLoading.set(true);
    const part = this.activePartTab() === 0 ? 'ALL' : this.activePartTab();

    this.examService
      .filterQuestions(
        part,
        this.difficultyFilter(),
        this.topicTagFilter(),
        undefined,
        this.searchKeyword(),
        this.currentPage(),
        this.pageSize()
      )
      .subscribe({
        next: res => {
          const nextQuestions = res.data.content || [];
          this.questions.set(nextQuestions);
          const selectedId = this.selectedQuestion()?.id;
          this.selectedQuestion.set(nextQuestions.find(question => question.id === selectedId) || nextQuestions[0] || null);
          this.totalElements.set(res.data.totalElements || 0);
          this.totalPages.set(res.data.totalPages || 0);
          this.isLoading.set(false);
        },
        error: err => {
          this.errorMessage.set(err.error?.message || 'Không thể tải danh sách câu hỏi');
          this.isLoading.set(false);
        }
      });
  }

  loadStats(): void {
    this.examService.getStats().subscribe({
      next: res => {
        if (res.data) {
          this.totalQuestionsCount.set(res.data.totalQuestions || 0);
          this.totalPassagesCount.set(res.data.totalPassages || 0);
          this.totalTestsCount.set(res.data.totalTests || 0);
          this.totalBatchesCount.set(res.data.totalBatches || 0);
        }
      },
      error: () => {}
    });
  }

  loadPartCounts(): void {
    const requests = this.partTabs.map(({ number }) =>
      this.examService.filterQuestions(number, 'ALL', '', '', '', 0, 1)
    );

    forkJoin(requests).subscribe({
      next: results => {
        const counts: Record<number, number> = {};
        results.forEach((result, index) => {
          counts[this.partTabs[index].number] = result.data.totalElements || 0;
        });
        this.partCounts.set(counts);
      },
      error: () => this.partCounts.set({})
    });
  }

  refreshQuestions(): void {
    this.loadQuestions();
    this.loadStats();
    this.loadPartCounts();
  }

  selectPartTab(part: number): void {
    this.activePartTab.set(part);
    this.currentPage.set(0);
    this.loadQuestions();
  }

  onFilterChange(): void {
    this.currentPage.set(0);
    this.loadQuestions();
  }

  goToPage(p: number): void {
    if (p >= 0 && p < this.totalPages()) {
      this.currentPage.set(p);
      this.loadQuestions();
    }
  }

  setPageSize(size: number | string): void {
    const parsedSize = Number(size);
    if (![5, 10, 20].includes(parsedSize)) return;
    this.pageSize.set(parsedSize);
    this.currentPage.set(0);
    this.loadQuestions();
  }

  selectQuestion(question: Question): void {
    this.selectedQuestion.set(question);
    this.isQuestionPreviewOpen.set(true);
  }

  closeQuestionPreview(): void {
    this.isQuestionPreviewOpen.set(false);
  }

  editPreviewQuestion(question: Question): void {
    this.closeQuestionPreview();
    this.openEditQuestion(question);
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isQuestionPreviewOpen()) {
      this.closeQuestionPreview();
    }
  }

  // Open Modal QD-M01
  openCreateQuestion(): void {
    this.editingQuestion.set(null);
    this.defaultModalPart.set(this.activePartTab() === 0 ? 1 : this.activePartTab());
    this.isQuestionModalOpen.set(true);
  }

  openEditQuestion(q: Question): void {
    this.editingQuestion.set(q);
    this.defaultModalPart.set(q.partNumber);
    this.isQuestionModalOpen.set(true);
  }

  onQuestionSaved(savedQ: Question): void {
    this.showSuccess('Đã lưu câu hỏi thành công (' + savedQ.questionCode + ')');
    this.loadQuestions();
    this.loadStats();
  }

  // Passage Modal
  openCreatePassage(): void {
    this.passagePartNumber = this.activePartTab() >= 3 ? this.activePartTab() : 7;
    this.passageType = this.passagePartNumber === 3 || this.passagePartNumber === 4 ? 'CONVERSATION' : 'SINGLE_PASSAGE';
    this.passageTitle = '';
    this.passageContent = '';
    this.passageAudioUrl = '';
    this.isPassageModalOpen.set(true);
  }

  submitCreatePassage(): void {
    if (!this.passageTitle.trim() && !this.passageContent.trim() && !this.passageAudioUrl.trim()) {
      this.showError('Vui lòng nhập tiêu đề hoặc nội dung hoặc tệp âm thanh đoạn văn');
      return;
    }

    const req: CreatePassageRequest = {
      partNumber: this.passagePartNumber,
      passageType: this.passageType,
      title: this.passageTitle.trim() || undefined,
      content: this.passageContent.trim() || undefined,
      audioUrl: this.passageAudioUrl.trim() || undefined
    };

    this.isSubmittingPassage.set(true);
    this.examService.createPassage(req).subscribe({
      next: res => {
        this.isSubmittingPassage.set(false);
        this.isPassageModalOpen.set(false);
        this.showSuccess('Đã tạo bài đọc/nghe chùm (Passage code: ' + res.data.passageCode + ')');
        this.loadStats();
      },
      error: err => {
        this.isSubmittingPassage.set(false);
        this.showError(err.error?.message || 'Tạo passage thất bại');
      }
    });
  }

  // Delete
  confirmDelete(q: Question): void {
    this.deletingQuestion.set(q);
  }

  executeDelete(): void {
    const q = this.deletingQuestion();
    if (!q) return;

    this.examService.deleteQuestion(q.id).subscribe({
      next: () => {
        this.deletingQuestion.set(null);
        this.showSuccess('Đã xóa mềm câu hỏi: ' + q.questionCode);
        this.loadQuestions();
        this.loadStats();
      },
      error: err => {
        this.deletingQuestion.set(null);
        this.showError(err.error?.message || 'Xóa câu hỏi thất bại');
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
