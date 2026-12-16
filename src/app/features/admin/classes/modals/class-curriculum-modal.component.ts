import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {CurriculumService} from '../../../../core/services/curriculum.service';
import {ClassCurriculumFile} from '../../../../core/models/curriculum.model';
import {TranslatePipe} from '../../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-class-curriculum-modal',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './class-curriculum-modal.component.html',
  styleUrl: './class-curriculum-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ClassCurriculumModalComponent implements OnInit {
  @Input({required: true}) classId = 0;
  @Input() className = '';
  @Input() courseTitle = '';
  @Input() totalSessions = 24;
  @Input() targetScore = 650;
  @Input() learningFormat: 'ONLINE' | 'OFFLINE' = 'ONLINE';
  @Output() closed = new EventEmitter<void>();

  private readonly curriculumService = inject(CurriculumService);

  readonly curriculumFile = signal<ClassCurriculumFile | null>(null);
  readonly pendingFile = signal<File | null>(null);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly isDeleting = signal(false);
  readonly isDragging = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    this.loadCurriculumFile();
  }

  loadCurriculumFile(): void {
    this.isLoading.set(true);
    this.curriculumService.getClassCurriculumFile(this.classId).subscribe({
      next: response => {
        this.curriculumFile.set(response.data || null);
        this.isLoading.set(false);
      },
      error: () => {
        this.error.set('teacher.curriculum.fileLoadError');
        this.isLoading.set(false);
      }
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.selectFile(file);
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.selectFile(file);
  }

  private selectFile(file: File): void {
    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(extension)) {
      this.error.set('teacher.curriculum.fileTypeError');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      this.error.set('teacher.curriculum.fileSizeError');
      return;
    }
    this.error.set('');
    this.pendingFile.set(file);
  }

  saveCurriculum(): void {
    const file = this.pendingFile();
    if (!file) {
      this.closed.emit();
      return;
    }
    if (this.isSaving()) return;
    this.isSaving.set(true);
    this.error.set('');
    this.curriculumService.uploadClassCurriculumFile(this.classId, file).subscribe({
      next: response => {
        this.curriculumFile.set(response.data);
        this.pendingFile.set(null);
        this.isSaving.set(false);
      },
      error: () => {
        this.error.set('teacher.curriculum.fileUploadError');
        this.isSaving.set(false);
      }
    });
  }

  deleteCurriculum(): void {
    if (this.isDeleting()) return;
    this.isDeleting.set(true);
    this.curriculumService.deleteClassCurriculumFile(this.classId).subscribe({
      next: () => {
        this.curriculumFile.set(null);
        this.pendingFile.set(null);
        this.isDeleting.set(false);
      },
      error: () => {
        this.error.set('teacher.curriculum.fileDeleteError');
        this.isDeleting.set(false);
      }
    });
  }

  cancelPendingFile(): void {
    this.pendingFile.set(null);
    this.error.set('');
  }

  fileIcon(name: string): string {
    const extension = name.split('.').pop()?.toLowerCase();
    if (extension === 'pdf') return 'picture_as_pdf';
    if (['doc', 'docx'].includes(extension || '')) return 'description';
    if (['xls', 'xlsx'].includes(extension || '')) return 'table_view';
    return 'slideshow';
  }

  formatFileSize(size: number): string {
    return size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
  }
}
