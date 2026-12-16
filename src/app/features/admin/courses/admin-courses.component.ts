import {ChangeDetectionStrategy, Component, OnInit, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {CourseService} from '../../../core/services/course.service';
import {
  CourseCategory,
  CourseStatus,
  CourseSummary,
  CreateCourseRequest,
  UpdateCourseRequest
} from '../../../core/models/course.model';
import {TranslationService} from '../../../core/services/translation.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-admin-courses',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './admin-courses.component.html',
  styleUrl: './admin-courses.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminCoursesComponent implements OnInit {
  private readonly courseService = inject(CourseService);
  readonly translationService = inject(TranslationService);

  readonly courses = signal<CourseSummary[]>([]);
  readonly categories = signal<CourseCategory[]>([]);
  readonly isLoading = signal<boolean>(true);

  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Filters
  readonly courseSearch = signal<string>('');
  readonly targetFilter = signal<number | 'ALL'>('ALL');

  // Modal Create Course
  readonly isCreateModalOpen = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly modalError = signal<string | null>(null);

  // Form Course
  newCourseCategoryId: number | null = null;
  newCourseCode = '';
  newCourseName = '';
  newCourseNameEn = '';
  newCourseTargetScore = 650;
  newCourseDurationWeeks = 10;
  newCourseTotalSessions = 30;
  newCourseOriginalFee: number | null = null;
  newCourseDiscountedFee: number | null = null;
  newCourseBannerUrl = '';
  newCourseSyllabus = '';

  // Banner Upload to MinIO
  readonly isUploadingBanner = signal<boolean>(false);
  readonly bannerUploadTarget = signal<'create' | 'edit' | null>(null);

  // Modal Edit Course
  readonly isEditModalOpen = signal<boolean>(false);
  readonly editingCourseId = signal<number | null>(null);
  readonly isUpdatingCourse = signal<boolean>(false);
  readonly editModalError = signal<string | null>(null);

  editCourseCode = '';
  editCourseName = '';
  editCourseNameEn = '';
  editCourseCategoryId: number | null = null;
  editCourseTargetScore = 650;
  editCourseDurationWeeks = 10;
  editCourseTotalSessions = 30;
  editCourseOriginalFee: number | null = null;
  editCourseDiscountedFee: number | null = null;
  editCourseBannerUrl = '';
  editCourseSyllabus = '';
  editCourseStatus: CourseStatus = 'ACTIVE';

  // Modal Delete Course
  readonly isDeleteCourseModalOpen = signal<boolean>(false);
  readonly deletingCourse = signal<CourseSummary | null>(null);
  readonly isDeletingCourse = signal<boolean>(false);
  readonly deleteCourseError = signal<string | null>(null);

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.clearAlerts();

    let completed = 0;
    const checkDone = () => {
      completed++;
      if (completed >= 2) {
        this.isLoading.set(false);
      }
    };

    // 1. Courses
    this.courseService.getCourses({size: 100}).subscribe({
      next: res => {
        this.courses.set(res.data?.content || []);
        checkDone();
      },
      error: () => {
        this.courses.set([]);
        checkDone();
      }
    });

    // 2. Categories
    this.courseService.getCategories().subscribe({
      next: res => {
        this.categories.set(res.data || []);
        if (this.categories().length > 0 && !this.newCourseCategoryId) {
          this.newCourseCategoryId = this.categories()[0].id;
        }
        checkDone();
      },
      error: () => {
        this.categories.set([]);
        checkDone();
      }
    });
  }

  clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
    this.modalError.set(null);
  }

  // Filtered Courses
  filteredCourses(): CourseSummary[] {
    let list = this.courses();
    const query = this.courseSearch().toLowerCase().trim();
    if (query) {
      list = list.filter(
        c =>
          c.courseName.toLowerCase().includes(query) ||
          c.courseCode.toLowerCase().includes(query) ||
          (c.categoryName && c.categoryName.toLowerCase().includes(query))
      );
    }
    const target = this.targetFilter();
    if (target !== 'ALL') {
      list = list.filter(c => c.targetScore === target);
    }
    return list;
  }

  openCreateModal(): void {
    this.modalError.set(null);
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal(): void {
    this.isCreateModalOpen.set(false);
    this.modalError.set(null);
  }

  submitCreateCourse(): void {
    if (!this.newCourseCode || !this.newCourseName || !this.newCourseCategoryId || !this.newCourseOriginalFee) {
      this.modalError.set(this.translationService.translate('admin.courseManagement.requiredFields'));
      return;
    }

    const payload: CreateCourseRequest = {
      courseCode: this.newCourseCode.trim().toUpperCase(),
      courseName: this.newCourseName.trim(),
      courseNameEn: this.newCourseNameEn.trim() || undefined,
      categoryId: Number(this.newCourseCategoryId),
      targetScore: Number(this.newCourseTargetScore),
      durationWeeks: Number(this.newCourseDurationWeeks),
      totalSessions: Number(this.newCourseTotalSessions),
      originalFee: Number(this.newCourseOriginalFee),
      discountedFee: this.newCourseDiscountedFee ? Number(this.newCourseDiscountedFee) : undefined,
      bannerUrl: this.newCourseBannerUrl?.trim() || undefined,
      syllabus: this.newCourseSyllabus?.trim() || undefined
    };

    this.isSubmitting.set(true);
    this.modalError.set(null);

    this.courseService.createCourse(payload).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.successMessage.set(this.translationService.translate('admin.courseManagement.createSuccess', {name: payload.courseName}));
        this.closeCreateModal();
        this.resetCourseForm();
        this.loadData();
      },
      error: err => {
        this.isSubmitting.set(false);
        this.modalError.set(err.error?.message || this.translationService.translate('admin.courseManagement.createError'));
      }
    });
  }

  // Edit Course Methods
  openEditCourseModal(course: CourseSummary): void {
    this.editingCourseId.set(course.id);
    this.editCourseCode = course.courseCode;
    this.editCourseName = course.courseName;
    this.editCourseNameEn = course.courseNameEn || '';
    this.editCourseCategoryId = course.categoryId;
    this.editCourseTargetScore = course.targetScore;
    this.editCourseDurationWeeks = course.durationWeeks;
    this.editCourseTotalSessions = course.totalSessions;
    this.editCourseOriginalFee = course.originalFee;
    this.editCourseDiscountedFee = course.discountedFee || null;
    this.editCourseBannerUrl = course.bannerUrl || '';
    this.editCourseStatus = course.status || 'ACTIVE';
    this.editCourseSyllabus = '';
    this.editModalError.set(null);
    this.isEditModalOpen.set(true);

    this.courseService.getCourseDetail(course.id).subscribe({
      next: res => {
        if (res.data?.syllabus) {
          this.editCourseSyllabus = res.data.syllabus;
        }
      }
    });
  }

  closeEditCourseModal(): void {
    this.isEditModalOpen.set(false);
    this.editingCourseId.set(null);
    this.editModalError.set(null);
  }

  submitUpdateCourse(): void {
    const courseId = this.editingCourseId();
    if (!courseId) return;

    if (!this.editCourseName || !this.editCourseCategoryId || !this.editCourseOriginalFee) {
      this.editModalError.set(this.translationService.translate('admin.courseManagement.requiredFields'));
      return;
    }

    const payload: UpdateCourseRequest = {
      courseName: this.editCourseName.trim(),
      courseNameEn: this.editCourseNameEn.trim() || undefined,
      categoryId: Number(this.editCourseCategoryId),
      targetScore: Number(this.editCourseTargetScore),
      durationWeeks: Number(this.editCourseDurationWeeks),
      totalSessions: Number(this.editCourseTotalSessions),
      originalFee: Number(this.editCourseOriginalFee),
      discountedFee: this.editCourseDiscountedFee ? Number(this.editCourseDiscountedFee) : undefined,
      bannerUrl: this.editCourseBannerUrl?.trim() || undefined,
      syllabus: this.editCourseSyllabus?.trim() || undefined,
      status: this.editCourseStatus
    };

    this.isUpdatingCourse.set(true);
    this.editModalError.set(null);

    this.courseService.updateCourse(courseId, payload).subscribe({
      next: () => {
        this.isUpdatingCourse.set(false);
        this.successMessage.set(this.translationService.translate('admin.courseManagement.updateSuccess', {name: payload.courseName}));
        this.closeEditCourseModal();
        this.loadData();
      },
      error: err => {
        this.isUpdatingCourse.set(false);
        this.editModalError.set(err.error?.message || this.translationService.translate('admin.courseManagement.updateError'));
      }
    });
  }

  // Delete Course Methods
  openDeleteCourseModal(course: CourseSummary): void {
    this.deletingCourse.set(course);
    this.deleteCourseError.set(null);
    this.isDeleteCourseModalOpen.set(true);
  }

  closeDeleteCourseModal(): void {
    this.isDeleteCourseModalOpen.set(false);
    this.deletingCourse.set(null);
    this.deleteCourseError.set(null);
  }

  confirmDeleteCourse(): void {
    const course = this.deletingCourse();
    if (!course) return;

    this.isDeletingCourse.set(true);
    this.deleteCourseError.set(null);

    this.courseService.deleteCourse(course.id).subscribe({
      next: () => {
        this.isDeletingCourse.set(false);
        this.successMessage.set(this.translationService.translate('admin.courseManagement.deleteSuccess', {
          name: course.courseName,
          code: course.courseCode
        }));
        this.closeDeleteCourseModal();
        this.loadData();
      },
      error: err => {
        this.isDeletingCourse.set(false);
        this.deleteCourseError.set(err.error?.message || this.translationService.translate('admin.courseManagement.deleteError'));
      }
    });
  }

  // MinIO Banner Upload Methods
  onBannerFileSelected(event: Event, target: 'create' | 'edit'): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];

    if (file.size > 10 * 1024 * 1024) {
      const err = 'Kích thước tệp vượt quá 10MB. Vui lòng chọn tệp nhỏ hơn.';
      if (target === 'create') {
        this.modalError.set(err);
      } else {
        this.editModalError.set(err);
      }
      input.value = '';
      return;
    }

    this.isUploadingBanner.set(true);
    this.bannerUploadTarget.set(target);

    this.courseService.uploadBanner(file).subscribe({
      next: res => {
        this.isUploadingBanner.set(false);
        this.bannerUploadTarget.set(null);
        const uploadedUrl = res.data;
        if (target === 'create') {
          this.newCourseBannerUrl = uploadedUrl || '';
          this.modalError.set(null);
        } else {
          this.editCourseBannerUrl = uploadedUrl || '';
          this.editModalError.set(null);
        }
        input.value = '';
      },
      error: err => {
        this.isUploadingBanner.set(false);
        this.bannerUploadTarget.set(null);
        const msg = err.error?.message || 'Tải ảnh lên MinIO thất bại. Vui lòng kiểm tra lại dịch vụ MinIO.';
        if (target === 'create') {
          this.modalError.set(msg);
        } else {
          this.editModalError.set(msg);
        }
        input.value = '';
      }
    });
  }

  removeBanner(target: 'create' | 'edit'): void {
    if (target === 'create') {
      this.newCourseBannerUrl = '';
    } else {
      this.editCourseBannerUrl = '';
    }
  }

  private resetCourseForm(): void {
    this.newCourseCode = '';
    this.newCourseName = '';
    this.newCourseNameEn = '';
    this.newCourseOriginalFee = null;
    this.newCourseDiscountedFee = null;
    this.newCourseBannerUrl = '';
    this.newCourseSyllabus = '';
  }

  formatCurrency(value?: number): string {
    if (value == null) return '0 đ';
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return new Intl.NumberFormat(locale, {style: 'currency', currency: 'VND'}).format(value);
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return date.toLocaleDateString(locale, {day: '2-digit', month: '2-digit', year: 'numeric'});
  }
}
