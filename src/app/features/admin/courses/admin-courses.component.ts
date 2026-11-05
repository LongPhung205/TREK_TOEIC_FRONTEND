import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CourseService } from '../../../core/services/course.service';
import { AdminDashboardService } from '../../../core/services/admin-dashboard.service';
import {
  CourseCategory,
  CourseSummary,
  CreateClassRequest,
  CreateCourseRequest,
  LearningFormat
} from '../../../core/models/course.model';
import { AdminClassCapacity } from '../../../core/models/admin-dashboard.model';

@Component({
  selector: 'app-admin-courses',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin-courses.component.html',
  styleUrl: './admin-courses.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminCoursesComponent implements OnInit {
  private readonly courseService = inject(CourseService);
  private readonly dashboardService = inject(AdminDashboardService);

  readonly activeView = signal<'courses' | 'classes'>('courses');
  readonly courses = signal<CourseSummary[]>([]);
  readonly categories = signal<CourseCategory[]>([]);
  readonly classes = signal<AdminClassCapacity[]>([]);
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

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.clearAlerts();

    let completed = 0;
    const checkDone = () => {
      completed++;
      if (completed >= 3) {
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
    if (!this.newClassCourseId || !this.newClassCode || !this.newClassName || !this.newClassScheduleText || !this.newClassStartDate || !this.newClassEndDate || !this.newClassMaxStudents) {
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
      endDate: this.newClassEndDate,
      maxStudents: Number(this.newClassMaxStudents)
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
  }

  formatCurrency(value?: number): string {
    if (value == null) return '0 đ';
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
}

