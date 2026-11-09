import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CourseService } from '../../../core/services/course.service';
import { AdminDashboardService } from '../../../core/services/admin-dashboard.service';
import {
  CourseCategory,
  CourseDetail,
  CourseStatus,
  CourseSummary,
  CreateClassRequest,
  CreateCourseRequest,
  LearningFormat,
  ClassStatus,
  TeacherSummary,
  UpdateClassRequest,
  UpdateCourseRequest
} from '../../../core/models/course.model';
import { AdminClassCapacity } from '../../../core/models/admin-dashboard.model';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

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
  private readonly dashboardService = inject(AdminDashboardService);
  readonly translationService = inject(TranslationService);

  readonly activeView = signal<'courses' | 'classes'>('courses');
  readonly courses = signal<CourseSummary[]>([]);
  readonly categories = signal<CourseCategory[]>([]);
  readonly classes = signal<AdminClassCapacity[]>([]);
  readonly teachers = signal<TeacherSummary[]>([]);
  readonly isLoading = signal<boolean>(true);

  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Filters
  readonly courseSearch = signal<string>('');
  readonly targetFilter = signal<number | 'ALL'>('ALL');
  readonly classSearch = signal<string>('');
  readonly formatFilter = signal<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  readonly classStatusFilter = signal<'ALL' | 'OPEN' | 'FULL' | 'CANCELLED'>('ALL');

  // Modal create
  readonly isCreateModalOpen = signal<boolean>(false);
  readonly createModalTab = signal<'course' | 'class'>('course');
  readonly isSubmitting = signal<boolean>(false);
  readonly modalError = signal<string | null>(null);

  // Form Course
  newCourseCategoryId: number | null = null;
  newCourseCode = '';
  newCourseName = '';
  newCourseNameEn = '';
  newCourseTargetScore: number = 650;
  newCourseDurationWeeks: number = 10;
  newCourseTotalSessions: number = 30;
  newCourseOriginalFee: number | null = null;
  newCourseDiscountedFee: number | null = null;
  newCourseBannerUrl = '';
  newCourseSyllabus = '';

  // Form Class
  newClassCourseId: number | null = null;
  newClassCode = '';
  newClassName = '';
  newClassFormat: LearningFormat = 'ONLINE';
  newClassScheduleText = '';
  newClassRoomOrLink = '';
  newClassStartDate = '';
  newClassEndDate = '';
  newClassMaxStudents: number = 30;
  newClassTeacherId: number | null = null;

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
  editCourseTargetScore: number = 650;
  editCourseDurationWeeks: number = 10;
  editCourseTotalSessions: number = 30;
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

  // Modal Delete Class
  readonly isDeleteClassModalOpen = signal<boolean>(false);
  readonly deletingClass = signal<AdminClassCapacity | null>(null);
  readonly isDeletingClass = signal<boolean>(false);
  readonly deleteClassError = signal<string | null>(null);

  // Modal Edit Class
  readonly isEditClassModalOpen = signal<boolean>(false);
  readonly editingClassId = signal<number | null>(null);
  readonly isUpdatingClass = signal<boolean>(false);
  readonly editClassModalError = signal<string | null>(null);

  editClassCode = '';
  editClassName = '';
  editClassCourseName = '';
  editClassFormat: LearningFormat = 'ONLINE';
  editClassScheduleText = '';
  editClassRoomOrLink = '';
  editClassStartDate = '';
  editClassEndDate = '';
  editClassMaxStudents = 30;
  editClassCurrentStudents = 0;
  editClassStatus: ClassStatus = 'OPEN';
  editClassTeacherId: number | null = null;

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.clearAlerts();

    let completed = 0;
    const checkDone = () => {
      completed++;
      if (completed >= 4) {
        this.isLoading.set(false);
      }
    };

    // 1. Courses
    this.courseService.getCourses({ size: 100 }).subscribe({
      next: res => {
        this.courses.set(res.data?.content || []);
        if (this.courses().length > 0 && !this.newClassCourseId) {
          this.newClassCourseId = this.courses()[0].id;
        }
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

    // 3. Classes
    this.dashboardService.getClassCapacities().subscribe({
      next: res => {
        this.classes.set(res.data || []);
        checkDone();
      },
      error: () => {
        this.classes.set([]);
        checkDone();
      }
    });

    // 4. Teachers
    this.courseService.getActiveTeachers().subscribe({
      next: res => {
        this.teachers.set(res.data || []);
        checkDone();
      },
      error: () => {
        this.teachers.set([]);
        checkDone();
      }
    });
  }

  setView(view: 'courses' | 'classes'): void {
    this.activeView.set(view);
    this.clearAlerts();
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

  // Filtered Classes
  filteredClasses(): AdminClassCapacity[] {
    let list = this.classes();
    const query = this.classSearch().toLowerCase().trim();
    if (query) {
      list = list.filter(
        cls =>
          cls.className.toLowerCase().includes(query) ||
          cls.classCode.toLowerCase().includes(query) ||
          (cls.roomOrLink && cls.roomOrLink.toLowerCase().includes(query))
      );
    }
    const format = this.formatFilter();
    if (format !== 'ALL') {
      list = list.filter(cls => cls.learningFormat === format);
    }
    const status = this.classStatusFilter();
    if (status !== 'ALL') {
      list = list.filter(cls => cls.status === status);
    }
    return list;
  }

  openCreateModal(tab: 'course' | 'class', presetCourseId?: number): void {
    this.createModalTab.set(tab);
    if (presetCourseId) {
      this.newClassCourseId = presetCourseId;
    }
    this.modalError.set(null);
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal(): void {
    this.isCreateModalOpen.set(false);
    this.modalError.set(null);
  }

  submitCreateCourse(): void {
    if (!this.newCourseCode || !this.newCourseName || !this.newCourseCategoryId || !this.newCourseOriginalFee) {
      this.modalError.set('Vui lòng điền đầy đủ các trường bắt buộc (*)');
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
        this.successMessage.set(`Tạo thành công khóa học: ${payload.courseName}`);
        this.closeCreateModal();
        this.resetCourseForm();
        this.loadData();
      },
      error: err => {
        this.isSubmitting.set(false);
        this.modalError.set(err.error?.message || 'Không thể tạo khóa học. Mã khóa học có thể đã tồn tại.');
      }
    });
  }

  submitCreateClass(): void {
    if (!this.newClassCourseId || !this.newClassCode || !this.newClassName || !this.newClassScheduleText || !this.newClassStartDate || !this.newClassMaxStudents) {
      this.modalError.set('Vui lòng điền đầy đủ các trường bắt buộc (*)');
      return;
    }

    const courseId = Number(this.newClassCourseId);
    const payload: CreateClassRequest = {
      courseId,
      classCode: this.newClassCode.trim().toUpperCase(),
      className: this.newClassName.trim(),
      learningFormat: this.newClassFormat,
      scheduleText: this.newClassScheduleText.trim(),
      roomOrLink: this.newClassRoomOrLink?.trim() || undefined,
      startDate: this.newClassStartDate,
      endDate: this.newClassEndDate ? this.newClassEndDate : undefined as any,
      maxStudents: Number(this.newClassMaxStudents),
      teacherId: this.newClassTeacherId ? Number(this.newClassTeacherId) : undefined
    };

    this.isSubmitting.set(true);
    this.modalError.set(null);

    this.courseService.createClass(courseId, payload).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.successMessage.set(`Mở thành công lớp học: ${payload.className}`);
        this.closeCreateModal();
        this.resetClassForm();
        this.loadData();
      },
      error: err => {
        this.isSubmitting.set(false);
        this.modalError.set(err.error?.message || 'Không thể mở lớp học. Mã lớp học có thể đã tồn tại.');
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
      this.editModalError.set('Vui lòng điền đầy đủ các trường bắt buộc (*)');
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
        this.successMessage.set(`Đã cập nhật thành công khóa học: ${payload.courseName}`);
        this.closeEditCourseModal();
        this.loadData();
      },
      error: err => {
        this.isUpdatingCourse.set(false);
        this.editModalError.set(err.error?.message || 'Không thể cập nhật khóa học. Vui lòng thử lại.');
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
        this.successMessage.set(`Đã xóa thành công khóa học: ${course.courseName} (${course.courseCode})`);
        this.closeDeleteCourseModal();
        this.loadData();
      },
      error: err => {
        this.isDeletingCourse.set(false);
        this.deleteCourseError.set(err.error?.message || 'Không thể xóa khóa học này.');
      }
    });
  }

  // Delete Class Methods
  openDeleteClassModal(cls: AdminClassCapacity): void {
    this.deletingClass.set(cls);
    this.deleteClassError.set(null);
    this.isDeleteClassModalOpen.set(true);
  }

  closeDeleteClassModal(): void {
    this.isDeleteClassModalOpen.set(false);
    this.deletingClass.set(null);
    this.deleteClassError.set(null);
  }

  confirmDeleteClass(): void {
    const cls = this.deletingClass();
    if (!cls) return;

    this.isDeletingClass.set(true);
    this.deleteClassError.set(null);

    this.courseService.deleteClass(cls.id).subscribe({
      next: () => {
        this.isDeletingClass.set(false);
        this.successMessage.set(`Đã xóa thành công lớp học: ${cls.className} (${cls.classCode})`);
        this.closeDeleteClassModal();
        this.loadData();
      },
      error: err => {
        this.isDeletingClass.set(false);
        this.deleteClassError.set(err.error?.message || 'Không thể xóa lớp học này.');
      }
    });
  }

  // Edit Class Methods
  openEditClassModal(cls: AdminClassCapacity): void {
    this.editingClassId.set(cls.id);
    this.editClassCode = cls.classCode;
    this.editClassName = cls.className;
    this.editClassCourseName = cls.courseName;
    this.editClassFormat = cls.learningFormat;
    this.editClassScheduleText = cls.scheduleText;
    this.editClassRoomOrLink = cls.roomOrLink || '';
    this.editClassStartDate = cls.startDate;
    this.editClassEndDate = cls.endDate || '';
    this.editClassMaxStudents = cls.maxStudents;
    this.editClassCurrentStudents = cls.currentStudents;
    this.editClassStatus = cls.status;
    this.editClassTeacherId = cls.teacherId || null;
    this.editClassModalError.set(null);
    this.isEditClassModalOpen.set(true);
  }

  closeEditClassModal(): void {
    this.isEditClassModalOpen.set(false);
    this.editingClassId.set(null);
    this.editClassModalError.set(null);
  }

  submitUpdateClass(): void {
    const classId = this.editingClassId();
    if (!classId) return;

    if (!this.editClassName || !this.editClassScheduleText || !this.editClassStartDate || !this.editClassEndDate || !this.editClassMaxStudents) {
      this.editClassModalError.set('Vui lòng điền đầy đủ các trường bắt buộc (*)');
      return;
    }

    if (this.editClassMaxStudents < this.editClassCurrentStudents) {
      this.editClassModalError.set(
        `Sĩ số tối đa (${this.editClassMaxStudents} HV) không được nhỏ hơn số học viên hiện tại (${this.editClassCurrentStudents} HV)`
      );
      return;
    }

    if (this.editClassEndDate < this.editClassStartDate) {
      this.editClassModalError.set('Ngày bế giảng không được trước ngày khai giảng');
      return;
    }

    const payload: UpdateClassRequest = {
      className: this.editClassName.trim(),
      learningFormat: this.editClassFormat,
      scheduleText: this.editClassScheduleText.trim(),
      roomOrLink: this.editClassRoomOrLink?.trim() || undefined,
      startDate: this.editClassStartDate,
      endDate: this.editClassEndDate,
      maxStudents: Number(this.editClassMaxStudents),
      status: this.editClassStatus,
      teacherId: this.editClassTeacherId ? Number(this.editClassTeacherId) : undefined
    };

    this.isUpdatingClass.set(true);
    this.editClassModalError.set(null);

    this.courseService.updateClass(classId, payload).subscribe({
      next: () => {
        this.isUpdatingClass.set(false);
        this.successMessage.set(`Cập nhật thành công lớp học: ${this.editClassCode} - ${payload.className}`);
        this.closeEditClassModal();
        this.loadData();
      },
      error: err => {
        this.isUpdatingClass.set(false);
        this.editClassModalError.set(err.error?.message || 'Không thể cập nhật lớp học. Vui lòng thử lại.');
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

  onUpdateClassStatus(classId: number, status: 'OPEN' | 'FULL' | 'CANCELLED'): void {
    const label = status === 'OPEN' ? 'Mở nhận đăng ký' : status === 'FULL' ? 'Đã đủ sĩ số' : 'Hủy lớp học';
    if (!confirm(`Bạn có chắc chắn muốn đổi trạng thái lớp này sang: "${label}"?`)) {
      return;
    }

    this.courseService.updateClassStatus(classId, status).subscribe({
      next: () => {
        this.successMessage.set(`Đã cập nhật trạng thái lớp học sang: ${label}`);
        this.loadData();
      },
      error: err => {
        this.errorMessage.set(err.error?.message || 'Không thể cập nhật trạng thái lớp học.');
      }
    });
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

  private resetClassForm(): void {
    this.newClassCode = '';
    this.newClassName = '';
    this.newClassScheduleText = '';
    this.newClassRoomOrLink = '';
    this.newClassStartDate = '';
    this.newClassEndDate = '';
    this.newClassTeacherId = null;
  }

  formatCurrency(value?: number): string {
    if (value == null) return '0 đ';
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(value);
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
}

