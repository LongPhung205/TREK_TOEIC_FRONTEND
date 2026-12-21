import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminDashboardService } from '../../../core/services/admin-dashboard.service';
import { CourseService } from '../../../core/services/course.service';
import { EnrollmentService } from '../../../core/services/enrollment.service';
import { PaymentService } from '../../../core/services/payment.service';
import { PaymentStats } from '../../../core/models/payment.model';
import {
  AdminClassCapacity,
  AdminDashboardStats,
  AdminRecentEnrollment
} from '../../../core/models/admin-dashboard.model';
import {
  CourseCategory,
  CourseSummary,
  CreateClassRequest,
  CreateCourseRequest,
  LearningFormat,
  TeacherSummary
} from '../../../core/models/course.model';
import {
  AdminVoucher,
  CreateVoucherRequest,
  DiscountType
} from '../../../core/models/enrollment.model';
import { UserStateService } from '../../../core/services/user-state.service';
import { AuthService } from '../../../core/services/auth.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

import { AdminPageHeaderComponent } from '../../../shared/components/admin-page-header/admin-page-header.component';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [AdminPageHeaderComponent, CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminDashboardComponent implements OnInit {
  readonly currentMonth = new Date();
  private readonly dashboardService = inject(AdminDashboardService);
  private readonly courseService = inject(CourseService);
  private readonly enrollmentService = inject(EnrollmentService);
  private readonly paymentService = inject(PaymentService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly userState = inject(UserStateService);
  readonly translationService = inject(TranslationService);

  // 100% genuine dynamic data signals initialized cleanly without any mock data
  readonly stats = signal<AdminDashboardStats | null>(null);
  readonly recentEnrollments = signal<AdminRecentEnrollment[]>([]);
  readonly classCapacities = signal<AdminClassCapacity[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly loadError = signal<string | null>(null);
  readonly selectedTargetScore = signal<number | null>(null);
  readonly selectedTarget = computed(() =>
    this.stats()?.targetScoreStats?.find(item => item.targetScore === this.selectedTargetScore()) ?? null
  );
  readonly targetSegments = computed(() => {
    const items = this.stats()?.targetScoreStats ?? [];
    const total = items.reduce((sum, item) => sum + item.studentCount, 0);
    let offset = 0;
    return items.map((item, index) => {
      const length = total > 0 ? item.studentCount / total * 100 : 0;
      const segment = { ...item, index, offset, length };
      offset += length;
      return segment;
    }).filter(item => item.length > 0);
  });
  readonly paymentStats = signal<PaymentStats | null>(null);
  readonly revenueRange = signal<'7d' | '30d' | '1y'>('7d');
  readonly revenueLoading = signal(true);
  readonly revenueError = signal(false);
  readonly revenuePoints = computed(() => {
    const data = this.paymentStats();
    const range = this.revenueRange();
    if (range === '1y') return (data?.monthlyRevenue ?? []).map(item => ({ key: item.month, revenue: item.revenue }));
    const days = data?.dailyRevenue ?? [];
    return (range === '7d' ? days.slice(-7) : days).map(item => ({ key: item.day, revenue: item.revenue }));
  });
  readonly revenueMax = computed(() => Math.max(0, ...this.revenuePoints().map(item => item.revenue)));
  readonly selectedPeriodRevenue = computed(() => this.revenuePoints().reduce((sum, item) => sum + item.revenue, 0));

  revenueBarHeight(amount: number): number {
    const max = this.revenueMax();
    return max > 0 && amount > 0 ? Math.max(4, amount / max * 100) : 0;
  }

  revenueLabel(key: string): string {
    const parts = key.split('-');
    return this.revenueRange() === '1y' ? `${parts[1]}/${parts[0].slice(2)}` : `${parts[2]}/${parts[1]}`;
  }

  // Modal states for enrollment details & actions
  readonly selectedEnrollment = signal<AdminRecentEnrollment | null>(null);
  readonly isActionModalOpen = signal<boolean>(false);
  readonly isProcessingAction = signal<boolean>(false);
  readonly actionError = signal<string | null>(null);
  readonly cancelReasonInput = signal<string>('');

  // Modal states for Course & Class creation
  readonly isCreateCourseClassModalOpen = signal<boolean>(false);
  readonly createModalTab = signal<'class' | 'course'>('class');
  readonly availableCategories = signal<CourseCategory[]>([]);
  readonly availableCourses = signal<CourseSummary[]>([]);
  readonly isSubmittingCourseClass = signal<boolean>(false);
  readonly courseClassError = signal<string | null>(null);
  readonly courseClassSuccess = signal<string | null>(null);
  readonly newClassCreatedInfo = signal<{ classCode: string; firstDate: string } | null>(null);

  // Form fields for New Course
  newCourseCode = '';
  newCourseName = '';
  newCourseCategoryId: number | null = null;
  newCourseTargetScore = 650;
  newCourseDurationWeeks = 8;
  newCourseTotalSessions = 24;
  newCourseOriginalFee: number | null = null;
  newCourseDiscountedFee: number | null = null;
  newCourseBannerUrl = '';
  newCourseSyllabus = '';

  // Form fields for New Class
  newClassCourseId: number | null = null;
  newClassCode = '';
  newClassName = '';
  newClassFormat: LearningFormat = 'ONLINE';
  newClassScheduleText = '';
  newClassRoomOrLink = '';
  newClassStartDate = '';
  newClassEndDate = '';
  newClassMaxStudents = 25;
  newClassTeacherId: number | null = null;
  readonly availableTeachers = signal<TeacherSummary[]>([]);

  // Modal states for Voucher Management
  readonly isVoucherModalOpen = signal<boolean>(false);
  readonly adminVouchers = signal<AdminVoucher[]>([]);
  readonly isLoadingVouchers = signal<boolean>(false);
  readonly isCreatingVoucher = signal<boolean>(false);
  readonly isSubmittingVoucher = signal<boolean>(false);
  readonly voucherError = signal<string | null>(null);
  readonly voucherSuccess = signal<string | null>(null);

  // Form fields for New Voucher
  newVoucherCode = '';
  newVoucherName = '';
  newVoucherType: DiscountType = 'PERCENT';
  newVoucherValue: number | null = null;
  newVoucherMaxDiscount: number | null = null;
  newVoucherMinOrder: number | null = null;
  newVoucherStartDate = '';
  newVoucherEndDate = '';
  newVoucherUsageLimit = 100;

  // Modal states for Logout Confirmation
  readonly isLogoutConfirmOpen = signal<boolean>(false);

  ngOnInit(): void {
    this.loadDashboardData();
  }

  loadDashboardData(): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.revenueLoading.set(true);
    this.revenueError.set(false);

    this.paymentService.getPaymentStats().subscribe({
      next: res => {
        this.paymentStats.set(res.data ?? null);
        this.revenueLoading.set(false);
      },
      error: () => {
        this.revenueError.set(true);
        this.revenueLoading.set(false);
      }
    });

    let completedRequests = 0;
    const checkAllLoaded = () => {
      completedRequests++;
      if (completedRequests >= 3) {
        this.isLoading.set(false);
      }
    };

    this.dashboardService.getStats().subscribe({
      next: res => {
        if (res.data) {
          this.stats.set(res.data);
        }
        checkAllLoaded();
      },
      error: err => {
        console.error('Lỗi khi kết nối tải thống kê tổng quan:', err);
        this.loadError.set('Không thể kết nối đến máy chủ lấy dữ liệu thống kê');
        checkAllLoaded();
      }
    });

    this.dashboardService.getRecentEnrollments().subscribe({
      next: res => {
        this.recentEnrollments.set(res.data || []);
        checkAllLoaded();
      },
      error: err => {
        console.error('Lỗi khi tải đơn đăng ký gần đây:', err);
        this.recentEnrollments.set([]);
        checkAllLoaded();
      }
    });

    this.dashboardService.getClassCapacities().subscribe({
      next: res => {
        this.classCapacities.set(res.data || []);
        checkAllLoaded();
      },
      error: err => {
        console.error('Lỗi khi tải sức chứa sĩ số lớp học:', err);
        this.classCapacities.set([]);
        checkAllLoaded();
      }
    });

    // Load available courses for management & dropdowns
    this.courseService.getCourses({ size: 100 }).subscribe({
      next: res => {
        if (res.data?.content) {
          this.availableCourses.set(res.data.content);
          if (this.availableCourses().length > 0 && !this.newClassCourseId) {
            this.newClassCourseId = this.availableCourses()[0].id;
          }
        }
      },
      error: err => {
        console.error('Lỗi khi tải danh sách khóa học:', err);
      }
    });
  }

  // --- LOGOUT CONFIRMATION ---
  openLogoutConfirm(): void {
    this.isLogoutConfirmOpen.set(true);
  }

  closeLogoutConfirm(): void {
    this.isLogoutConfirmOpen.set(false);
  }

  confirmLogout(): void {
    this.closeLogoutConfirm();
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/auth/login']),
      error: () => this.router.navigate(['/auth/login'])
    });
  }

  // --- FORMAT HELPERS ---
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

  formatDateTime(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return date.toLocaleString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getHoldRemainingTime(expiresAtStr?: string): string {
    if (!expiresAtStr) return '';
    const diff = new Date(expiresAtStr).getTime() - new Date().getTime();
    if (diff <= 0) return this.translationService.translate('admin.statusExpired');
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const prefix = this.translationService.currentLang() === 'en' ? 'Left ' : 'Còn ';
    return `${prefix}${hours}h ${mins}m`;
  }

  // --- ENROLLMENT ACTION MODAL ---
  openEnrollmentModal(item: AdminRecentEnrollment): void {
    this.selectedEnrollment.set(item);
    this.isActionModalOpen.set(true);
    this.actionError.set(null);
    this.cancelReasonInput.set('');
  }

  closeEnrollmentModal(): void {
    this.isActionModalOpen.set(false);
    this.selectedEnrollment.set(null);
    this.actionError.set(null);
    this.cancelReasonInput.set('');
  }

  onCancelEnrollment(code: string): void {
    if (!code) return;
    const reason = this.cancelReasonInput().trim() || 'Admin chủ động hủy đơn và giải phóng sĩ số';
    this.isProcessingAction.set(true);
    this.actionError.set(null);

    this.dashboardService.cancelEnrollment(code, reason).subscribe({
      next: () => {
        this.isProcessingAction.set(false);
        this.closeEnrollmentModal();
        this.loadDashboardData();
      },
      error: err => {
        this.isProcessingAction.set(false);
        this.actionError.set(err.error?.message || 'Không thể hủy đơn đăng ký.');
      }
    });
  }

  // --- COURSE & CLASS CREATION MODAL ---
  openCreateCourseClassModal(tab: 'class' | 'course' = 'class'): void {
    this.createModalTab.set(tab);
    this.courseClassError.set(null);
    this.courseClassSuccess.set(null);
    this.isCreateCourseClassModalOpen.set(true);

    // Load categories if not loaded
    if (this.availableCategories().length === 0) {
      this.courseService.getCategories().subscribe({
        next: res => {
          if (res.data) {
            this.availableCategories.set(res.data);
            if (this.availableCategories().length > 0 && !this.newCourseCategoryId) {
              this.newCourseCategoryId = this.availableCategories()[0].id;
            }
          }
        }
      });
    }

    // Load courses for class dropdown
    this.courseService.getCourses({ size: 100 }).subscribe({
      next: res => {
        if (res.data?.content) {
          this.availableCourses.set(res.data.content);
          if (this.availableCourses().length > 0 && !this.newClassCourseId) {
            this.newClassCourseId = this.availableCourses()[0].id;
          }
        }
      }
    });

    // Load active teachers for class assignment
    if (this.availableTeachers().length === 0) {
      this.courseService.getActiveTeachers().subscribe({
        next: res => {
          if (res.data) {
            this.availableTeachers.set(res.data);
          }
        }
      });
    }
  }

  closeCreateCourseClassModal(): void {
    this.isCreateCourseClassModalOpen.set(false);
    this.courseClassError.set(null);
    this.courseClassSuccess.set(null);
    this.newClassCreatedInfo.set(null);
  }

  setCreateTab(tab: 'class' | 'course'): void {
    this.createModalTab.set(tab);
    this.courseClassError.set(null);
    this.courseClassSuccess.set(null);
  }

  submitCreateCourse(): void {
    if (!this.newCourseCode || !this.newCourseName || !this.newCourseCategoryId || !this.newCourseOriginalFee) {
      this.courseClassError.set('Vui lòng điền đầy đủ các thông tin bắt buộc (*)');
      return;
    }

    const payload: CreateCourseRequest = {
      courseCode: this.newCourseCode.trim().toUpperCase(),
      courseName: this.newCourseName.trim(),
      categoryId: this.newCourseCategoryId,
      targetScore: this.newCourseTargetScore,
      durationWeeks: this.newCourseDurationWeeks,
      totalSessions: this.newCourseTotalSessions,
      originalFee: this.newCourseOriginalFee,
      discountedFee: this.newCourseDiscountedFee || undefined,
      bannerUrl: this.newCourseBannerUrl ? this.newCourseBannerUrl.trim() : undefined,
      syllabus: this.newCourseSyllabus ? this.newCourseSyllabus.trim() : undefined
    };

    this.isSubmittingCourseClass.set(true);
    this.courseClassError.set(null);

    this.courseService.createCourse(payload).subscribe({
      next: res => {
        this.isSubmittingCourseClass.set(false);
        this.courseClassSuccess.set(`Tạo khóa học "${res.data?.courseName}" thành công!`);
        // Reset course form
        this.newCourseCode = '';
        this.newCourseName = '';
        this.newCourseOriginalFee = null;
        this.newCourseDiscountedFee = null;
        this.loadDashboardData();
        // Refresh courses list
        this.courseService.getCourses({ size: 100 }).subscribe({
          next: cRes => {
            if (cRes.data?.content) this.availableCourses.set(cRes.data.content);
          }
        });
      },
      error: err => {
        this.isSubmittingCourseClass.set(false);
        this.courseClassError.set(err.error?.message || 'Có lỗi xảy ra khi tạo khóa học.');
      }
    });
  }

  submitCreateClass(): void {
    if (!this.newClassCourseId || !this.newClassCode || !this.newClassName || !this.newClassScheduleText || !this.newClassStartDate) {
      this.courseClassError.set('Vui lòng điền đầy đủ các thông tin bắt buộc (*)');
      return;
    }

    const payload: CreateClassRequest = {
      courseId: this.newClassCourseId,
      classCode: this.newClassCode.trim().toUpperCase(),
      className: this.newClassName.trim(),
      learningFormat: this.newClassFormat,
      scheduleText: this.newClassScheduleText.trim(),
      roomOrLink: this.newClassRoomOrLink ? this.newClassRoomOrLink.trim() : undefined,
      startDate: this.newClassStartDate,
      endDate: this.newClassEndDate ? this.newClassEndDate : undefined as any,
      maxStudents: this.newClassMaxStudents,
      teacherId: this.newClassTeacherId ? Number(this.newClassTeacherId) : undefined
    };

    this.isSubmittingCourseClass.set(true);
    this.courseClassError.set(null);

    this.courseService.createClass(this.newClassCourseId, payload).subscribe({
      next: res => {
        this.isSubmittingCourseClass.set(false);
        const firstDate = res.data?.firstSessionDate || res.data?.startDate || this.newClassStartDate;
        this.newClassCreatedInfo.set({
          classCode: res.data?.classCode || this.newClassCode,
          firstDate
        });
        const formattedDate = this.formatDate(firstDate);
        this.courseClassSuccess.set(`Mở lớp "${res.data?.className}" thành công! Buổi 1 bắt đầu ngày ${formattedDate}.`);
        // Reset class form
        this.newClassCode = '';
        this.newClassName = '';
        this.newClassScheduleText = '';
        this.newClassRoomOrLink = '';
        this.newClassTeacherId = null;
        this.loadDashboardData();
      },
      error: err => {
        this.isSubmittingCourseClass.set(false);
        this.courseClassError.set(err.error?.message || 'Có lỗi xảy ra khi mở lớp học.');
      }
    });
  }

  // --- VOUCHER MANAGEMENT MODAL ---
  openVoucherModal(): void {
    this.isVoucherModalOpen.set(true);
    this.voucherError.set(null);
    this.voucherSuccess.set(null);
    this.isCreatingVoucher.set(false);
    this.loadAdminVouchers();
  }

  closeVoucherModal(): void {
    this.isVoucherModalOpen.set(false);
    this.voucherError.set(null);
    this.voucherSuccess.set(null);
  }

  loadAdminVouchers(): void {
    this.isLoadingVouchers.set(true);
    this.enrollmentService.getAdminVouchers().subscribe({
      next: res => {
        this.isLoadingVouchers.set(false);
        this.adminVouchers.set(res.data || []);
      },
      error: err => {
        this.isLoadingVouchers.set(false);
        this.voucherError.set(err.error?.message || 'Không thể tải danh sách mã giảm giá.');
      }
    });
  }

  toggleCreateVoucherForm(): void {
    this.isCreatingVoucher.set(!this.isCreatingVoucher());
    this.voucherError.set(null);
    this.voucherSuccess.set(null);
  }

  submitCreateVoucher(): void {
    if (!this.newVoucherCode || !this.newVoucherName || !this.newVoucherValue || !this.newVoucherStartDate || !this.newVoucherEndDate) {
      this.voucherError.set('Vui lòng điền đầy đủ các thông tin bắt buộc (*)');
      return;
    }

    // Format datetime ISO string
    const formatDateTime = (val: string) => val.includes('T') ? (val.length === 16 ? val + ':00' : val) : `${val}T00:00:00`;

    const payload: CreateVoucherRequest = {
      voucherCode: this.newVoucherCode.trim().toUpperCase(),
      voucherName: this.newVoucherName.trim(),
      discountType: this.newVoucherType,
      discountValue: this.newVoucherValue,
      maxDiscountAmount: this.newVoucherMaxDiscount || undefined,
      minOrderValue: this.newVoucherMinOrder || undefined,
      startDate: formatDateTime(this.newVoucherStartDate),
      endDate: formatDateTime(this.newVoucherEndDate),
      usageLimit: this.newVoucherUsageLimit
    };

    this.isSubmittingVoucher.set(true);
    this.voucherError.set(null);

    this.enrollmentService.createVoucher(payload).subscribe({
      next: res => {
        this.isSubmittingVoucher.set(false);
        this.voucherSuccess.set(`Tạo mã "${res.data?.voucherCode}" thành công!`);
        this.isCreatingVoucher.set(false);
        // Reset voucher form
        this.newVoucherCode = '';
        this.newVoucherName = '';
        this.newVoucherValue = null;
        this.newVoucherMaxDiscount = null;
        this.newVoucherMinOrder = null;
        this.newVoucherStartDate = '';
        this.newVoucherEndDate = '';
        this.loadAdminVouchers();
        this.loadDashboardData();
      },
      error: err => {
        this.isSubmittingVoucher.set(false);
        this.voucherError.set(err.error?.message || 'Có lỗi xảy ra khi tạo voucher.');
      }
    });
  }

  onToggleVoucher(voucher: AdminVoucher): void {
    if (!voucher?.id) return;
    this.enrollmentService.toggleVoucherStatus(voucher.id).subscribe({
      next: () => {
        this.loadAdminVouchers();
        this.loadDashboardData();
      },
      error: err => {
        this.voucherError.set(err.error?.message || 'Không thể đổi trạng thái mã giảm giá.');
      }
    });
  }
}
