import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AttendanceRecordDetail, TeacherAttendanceApiService } from '../services/teacher-attendance-api.service';

@Component({
  selector: 'app-adjustment-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './adjustment-modal.component.html',
  styleUrls: ['./adjustment-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdjustmentModalComponent implements OnInit {

  @Input({ required: true }) record!: AttendanceRecordDetail;
  @Output() closed = new EventEmitter<void>();
  @Output() submitted = new EventEmitter<void>();

  private readonly fb = inject(FormBuilder);
  private readonly apiService = inject(TeacherAttendanceApiService);

  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  adjustmentForm!: FormGroup;

  readonly adjustmentTypes = [
    { value: 'FORGOT_CHECK_IN', label: 'Quên Check-in khi vào ca' },
    { value: 'FORGOT_CHECK_OUT', label: 'Quên Check-out khi tan ca' },
    { value: 'TECHNICAL_ERROR', label: 'Lỗi thiết bị / Mất mạng / Lỗi WebAuthn' },
    { value: 'LOCATION_MISMATCH', label: 'Lệch vị trí GPS do sự cố định vị' }
  ];

  ngOnInit(): void {
    // Format existing check-in/out for datetime-local input (YYYY-MM-DDTHH:mm)
    const checkInVal = this.record.checkInTime ? this.formatForInput(this.record.checkInTime) : '';
    const checkOutVal = this.record.checkOutTime ? this.formatForInput(this.record.checkOutTime) : '';

    this.adjustmentForm = this.fb.group({
      adjustmentType: ['FORGOT_CHECK_IN', Validators.required],
      requestedCheckIn: [checkInVal],
      requestedCheckOut: [checkOutVal],
      reason: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(500)]],
      proofImageUrl: ['']
    });
  }

  private formatForInput(dateStr: string): string {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => n < 10 ? '0' + n : n;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  onSubmit(): void {
    if (this.adjustmentForm.invalid) {
      this.adjustmentForm.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.isSubmitting.set(true);

    const formVal = this.adjustmentForm.value;
    const payload = {
      attendanceId: this.record.id,
      shiftId: this.record.shiftId,
      adjustmentType: formVal.adjustmentType,
      requestedCheckIn: formVal.requestedCheckIn ? formVal.requestedCheckIn + ':00' : undefined,
      requestedCheckOut: formVal.requestedCheckOut ? formVal.requestedCheckOut + ':00' : undefined,
      reason: formVal.reason.trim(),
      proofImageUrl: formVal.proofImageUrl ? formVal.proofImageUrl.trim() : undefined
    };

    this.apiService.submitAdjustment(payload).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.submitted.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err?.error?.message || 'Có lỗi xảy ra khi gửi đơn giải trình');
      }
    });
  }

  onClose(): void {
    this.closed.emit();
  }
}
