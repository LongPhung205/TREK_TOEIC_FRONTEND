import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AttendanceAdjustmentItem,
  AttendanceRecordDetail,
  TeacherAttendanceApiService
} from '../services/teacher-attendance-api.service';
import { AdjustmentModalComponent } from '../modals/adjustment-modal.component';

@Component({
  selector: 'app-teacher-history',
  standalone: true,
  imports: [CommonModule, FormsModule, AdjustmentModalComponent],
  templateUrl: './teacher-history.component.html',
  styleUrls: ['./teacher-history.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherHistoryComponent implements OnInit {

  private readonly apiService = inject(TeacherAttendanceApiService);

  readonly isLoading = signal<boolean>(true);
  readonly selectedYear = signal<number>(new Date().getFullYear());
  readonly selectedMonth = signal<number>(new Date().getMonth() + 1);
  readonly activeTab = signal<'records' | 'adjustments'>('records');

  readonly records = signal<AttendanceRecordDetail[]>([]);
  readonly adjustments = signal<AttendanceAdjustmentItem[]>([]);
  readonly selectedRecordForAdjustment = signal<AttendanceRecordDetail | null>(null);

  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Month list & Year list
  readonly months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  readonly years = computed(() => {
    const cur = new Date().getFullYear();
    return [cur - 1, cur, cur + 1];
  });

  // Computed summary stats
  readonly totalShifts = computed(() => this.records().length);
  readonly totalHours = computed(() => {
    return this.records().reduce((acc, r) => acc + (r.actualTeachingHours || 0), 0);
  });
  readonly validShifts = computed(() => {
    return this.records().filter(r => r.attendanceStatus === 'VALID').length;
  });
  readonly lateOrEarlyShifts = computed(() => {
    return this.records().filter(r => r.attendanceStatus === 'LATE' || r.attendanceStatus === 'EARLY_DEPARTURE').length;
  });
  readonly pendingAdjustments = computed(() => {
    return this.adjustments().filter(a => a.approvalStatus === 'PENDING').length;
  });

  ngOnInit(): void {
    this.loadHistory();
    this.loadAdjustments();
  }

  loadHistory(): void {
    this.isLoading.set(true);
    this.apiService.getHistory(this.selectedYear(), this.selectedMonth()).subscribe({
      next: (res) => {
        this.records.set(res.data || []);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'Không thể tải lịch sử chấm công');
        this.isLoading.set(false);
      }
    });
  }

  loadAdjustments(): void {
    this.apiService.getMyAdjustments().subscribe({
      next: (res) => {
        this.adjustments.set(res.data || []);
      },
      error: () => {}
    });
  }

  onFilterChange(): void {
    this.loadHistory();
  }

  openAdjustmentModal(record: AttendanceRecordDetail): void {
    this.selectedRecordForAdjustment.set(record);
  }

  closeAdjustmentModal(): void {
    this.selectedRecordForAdjustment.set(null);
  }

  onAdjustmentSubmitted(): void {
    this.selectedRecordForAdjustment.set(null);
    this.successMessage.set('Đã gửi đơn giải trình thành công. Vui lòng chờ Ban Quản trị phê duyệt.');
    this.loadHistory();
    this.loadAdjustments();
    setTimeout(() => this.successMessage.set(null), 5000);
  }

  getAdjustmentTypeLabel(type: string): string {
    switch (type) {
      case 'FORGOT_CHECK_IN': return 'Quên Check-in';
      case 'FORGOT_CHECK_OUT': return 'Quên Check-out';
      case 'TECHNICAL_ERROR': return 'Lỗi kỹ thuật/WebAuthn';
      case 'LOCATION_MISMATCH': return 'Lệch vị trí GPS';
      default: return type;
    }
  }

  getAttendanceStatusLabel(status: string): string {
    switch (status) {
      case 'VALID': return 'Đúng giờ';
      case 'LATE': return 'Đi muộn';
      case 'EARLY_DEPARTURE': return 'Về sớm';
      case 'MISSED_CHECKOUT': return 'Chưa Check-out';
      case 'INVALID': return 'Không hợp lệ';
      case 'PENDING': return 'Đang xử lý';
      default: return status;
    }
  }
}
