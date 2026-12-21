import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ExamService } from '../../../../core/services/exam.service';
import {
  RejectTestRequest,
  TestQuestionItem,
  ToeicTest
} from '../../../../core/models/exam.model';
import { TranslationService } from '../../../../core/services/translation.service';
import { TranslatePipe } from '../../../../core/pipes/translate.pipe';

export interface PreviewQuestionGroup {
  groupId: string;
  partNumber: number;
  section: string;
  displayRange: string;
  passageId?: number;
  passageTitle?: string;
  passageText?: string;
  audioUrl?: string;
  imageUrls: string[];
  items: TestQuestionItem[];
}

import {AdminPageHeaderComponent} from '../../../../shared/components/admin-page-header/admin-page-header.component';
@Component({
  selector: 'app-admin-test-preview',
  standalone: true,
  imports: [AdminPageHeaderComponent, CommonModule, FormsModule, RouterLink, TranslatePipe],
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

  testId = 0;

  // View Mode: 'ADMIN' (Full answers & explanation) vs 'STUDENT' (Masked answers)
  readonly previewMode = signal<'ADMIN' | 'STUDENT'>('ADMIN');

  // Part Filter (0 = All, 1..7 = Part 1..7)
  readonly selectedPart = signal<number>(0);

  // Modals
  readonly isMatrixModalOpen = signal<boolean>(false);
  readonly isApprovalModalOpen = signal<boolean>(false);
  readonly isRejectModalOpen = signal<boolean>(false);
  readonly isSubmittingReject = signal<boolean>(false);
  readonly activeZoomImage = signal<string | null>(null);
  rejectionReason = '';

  // Question Matrix active tab: LISTENING (1-100) vs READING (101-200) vs ALL
  readonly matrixTab = signal<'LISTENING' | 'READING' | 'ALL'>('LISTENING');

  // Currently focused question order in matrix
  readonly activeQuestionOrder = signal<number>(1);

  // Question Clustering / Grouping
  readonly questionGroups = computed<PreviewQuestionGroup[]>(() => {
    const list = this.questions();
    if (!list || list.length === 0) return [];

    const groups: PreviewQuestionGroup[] = [];
    let curr: PreviewQuestionGroup | null = null;

    for (const item of list) {
      const passage = item.passage;
      const qImg = item.question?.imageUrl;

      if (passage && passage.id != null) {
        const passageId = passage.id;
        const pImgs = passage.imageUrls || [];
        if (curr && curr.passageId === passageId) {
          curr.items.push(item);
          if (qImg && !curr.imageUrls.includes(qImg)) {
            curr.imageUrls.push(qImg);
          }
        } else {
          const imgs: string[] = [];
          for (const u of pImgs) {
            if (u && !imgs.includes(u)) imgs.push(u);
          }
          if (qImg && !imgs.includes(qImg)) {
            imgs.push(qImg);
          }
          curr = {
            groupId: `passage_${passageId}`,
            partNumber: passage.partNumber || item.question.partNumber,
            section: item.section,
            displayRange: '',
            passageId,
            passageTitle: passage.passageTitle || passage.title,
            passageText: this.cleanPassageText(passage.passageText || passage.content),
            audioUrl: passage.audioUrl || item.question.audioUrl,
            imageUrls: imgs,
            items: [item]
          };
          groups.push(curr);
        }
      } else {
        // Standalone question without passage
        if (qImg && curr && !curr.passageId && curr.imageUrls.includes(qImg)) {
          curr.items.push(item);
        } else {
          curr = {
            groupId: `single_q_${item.id}`,
            partNumber: item.question.partNumber,
            section: item.section,
            displayRange: '',
            passageId: undefined,
            passageTitle: undefined,
            passageText: undefined,
            audioUrl: item.question.audioUrl,
            imageUrls: qImg ? [qImg] : [],
            items: [item]
          };
          groups.push(curr);
        }
      }
    }

    // Assign displayRange
    for (const g of groups) {
      if (g.items.length === 1) {
        g.displayRange = `Câu ${g.items[0].displayOrder}`;
      } else if (g.items.length > 1) {
        g.displayRange = `Câu ${g.items[0].displayOrder} - ${g.items[g.items.length - 1].displayOrder}`;
      }
    }

    return groups;
  });

  // Filtered groups by selected Part
  readonly filteredGroups = computed<PreviewQuestionGroup[]>(() => {
    const all = this.questionGroups();
    const part = this.selectedPart();
    if (part === 0) return all;
    return all.filter(g => g.partNumber === part);
  });

  // Count questions per Part for filter bar
  readonly partCounts = computed<Record<number, number>>(() => {
    const map: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
    const list = this.questions();
    map[0] = list.length;
    for (const q of list) {
      const p = q.question.partNumber;
      if (p >= 1 && p <= 7) {
        map[p] = (map[p] || 0) + 1;
      }
    }
    return map;
  });

  // Matrix filtered questions (Listening 1-100 vs Reading 101-200 vs All)
  readonly matrixQuestions = computed<TestQuestionItem[]>(() => {
    const all = this.questions();
    const tab = this.matrixTab();
    if (tab === 'LISTENING') {
      return all.filter(q => q.displayOrder <= 100);
    } else if (tab === 'READING') {
      return all.filter(q => q.displayOrder > 100);
    }
    return all;
  });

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

  selectPart(part: number): void {
    this.selectedPart.set(part);
  }

  setMatrixTab(tab: 'LISTENING' | 'READING' | 'ALL'): void {
    this.matrixTab.set(tab);
  }

  openMatrixModal(): void {
    this.isMatrixModalOpen.set(true);
  }

  closeMatrixModal(): void {
    this.isMatrixModalOpen.set(false);
  }

  openApprovalModal(): void {
    this.isApprovalModalOpen.set(true);
  }

  closeApprovalModal(): void {
    this.isApprovalModalOpen.set(false);
  }

  scrollToQuestion(displayOrder: number): void {
    this.activeQuestionOrder.set(displayOrder);

    // If filtering by part and the question is not in that part, reset to all
    const targetQ = this.questions().find(q => q.displayOrder === displayOrder);
    if (targetQ && this.selectedPart() !== 0 && targetQ.question.partNumber !== this.selectedPart()) {
      this.selectedPart.set(0);
    }

    setTimeout(() => {
      const el = document.getElementById(`question-card-${displayOrder}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('flash-highlight');
        setTimeout(() => el.classList.remove('flash-highlight'), 2200);
      }
    }, 50);
  }

  scrollToQuestionAndClose(displayOrder: number): void {
    this.closeMatrixModal();
    this.scrollToQuestion(displayOrder);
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

  cleanPassageText(text?: string): string | undefined {
    if (!text) return undefined;
    const stripped = text.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, '').trim();
    if (!stripped) return undefined;
    return text;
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
