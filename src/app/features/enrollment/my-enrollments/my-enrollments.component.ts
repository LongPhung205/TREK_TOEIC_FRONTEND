import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { EnrollmentService } from '../../../core/services/enrollment.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { EnrollmentResponse } from '../../../core/models/enrollment.model';

@Component({
  selector: 'app-my-enrollments',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './my-enrollments.component.html',
  styleUrls: ['./my-enrollments.component.scss']
})
export class MyEnrollmentsComponent implements OnInit {
  private readonly enrollmentService = inject(EnrollmentService);
  readonly userState = inject(UserStateService);
  private readonly router = inject(Router);

  readonly enrollments = signal<EnrollmentResponse[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly errorMsg = signal<string | null>(null);

  // Active filter tab: 'PENDING' | 'PAID' | 'ALL'
  readonly activeTab = signal<'PENDING' | 'PAID' | 'ALL'>('PENDING');

  // Cancel dialog state
  readonly selectedCancelEnrollment = signal<EnrollmentResponse | null>(null);
  readonly isCancelling = signal<boolean>(false);

  // Payment dialog state
  readonly selectedPayEnrollment = signal<EnrollmentResponse | null>(null);
  readonly isPaying = signal<boolean>(false);

  ngOnInit(): void {
    this.loadMyEnrollments();
  }

  loadMyEnrollments(): void {
    this.isLoading.set(true);
    this.enrollmentService.getMyEnrollments(0, 50).subscribe({
      next: res => {
        this.isLoading.set(false);
        if (res.data?.content) {
          this.enrollments.set(res.data.content);
        }
      },
      error: err => {
        this.isLoading.set(false);
        this.errorMsg.set('Không thể tải danh sách khóa học của bạn.');
        console.error(err);
      }
    });
  }

  setTab(tab: 'PENDING' | 'PAID' | 'ALL'): void {
    this.activeTab.set(tab);
  }

  filteredEnrollments(): EnrollmentResponse[] {
    const tab = this.activeTab();
    const list = this.enrollments();
    if (tab === 'PENDING') {
      return list.filter(e => e.status === 'PENDING_PAYMENT');
    }
    if (tab === 'PAID') {
      return list.filter(e => e.status === 'PAID');
    }
    return list;
  }

  pendingCount(): number {
    return this.enrollments().filter(e => e.status === 'PENDING_PAYMENT').length;
  }

  paidCount(): number {
    return this.enrollments().filter(e => e.status === 'PAID').length;
  }

  // Cancel Dialog
  openCancelDialog(item: EnrollmentResponse): void {
    this.selectedCancelEnrollment.set(item);
  }

  closeCancelDialog(): void {
    this.selectedCancelEnrollment.set(null);
  }

  confirmCancel(): void {
    const item = this.selectedCancelEnrollment();
    if (!item) return;

    this.isCancelling.set(true);
    this.enrollmentService.cancelEnrollment(item.enrollmentCode, 'Học viên chủ động hủy tại trang Khóa học của tôi').subscribe({
      next: res => {
        this.isCancelling.set(false);
        this.selectedCancelEnrollment.set(null);
        this.loadMyEnrollments();
      },
      error: err => {
        this.isCancelling.set(false);
        alert(err.error?.message || 'Không thể hủy đơn giữ chỗ.');
      }
    });
  }

  // Online Payment Dialog
  openPayDialog(item: EnrollmentResponse): void {
    this.selectedPayEnrollment.set(item);
  }

  closePayDialog(): void {
    this.selectedPayEnrollment.set(null);
  }

  confirmPayment(): void {
    const item = this.selectedPayEnrollment();
    if (!item) return;

    this.isPaying.set(true);
    this.enrollmentService.confirmPayment(item.enrollmentCode).subscribe({
      next: res => {
        this.isPaying.set(false);
        this.selectedPayEnrollment.set(null);
        this.loadMyEnrollments();
      },
      error: err => {
        this.isPaying.set(false);
        alert(err.error?.message || 'Không thể xác nhận thanh toán trực tuyến.');
      }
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

  getStatusBadgeClass(status?: string): string {
    switch (status) {
      case 'PENDING_PAYMENT': return 'status-pending';
      case 'PAID': return 'status-paid';
      case 'CANCELLED': return 'status-cancelled';
      case 'EXPIRED': return 'status-expired';
      default: return '';
    }
  }

  getStatusText(status?: string): string {
    switch (status) {
      case 'PENDING_PAYMENT': return 'Đang giữ chỗ 24h';
      case 'PAID': return 'Đã nộp học phí';
      case 'CANCELLED': return 'Đã hủy bỏ';
      case 'EXPIRED': return 'Hết hạn giữ chỗ';
      default: return status || '';
    }
  }
}

