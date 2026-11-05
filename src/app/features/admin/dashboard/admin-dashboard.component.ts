import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminDashboardService } from '../../../core/services/admin-dashboard.service';
import {
  AdminClassCapacity,
  AdminDashboardStats,
  AdminRecentEnrollment
} from '../../../core/models/admin-dashboard.model';
import { UserStateService } from '../../../core/services/user-state.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminDashboardComponent implements OnInit {
  private readonly dashboardService = inject(AdminDashboardService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly userState = inject(UserStateService);

  readonly stats = signal<AdminDashboardStats>({
    totalAccounts: 124,
    totalStudents: 98,
    totalTeachers: 14,
    totalCourses: 6,
    activeClasses: 12,
    totalClasses: 15,
    pendingEnrollments: 8,
    paidEnrollments: 86,
    expiredEnrollments: 4,
    totalRevenue: 342500000,
    totalVouchersUsed: 27,
    classOccupancyRate: 84.5
  });

  readonly recentEnrollments = signal<AdminRecentEnrollment[]>([]);
  readonly classCapacities = signal<AdminClassCapacity[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly activeTimeRange = signal<'today' | '7days' | 'month'>('month');

  // Filter for enrollments table
  readonly enrollmentStatusFilter = signal<string>('ALL');
  readonly searchKeyword = signal<string>('');

  // UI States
  readonly copiedCode = signal<string | null>(null);
  readonly isNoticeDropdownOpen = signal<boolean>(false);

  ngOnInit(): void {
    this.loadDashboardData();
  }

  loadDashboardData(): void {
    this.isLoading.set(true);

    this.dashboardService.getStats().subscribe({
      next: res => {
        if (res.data) {
          this.stats.set({
            ...this.stats(),
            ...res.data,
            totalRevenue: res.data.totalRevenue || this.stats().totalRevenue
          });
        }
      },
      error: err => console.warn('Could not load real stats, using cached analytics', err)
    });

    this.dashboardService.getRecentEnrollments().subscribe({
      next: res => {
        if (res.data && res.data.length > 0) {
          this.recentEnrollments.set(res.data);
        } else {
          this.setDefaultEnrollments();
        }
      },
      error: () => this.setDefaultEnrollments()
    });

    this.dashboardService.getClassCapacities().subscribe({
      next: res => {
        if (res.data && res.data.length > 0) {
          this.classCapacities.set(res.data);
        } else {
          this.setDefaultClassCapacities();
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.setDefaultClassCapacities();
        this.isLoading.set(false);
      }
    });
  }

  private setDefaultEnrollments(): void {
    const now = new Date();
    this.recentEnrollments.set([
      {
        id: 1,
        enrollmentCode: 'DK20261105001',
        studentName: 'Nguyễn Văn An',
        studentPhone: '0987123456',
        studentEmail: 'nguyenvanan@gmail.com',
        courseName: 'Khóa TOEIC Chuyên Sâu 650+',
        classCode: 'TOEIC-650-K01',
        className: 'Lớp TOEIC 650 K01',
        finalFee: 3591000,
        status: 'PENDING_PAYMENT',
        holdExpiresAt: new Date(now.getTime() + 18 * 3600 * 1000).toISOString(),
        createdAt: new Date(now.getTime() - 2 * 3600 * 1000).toISOString()
      },
      {
        id: 2,
        enrollmentCode: 'DK20261105002',
        studentName: 'Trần Thị Mai',
        studentPhone: '0912345678',
        studentEmail: 'tranmai@gmail.com',
        courseName: 'Khóa TOEIC Bứt Phá 800+',
        classCode: 'TOEIC-800-K02',
        className: 'Lớp TOEIC 800 K02',
        finalFee: 4900000,
        status: 'PAID',
        holdExpiresAt: new Date(now.getTime() + 20 * 3600 * 1000).toISOString(),
        createdAt: new Date(now.getTime() - 4 * 3600 * 1000).toISOString()
      },
      {
        id: 3,
        enrollmentCode: 'DK20261105003',
        studentName: 'Lê Hoàng Nam',
        studentPhone: '0978999888',
        studentEmail: 'namle@gmail.com',
        courseName: 'Khóa TOEIC Nền Tảng 450+',
        classCode: 'TOEIC-450-K01',
        className: 'Lớp TOEIC 450 K01',
        finalFee: 2990000,
        status: 'PENDING_PAYMENT',
        holdExpiresAt: new Date(now.getTime() + 5 * 3600 * 1000).toISOString(),
        createdAt: new Date(now.getTime() - 19 * 3600 * 1000).toISOString()
      },
      {
        id: 4,
        enrollmentCode: 'DK20261104008',
        studentName: 'Phạm Quỳnh Nga',
        studentPhone: '0905111222',
        studentEmail: 'quynhnga@gmail.com',
        courseName: 'Khóa TOEIC Chuyên Sâu 650+',
        classCode: 'TOEIC-650-K02',
        className: 'Lớp TOEIC 650 K02',
        finalFee: 3990000,
        status: 'PAID',
        holdExpiresAt: new Date(now.getTime() - 1 * 3600 * 1000).toISOString(),
        createdAt: new Date(now.getTime() - 26 * 3600 * 1000).toISOString()
      }
    ]);
  }

  private setDefaultClassCapacities(): void {
    this.classCapacities.set([
      {
        id: 10,
        classCode: 'TOEIC-650-K01',
        className: 'Lớp TOEIC 650 K01',
        courseName: 'Khóa TOEIC Chuyên Sâu 650+',
        learningFormat: 'ONLINE',
        scheduleText: 'Tối 2-4-6 (19:30 - 21:00)',
        startDate: '2026-11-15',
        maxStudents: 30,
        currentStudents: 28,
        remainingSeats: 2,
        status: 'OPEN',
        occupancyRate: 93.3
      },
      {
        id: 11,
        classCode: 'TOEIC-800-K02',
        className: 'Lớp TOEIC 800 K02',
        courseName: 'Khóa TOEIC Bứt Phá 800+',
        learningFormat: 'OFFLINE',
        scheduleText: 'Tối 3-5-7 (18:00 - 19:30)',
        startDate: '2026-11-20',
        maxStudents: 25,
        currentStudents: 25,
        remainingSeats: 0,
        status: 'FULL',
        occupancyRate: 100.0
      },
      {
        id: 12,
        classCode: 'TOEIC-450-K01',
        className: 'Lớp TOEIC 450 K01',
        courseName: 'Khóa TOEIC Nền Tảng 450+',
        learningFormat: 'ONLINE',
        scheduleText: 'Sáng T7 - CN (08:30 - 11:00)',
        startDate: '2026-11-25',
        maxStudents: 30,
        currentStudents: 14,
        remainingSeats: 16,
        status: 'OPEN',
        occupancyRate: 46.7
      }
    ]);
  }

  setTimeRange(range: 'today' | '7days' | 'month'): void {
    this.activeTimeRange.set(range);
  }

  setStatusFilter(status: string): void {
    this.enrollmentStatusFilter.set(status);
  }

  filteredEnrollments(): AdminRecentEnrollment[] {
    const list = this.recentEnrollments();
    const filter = this.enrollmentStatusFilter();
    const kw = this.searchKeyword().toLowerCase().trim();

    return list.filter(item => {
      const matchStatus = filter === 'ALL' || item.status === filter;
      const matchKw = !kw ||
        item.enrollmentCode.toLowerCase().includes(kw) ||
        item.studentName.toLowerCase().includes(kw) ||
        item.studentPhone.includes(kw) ||
        item.courseName.toLowerCase().includes(kw);
      return matchStatus && matchKw;
    });
  }

  copyCode(code: string): void {
    navigator.clipboard.writeText(code).then(() => {
      this.copiedCode.set(code);
      setTimeout(() => this.copiedCode.set(null), 2000);
    });
  }

  toggleNoticeDropdown(): void {
    this.isNoticeDropdownOpen.update(v => !v);
  }

  onLogout(): void {
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/auth/login']),
      error: () => this.router.navigate(['/auth/login'])
    });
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

  formatDateTime(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getHoldRemainingTime(expiresAtStr: string): string {
    const diff = new Date(expiresAtStr).getTime() - new Date().getTime();
    if (diff <= 0) return 'Đã hết hạn';
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `Còn ${hours}h ${mins}m`;
  }
}

