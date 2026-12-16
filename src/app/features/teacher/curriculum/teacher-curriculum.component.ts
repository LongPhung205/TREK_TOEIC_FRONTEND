import {ChangeDetectionStrategy, Component, OnInit, inject, signal, computed} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators, FormArray} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {CurriculumService} from '../../../core/services/curriculum.service';
import {TeacherService} from '../../../core/services/teacher.service';
import {UserStateService} from '../../../core/services/user-state.service';
import {CurriculumLesson, CreateLessonRequest, UpdateLessonRequest} from '../../../core/models/curriculum.model';
import {TeacherClassSummary} from '../../../core/models/teacher.model';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {TranslationService} from '../../../core/services/translation.service';

@Component({
  selector: 'app-teacher-curriculum',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './teacher-curriculum.component.html',
  styleUrl: './teacher-curriculum.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherCurriculumComponent implements OnInit {
  readonly activeClassTab: string = 'curriculum';
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly curriculumService = inject(CurriculumService);
  private readonly teacherService = inject(TeacherService);
  private readonly userState = inject(UserStateService);
  private readonly translationService = inject(TranslationService);
  private readonly fb = inject(FormBuilder);

  readonly isAdmin = computed(() => this.userState.currentUser()?.role === 'ADMIN');
  readonly classId = signal<number>(0);
  readonly currentClass = signal<TeacherClassSummary | null>(null);
  readonly lessons = signal<CurriculumLesson[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly isSaving = signal<boolean>(false);
  readonly isUploadingFile = signal<boolean>(false);
  readonly selectedFileName = signal<string>('');
  readonly isDownloadingZip = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly toastMessage = signal<string | null>(null);

  // Filters & Search
  readonly searchKeyword = signal<string>('');
  readonly selectedStatusFilter = signal<string>('ALL');

  // Modal State KH-M01
  readonly isModalOpen = signal<boolean>(false);
  readonly editingLessonId = signal<number | null>(null);
  lessonForm!: FormGroup;

  // Active playing audio state
  readonly playingLessonId = signal<number | null>(null);
  readonly playbackSpeed = signal<number>(1.0);

  readonly filteredLessons = computed(() => {
    const list = this.lessons();
    const keyword = this.searchKeyword().toLowerCase().trim();
    const status = this.selectedStatusFilter();

    return list.filter((item) => {
      const matchStatus = status === 'ALL' || item.status === status;
      const matchKeyword =
        !keyword ||
        item.title.toLowerCase().includes(keyword) ||
        (item.sessionObjective && item.sessionObjective.toLowerCase().includes(keyword)) ||
        (item.grammarFocus && item.grammarFocus.toLowerCase().includes(keyword)) ||
        (item.vocabularyTopic && item.vocabularyTopic.toLowerCase().includes(keyword)) ||
        `buoi ${item.lessonNumber}`.includes(keyword);

      return matchStatus && matchKeyword;
    });
  });

  readonly completedCount = computed(() => {
    return this.lessons().filter((l) => l.status === 'COMPLETED').length;
  });

  readonly progressPercent = computed(() => {
    const total = this.lessons().length;
    if (total === 0) return 0;
    return Math.round((this.completedCount() / total) * 100);
  });

  ngOnInit(): void {
    this.initForm();
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = parseInt(idParam, 10);
      this.classId.set(id);
      this.loadClassData(id);
      this.loadCurriculum(id);
    }
  }

  private initForm(): void {
    this.lessonForm = this.fb.group({
      lessonNumber: [1, [Validators.required, Validators.min(1), Validators.max(24)]],
      title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(255)]],
      sessionObjective: [''],
      grammarFocus: [''],
      vocabularyTopic: [''],
      audioUrl: [''],
      slideUrl: [''],
      status: ['DRAFT', Validators.required],
      documentUrls: this.fb.array([])
    });
  }

  get documentUrlsArray(): FormArray {
    return this.lessonForm.get('documentUrls') as FormArray;
  }

  addDocumentUrl(url = ''): void {
    this.documentUrlsArray.push(this.fb.control(url));
  }

  removeDocumentUrl(index: number): void {
    this.documentUrlsArray.removeAt(index);
  }

  loadClassData(classId: number): void {
    this.teacherService.getTeacherClasses().subscribe({
      next: (res) => {
        const found = res.data?.find((c) => c.classId === classId);
        if (found) {
          this.currentClass.set(found);
        }
      },
      error: () => {
      }
    });
  }

  loadCurriculum(classId: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.curriculumService.getCurriculum(classId).subscribe({
      next: (res) => {
        this.lessons.set(res.data || []);
        this.isLoading.set(false);
      },
      error: (err) => {
        const msg = err.error?.message || 'Không thể tải lộ trình khóa học';
        this.errorMessage.set(msg);
        this.isLoading.set(false);
      }
    });
  }

  openCreateModal(): void {
    this.editingLessonId.set(null);
    this.selectedFileName.set('');
    this.lessonForm.reset({
      lessonNumber: this.lessons().length + 1 <= 24 ? this.lessons().length + 1 : 1,
      title: '',
      sessionObjective: '',
      grammarFocus: '',
      vocabularyTopic: '',
      audioUrl: '',
      slideUrl: '',
      status: 'DRAFT'
    });
    this.documentUrlsArray.clear();
    this.isModalOpen.set(true);
  }

  openEditModal(lesson: CurriculumLesson): void {
    this.editingLessonId.set(lesson.id);
    this.selectedFileName.set(lesson.documentUrls?.[0] ? this.fileNameFromUrl(lesson.documentUrls[0]) : '');
    this.documentUrlsArray.clear();
    if (lesson.documentUrls && lesson.documentUrls.length > 0) {
      lesson.documentUrls.forEach((url) => this.addDocumentUrl(url));
    }

    this.lessonForm.patchValue({
      lessonNumber: lesson.lessonNumber,
      title: lesson.title,
      sessionObjective: lesson.sessionObjective || '',
      grammarFocus: lesson.grammarFocus || '',
      vocabularyTopic: lesson.vocabularyTopic || '',
      audioUrl: lesson.audioUrl || '',
      slideUrl: lesson.slideUrl || '',
      status: lesson.status
    });
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.editingLessonId.set(null);
    this.selectedFileName.set('');
  }

  onLessonFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.isUploadingFile.set(true);
    this.curriculumService.uploadMaterial(this.classId(), file).subscribe({
      next: (res) => {
        this.documentUrlsArray.clear();
        if (res.data) this.addDocumentUrl(res.data);
        this.selectedFileName.set(file.name);
        this.isUploadingFile.set(false);
      },
      error: (err) => {
        this.isUploadingFile.set(false);
        this.showToast(err.error?.message || this.translationService.translate('teacher.materialUploadFailed'));
      }
    });
    input.value = '';
  }

  private fileNameFromUrl(url: string): string {
    try {
      return decodeURIComponent(url.split('/').pop()?.split('?')[0] || url);
    } catch {
      return url;
    }
  }

  saveLesson(): void {
    if (!this.editingLessonId() && this.documentUrlsArray.length === 0) {
      this.showToast(this.translationService.translate('teacher.materialFileRequired'));
      return;
    }
    if (this.isUploadingFile()) return;
    if (this.lessonForm.invalid) {
      this.lessonForm.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);
    const formVal = this.lessonForm.value;
    const cleanDocUrls = (formVal.documentUrls || []).filter((u: string) => !!u && u.trim().length > 0);

    const classId = this.classId();
    const editingId = this.editingLessonId();

    if (editingId) {
      const updateReq: UpdateLessonRequest = {
        lessonNumber: formVal.lessonNumber,
        title: formVal.title,
        sessionObjective: formVal.sessionObjective,
        grammarFocus: formVal.grammarFocus,
        vocabularyTopic: formVal.vocabularyTopic,
        audioUrl: formVal.audioUrl,
        slideUrl: formVal.slideUrl,
        documentUrls: cleanDocUrls,
        status: formVal.status
      };

      this.curriculumService.updateLesson(classId, editingId, updateReq).subscribe({
        next: () => {
          this.isSaving.set(false);
          this.closeModal();
          this.showToast('Cập nhật bài học thành công');
          this.loadCurriculum(classId);
        },
        error: (err) => {
          this.isSaving.set(false);
          this.showToast(err.error?.message || 'Lỗi khi cập nhật bài học');
        }
      });
    } else {
      const createReq: CreateLessonRequest = {
        lessonNumber: formVal.lessonNumber,
        title: formVal.title,
        sessionObjective: formVal.sessionObjective,
        grammarFocus: formVal.grammarFocus,
        vocabularyTopic: formVal.vocabularyTopic,
        audioUrl: formVal.audioUrl,
        slideUrl: formVal.slideUrl,
        documentUrls: cleanDocUrls,
        status: formVal.status,
        orderIndex: formVal.lessonNumber
      };

      this.curriculumService.createLesson(classId, createReq).subscribe({
        next: () => {
          this.isSaving.set(false);
          this.closeModal();
          this.showToast('Thêm bài học mới thành công');
          this.loadCurriculum(classId);
        },
        error: (err) => {
          this.isSaving.set(false);
          this.showToast(err.error?.message || 'Lỗi khi tạo bài học');
        }
      });
    }
  }

  deleteLesson(lesson: CurriculumLesson): void {
    if (!confirm(`Bạn có chắc muốn xóa bài học Buổi ${lesson.lessonNumber}: ${lesson.title}?`)) {
      return;
    }

    this.curriculumService.deleteLesson(this.classId(), lesson.id).subscribe({
      next: () => {
        this.showToast(`Đã xóa buổi học số ${lesson.lessonNumber}`);
        this.loadCurriculum(this.classId());
      },
      error: (err) => {
        this.showToast(err.error?.message || 'Không thể xóa bài học');
      }
    });
  }

  downloadZip(): void {
    const classId = this.classId();
    this.isDownloadingZip.set(true);

    this.curriculumService.downloadMaterialsZip(classId).subscribe({
      next: (blob) => {
        this.isDownloadingZip.set(false);
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const code = this.currentClass()?.classCode || `CLASS_${classId}`;
        a.download = `Tailieu_${code}_24buoi.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.showToast('Tải tài liệu zip thành công');
      },
      error: () => {
        this.isDownloadingZip.set(false);
        this.showToast('Không thể tải file zip tài liệu');
      }
    });
  }

  setAudioSpeed(audioEl: HTMLAudioElement, speed: number): void {
    this.playbackSpeed.set(speed);
    audioEl.playbackRate = speed;
  }

  toggleAudio(audioEl: HTMLAudioElement, lessonId: number): void {
    if (audioEl.paused) {
      audioEl.play();
      this.playingLessonId.set(lessonId);
    } else {
      audioEl.pause();
      this.playingLessonId.set(null);
    }
  }

  private showToast(msg: string): void {
    this.toastMessage.set(msg);
    setTimeout(() => {
      this.toastMessage.set(null);
    }, 3500);
  }
}
