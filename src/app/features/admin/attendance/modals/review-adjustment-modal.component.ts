import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AttendanceAdjustmentItem } from '../../../teacher/attendance/services/teacher-attendance-api.service';
import { AdminAttendanceApiService } from '../services/admin-attendance-api.service';

@Component({
  selector: 'app-review-adjustment-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './review-adjustment-modal.component.html',
  styleUrls: ['./review-adjustment-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ReviewAdjustmentModalComponent {

  @Input({ required: true }) adjustment!: AttendanceAdjustmentItem;
  @Output() closed = new EventEmitter<void>();
  @Output() resolved = new EventEmitter<void>();

  private readonly apiService = inject(AdminAttendanceApiService);

  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly showRejectInput = signal<boolean>(false);
  readonly rejectReason = signal<string>('');

  onClose(): void {
    this.closed.emit();
  }

  handleApprove(): void {
    this.errorMessage.set(null);
    this.isSubmitting.set(true);

    this.apiService.approveAdjustment(this.adjustment.id).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.resolved.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err?.error?.message || 'Có lỗi xảy ra khi phê duyệt đơn giải trình');
      }
    });
  }

  toggleRejectView(): void {
    this.showRejectInput.update(v => !v);
  }

  handleReject(): void {
    const reason = this.rejectReason().trim();
    if (!reason || reason.length < 5) {
      this.errorMessage.set('Vui lòng nhập lý do từ chối cụ thể (tối thiểu 5 ký tự)');
      return;
    }

    this.errorMessage.set(null);
    this.isSubmitting.set(true);

    this.apiService.rejectAdjustment(this.adjustment.id, { adminResponseNote: reason }).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.resolved.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err?.error?.message || 'Có lỗi xảy ra khi từ chối đơn giải trình');
      }
    });
  }

  getAdjustmentTypeLabel(type: string): string {
    switch (type) {
      case 'FORGOT_CHECK_IN': return 'Quên Check-in khi vào ca';
      case 'FORGOT_CHECK_OUT': return 'Quên Check-out khi tan ca';
      case 'TECHNICAL_ERROR': return 'Lỗi kỹ thuật / Sự cố thiết bị WebAuthn';
      case 'LOCATION_MISMATCH': return 'Lệch vị trí GPS do sai số thiết bị';
      default: return type;
    }
  }
}
