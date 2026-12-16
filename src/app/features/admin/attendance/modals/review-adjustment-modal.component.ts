import {ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TranslatePipe} from '../../../../core/pipes/translate.pipe';
import {FormsModule} from '@angular/forms';
import {AttendanceAdjustmentItem} from '../../../teacher/attendance/services/teacher-attendance-api.service';
import {AdminAttendanceApiService} from '../services/admin-attendance-api.service';
import {TranslationService} from '../../../../core/services/translation.service';

@Component({
  selector: 'app-review-adjustment-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: './review-adjustment-modal.component.html',
  styleUrls: ['./review-adjustment-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ReviewAdjustmentModalComponent {

  @Input({required: true}) adjustment!: AttendanceAdjustmentItem;
  @Output() closed = new EventEmitter<void>();
  @Output() resolved = new EventEmitter<void>();

  private readonly apiService = inject(AdminAttendanceApiService);
  private readonly translationService = inject(TranslationService);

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
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.attendanceAdjustmentModal.approveError'));
      }
    });
  }

  toggleRejectView(): void {
    this.showRejectInput.update(v => !v);
  }

  handleReject(): void {
    const reason = this.rejectReason().trim();
    if (!reason || reason.length < 5) {
      this.errorMessage.set(this.translationService.translate('admin.attendanceAdjustmentModal.rejectReasonRequired'));
      return;
    }

    this.errorMessage.set(null);
    this.isSubmitting.set(true);

    this.apiService.rejectAdjustment(this.adjustment.id, {adminResponseNote: reason}).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.resolved.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.attendanceAdjustmentModal.rejectError'));
      }
    });
  }

  getApprovalStatusLabel(status: string): string {
    const key = status === 'PENDING' ? 'statusPending' : status === 'APPROVED' ? 'statusApproved' : 'statusRejected';
    return this.translationService.translate('admin.attendanceAdjustmentModal.' + key);
  }

  getAdjustmentTypeLabel(type: string): string {
    switch (type) {
      case 'FORGOT_CHECK_IN':
        return this.translationService.translate('admin.attendanceAdjustmentModal.typeForgotIn');
      case 'FORGOT_CHECK_OUT':
        return this.translationService.translate('admin.attendanceAdjustmentModal.typeForgotOut');
      case 'TECHNICAL_ERROR':
        return this.translationService.translate('admin.attendanceAdjustmentModal.typeTechnical');
      case 'LOCATION_MISMATCH':
        return this.translationService.translate('admin.attendanceAdjustmentModal.typeLocation');
      default:
        return type;
    }
  }
}
