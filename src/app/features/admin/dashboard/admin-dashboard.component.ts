import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminDashboardService } from '../../../core/services/admin-dashboard.service';
import {
  AdminClassCapacity,
  AdminDashboardStats,
  AdminRecentEnrollment,
  TargetScoreStat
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

  // 100% genuine dynamic data signals initialized cleanly without any mock data
  readonly stats = signal<AdminDashboardStats | null>(null);
  readonly recentEnrollments = signal<AdminRecentEnrollment[]>([]);
  readonly classCapacities = signal<AdminClassCapacity[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly loadError = signal<string | null>(null);
  readonly activeTimeRange = signal<'today' | '7days' | 'month'>('month');

  // Filter for enrollments table
  readonly enrollmentStatusFilter = signal<string>('ALL');
  readonly searchKeyword = signal<string>('');

  // UI States
  readonly copiedCode = signal<string | null>(null);

  // Modal states for enrollment details & actions
  readonly selectedEnrollment = signal<AdminRecentEnrollment | null>(null);
  readonly isActionModalOpen = signal<boolean>(false);
  readonly isProcessingAction = signal<boolean>(false);
  readonly actionError = signal<string | null>(null);
  readonly cancelReasonInput = signal<string>('');

  ngOnInit(): void {
    this.loadDashboardData();
  }

  loadDashboardData(): void {
    this.isLoading.set(true);
    this.loadError.set(null);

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
        (item.enrollmentCode && item.enrollmentCode.toLowerCase().includes(kw)) ||
        (item.studentName && item.studentName.toLowerCase().includes(kw)) ||
        (item.studentPhone && item.studentPhone.includes(kw)) ||
        (item.courseName && item.courseName.toLowerCase().includes(kw));
      return matchStatus && matchKw;
    });
  }

  copyCode(code: string): void {
    if (!code) return;
    navigator.clipboard.writeText(code).then(() => {
      this.copiedCode.set(code);
      setTimeout(() => this.copiedCode.set(null), 2000);
    });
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

  getHoldRemainingTime(expiresAtStr?: string): string {
    if (!expiresAtStr) return '';
    const diff = new Date(expiresAtStr).getTime() - new Date().getTime();
    if (diff <= 0) return 'Đã hết hạn';
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `Còn ${hours}h ${mins}m`;
  }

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

  onConfirmPayment(code: string): void {
    if (!code) return;
    this.isProcessingAction.set(true);
    this.actionError.set(null);

    this.dashboardService.confirmPayment(code).subscribe({
      next: () => {
        this.isProcessingAction.set(false);
        this.closeEnrollmentModal();
        this.loadDashboardData();
      },
      error: err => {
        this.isProcessingAction.set(false);
        this.actionError.set(err.error?.message || 'Không thể xác nhận thanh toán.');
      }
    });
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
}
