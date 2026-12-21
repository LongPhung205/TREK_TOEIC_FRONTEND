import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ExamService } from '../../../../core/services/exam.service';
import {
  CreateGroupedQuestionRequest,
  CreateSingleQuestionRequest,
  DifficultyLevel,
  Question,
  UpdateQuestionRequest
} from '../../../../core/models/exam.model';
import { TranslationService } from '../../../../core/services/translation.service';
import { TranslatePipe } from '../../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-question-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: './question-modal.component.html',
  styleUrl: './question-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuestionModalComponent implements OnChanges {
  private readonly examService = inject(ExamService);
  readonly translationService = inject(TranslationService);

  @Input() isOpen = false;
  @Input() questionToEdit: Question | null = null;
  @Input() passageId: number | null = null;
  @Input() defaultPartNumber = 1;

  @Output() close = new EventEmitter<void>();
  @Output() saved = new EventEmitter<Question>();

  readonly isSubmitting = signal<boolean>(false);
  readonly isUploadingImage = signal<boolean>(false);
  readonly isUploadingAudio = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  // Form State
  partNumber = 1;
  questionText = '';
  imageUrl = '';
  audioUrl = '';
  optionA = '';
  optionB = '';
  optionC = '';
  optionD = '';
  correctOption = 'A';
  difficulty: DifficultyLevel = 'MEDIUM';
  topicTag = '';
  explanation = '';
  transcript = '';

  readonly difficultyOptions: DifficultyLevel[] = [
    'VERY_EASY',
    'EASY',
    'MEDIUM',
    'HARD',
    'VERY_HARD'
  ];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      this.resetForm();
    }
  }

  resetForm(): void {
    this.errorMessage.set(null);
    this.isSubmitting.set(false);
    this.isUploadingImage.set(false);
    this.isUploadingAudio.set(false);

    if (this.questionToEdit) {
      this.partNumber = this.questionToEdit.partNumber;
      this.questionText = this.questionToEdit.questionText || '';
      this.imageUrl = this.questionToEdit.imageUrl || '';
      this.audioUrl = this.questionToEdit.audioUrl || '';
      this.optionA = this.questionToEdit.optionA || '';
      this.optionB = this.questionToEdit.optionB || '';
      this.optionC = this.questionToEdit.optionC || '';
      this.optionD = this.questionToEdit.optionD || '';
      this.correctOption = this.questionToEdit.correctOption || 'A';
      this.difficulty = this.questionToEdit.difficulty || 'MEDIUM';
      this.topicTag = this.questionToEdit.topicTag || '';
      this.explanation = this.questionToEdit.explanation || '';
      this.transcript = this.questionToEdit.transcript || '';
    } else {
      this.partNumber = this.defaultPartNumber || 1;
      this.questionText = '';
      this.imageUrl = '';
      this.audioUrl = '';
      this.optionA = '';
      this.optionB = '';
      this.optionC = '';
      this.optionD = '';
      this.correctOption = 'A';
      this.difficulty = 'MEDIUM';
      this.topicTag = '';
      this.explanation = '';
      this.transcript = '';
    }
  }

  onPartChange(part: number): void {
    this.partNumber = part;
    if (this.partNumber === 2) {
      this.optionD = '';
      if (this.correctOption === 'D') {
        this.correctOption = 'A';
      }
    }
  }

  onImageFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    this.isUploadingImage.set(true);
    this.errorMessage.set(null);

    this.examService.uploadMedia(file, 'image').subscribe({
      next: res => {
        this.imageUrl = res.data.fileUrl;
        this.isUploadingImage.set(false);
      },
      error: err => {
        this.errorMessage.set(err.error?.message || 'Tải ảnh lên thất bại');
        this.isUploadingImage.set(false);
      }
    });
  }

  onAudioFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    this.isUploadingAudio.set(true);
    this.errorMessage.set(null);

    this.examService.uploadMedia(file, 'audio').subscribe({
      next: res => {
        this.audioUrl = res.data.fileUrl;
        this.isUploadingAudio.set(false);
      },
      error: err => {
        this.errorMessage.set(err.error?.message || 'Tải âm thanh lên thất bại');
        this.isUploadingAudio.set(false);
      }
    });
  }

  onSubmit(): void {
    // Validation
    if (!this.questionText.trim()) {
      this.errorMessage.set('Vui lòng nhập nội dung câu hỏi.');
      return;
    }
    if (!this.optionA.trim() || !this.optionB.trim() || !this.optionC.trim()) {
      this.errorMessage.set('Các đáp án A, B, C không được để trống.');
      return;
    }
    if (this.partNumber !== 2 && !this.optionD.trim()) {
      this.errorMessage.set('Đáp án D không được để trống đối với Part ' + this.partNumber);
      return;
    }
    if (this.partNumber === 1 && !this.imageUrl.trim()) {
      this.errorMessage.set('Part 1 bắt buộc phải có hình ảnh.');
      return;
    }
    if ((this.partNumber === 1 || this.partNumber === 2) && !this.audioUrl.trim()) {
      this.errorMessage.set('Part ' + this.partNumber + ' bắt buộc phải có tệp âm thanh.');
      return;
    }
    if (!this.explanation.trim() || this.explanation.trim().length < 20) {
      this.errorMessage.set('Lời giải thích phải có độ dài tối thiểu 20 ký tự.');
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    if (this.questionToEdit) {
      // Update existing
      const updateReq: UpdateQuestionRequest = {
        passageId: this.questionToEdit.passageId,
        partNumber: this.partNumber,
        questionText: this.questionText.trim(),
        imageUrl: this.imageUrl.trim() || undefined,
        audioUrl: this.audioUrl.trim() || undefined,
        optionA: this.optionA.trim(),
        optionB: this.optionB.trim(),
        optionC: this.optionC.trim(),
        optionD: this.partNumber === 2 ? undefined : this.optionD.trim(),
        correctOption: this.correctOption,
        difficulty: this.difficulty,
        topicTag: this.topicTag.trim() || undefined,
        explanation: this.explanation.trim(),
        transcript: this.transcript.trim() || undefined
      };

      this.examService.updateQuestion(this.questionToEdit.id, updateReq).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.saved.emit(res.data);
          this.onClose();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.errorMessage.set(err.error?.message || 'Cập nhật câu hỏi thất bại');
        }
      });
    } else if (this.passageId) {
      // Create grouped
      const groupedReq: CreateGroupedQuestionRequest = {
        questionText: this.questionText.trim(),
        imageUrl: this.imageUrl.trim() || undefined,
        audioUrl: this.audioUrl.trim() || undefined,
        optionA: this.optionA.trim(),
        optionB: this.optionB.trim(),
        optionC: this.optionC.trim(),
        optionD: this.partNumber === 2 ? undefined : this.optionD.trim(),
        correctOption: this.correctOption,
        difficulty: this.difficulty,
        topicTag: this.topicTag.trim() || undefined,
        explanation: this.explanation.trim(),
        transcript: this.transcript.trim() || undefined
      };

      this.examService.createGroupedQuestion(this.passageId, groupedReq).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.saved.emit(res.data);
          this.onClose();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.errorMessage.set(err.error?.message || 'Tạo câu hỏi chùm thất bại');
        }
      });
    } else {
      // Create single
      const singleReq: CreateSingleQuestionRequest = {
        partNumber: this.partNumber,
        questionText: this.questionText.trim(),
        imageUrl: this.imageUrl.trim() || undefined,
        audioUrl: this.audioUrl.trim() || undefined,
        optionA: this.optionA.trim(),
        optionB: this.optionB.trim(),
        optionC: this.optionC.trim(),
        optionD: this.partNumber === 2 ? undefined : this.optionD.trim(),
        correctOption: this.correctOption,
        difficulty: this.difficulty,
        topicTag: this.topicTag.trim() || undefined,
        explanation: this.explanation.trim(),
        transcript: this.transcript.trim() || undefined
      };

      this.examService.createSingleQuestion(singleReq).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.saved.emit(res.data);
          this.onClose();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.errorMessage.set(err.error?.message || 'Tạo câu hỏi đơn thất bại');
        }
      });
    }
  }

  onClose(): void {
    this.close.emit();
  }
}
