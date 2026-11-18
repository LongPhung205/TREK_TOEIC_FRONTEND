import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AdminAttendanceApiService,
  CampusItem
} from '../services/admin-attendance-api.service';
import {
  AttendanceAdjustmentItem,
  AttendanceRecordDetail
} from '../../../teacher/attendance/services/teacher-attendance-api.service';
import { ReviewAdjustmentModalComponent } from '../modals/review-adjustment-modal.component';

@Component({
  selector: 'app-admin-attendance-monitor',
  standalone: true,
  imports: [CommonModule, FormsModule, ReviewAdjustmentModalComponent],
  templateUrl: './admin-attendance-monitor.component.html',
  styleUrls: ['./admin-attendance-monitor.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminAttendanceMonitorComponent implements OnInit {

  private readonly apiService = inject(AdminAttendanceApiService);

  readonly activeTab = signal<'records' | 'adjustments'>('records');
  readonly isLoading = signal<boolean>(false);
  readonly isExporting = signal<boolean>(false);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Campuses
  readonly campuses = signal<CampusItem[]>([]);

  // Filter models
  selectedCampusId: number | null = null;
  selectedStatus: string = '';
  fromDate: string = '';
  toDate: string = '';

  // Records Page
  readonly records = signal<AttendanceRecordDetail[]>([]);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(20);

  // Adjustments Page
  readonly adjustments = signal<AttendanceAdjustmentItem[]>([]);
  readonly adjStatusFilter = signal<string>('PENDING');
  readonly adjTotalElements = signal<number>(0);
  readonly adjCurrentPage = signal<number>(0);

  // Selected adjustment for modal
  readonly selectedAdjustmentForReview = signal<AttendanceAdjustmentItem | null>(null);

  ngOnInit(): void {
    this.loadCampuses();
    this.loadRecords();
    this.loadAdjustments();
  }

  loadCampuses(): void {
    this.apiService.getAllCampuses().subscribe({
      next: (res) => this.campuses.set(res.data || []),
      error: () => {}
    });
  }

  loadRecords(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const fromTimeIso = this.fromDate ? this.fromDate + 'T00:00:00' : null;
    const toTimeIso = this.toDate ? this.toDate + 'T23:59:59' : null;

    this.apiService.getAttendanceRecords({
      campusId: this.selectedCampusId || undefined,
      status: this.selectedStatus || undefined,
      fromTime: fromTimeIso,
      toTime: toTimeIso,
      page: this.currentPage(),
      size: this.pageSize()
    }).subscribe({
      next: (res) => {
        if (res.data) {
          this.records.set(res.data.content || []);
          this.totalElements.set(res.data.totalElements);
          this.totalPages.set(res.data.totalPages);
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'Không thể tải dữ liệu chấm công');
        this.isLoading.set(false);
      }
    });
  }

  loadAdjustments(): void {
    const statusVal = this.adjStatusFilter() === 'ALL' ? null : this.adjStatusFilter();
    this.apiService.getAdjustments(statusVal, this.adjCurrentPage(), 20).subscribe({
      next: (res) => {
        if (res.data) {
          this.adjustments.set(res.data.content || []);
          this.adjTotalElements.set(res.data.totalElements);
        }
      },
      error: () => {}
    });
  }

  onFilterSubmit(): void {
    this.currentPage.set(0);
    this.loadRecords();
  }

  onResetFilter(): void {
    this.selectedCampusId = null;
    this.selectedStatus = '';
    this.fromDate = '';
    this.toDate = '';
    this.currentPage.set(0);
    this.loadRecords();
  }

  changePage(delta: number): void {
    const next = this.currentPage() + delta;
    if (next >= 0 && next < this.totalPages()) {
      this.currentPage.set(next);
      this.loadRecords();
    }
  }

  onAdjFilterChange(status: string): void {
    this.adjStatusFilter.set(status);
    this.adjCurrentPage.set(0);
    this.loadAdjustments();
  }

  openReviewModal(adjustment: AttendanceAdjustmentItem): void {
    this.selectedAdjustmentForReview.set(adjustment);
  }

  closeReviewModal(): void {
    this.selectedAdjustmentForReview.set(null);
  }

  onAdjustmentResolved(): void {
    this.selectedAdjustmentForReview.set(null);
    this.successMessage.set('Đã cập nhật trạng thái đơn giải trình và tự động đồng bộ giờ công');
    this.loadAdjustments();
    this.loadRecords();
    setTimeout(() => this.successMessage.set(null), 5000);
  }

  exportExcel(): void {
    this.isExporting.set(true);
    const fromTimeIso = this.fromDate ? this.fromDate + 'T00:00:00' : null;
    const toTimeIso = this.toDate ? this.toDate + 'T23:59:59' : null;

    this.apiService.exportAttendanceExcel(this.selectedCampusId, fromTimeIso, toTimeIso).subscribe({
      next: (blob) => {
        this.isExporting.set(false);
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `attendance_report_${new Date().toISOString().slice(0, 10)}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.successMessage.set('Xuất báo cáo Excel thành công');
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: () => {
        this.isExporting.set(false);
        this.errorMessage.set('Có lỗi xảy ra khi xuất báo cáo Excel');
      }
    });
  }

  getAttendanceStatusLabel(status: string): string {
    switch (status) {
      case 'VALID': return 'Đúng giờ';
      case 'LATE': return 'Đi muộn';
      case 'EARLY_DEPARTURE': return 'Về sớm';
      case 'MISSED_CHECKOUT': return 'Thiếu Checkout';
      case 'INVALID': return 'Không hợp lệ';
      case 'PENDING': return 'Đang xử lý';
      default: return status;
    }
  }
}
