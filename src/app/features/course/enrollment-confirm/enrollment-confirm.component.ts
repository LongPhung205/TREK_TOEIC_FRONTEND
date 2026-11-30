import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CourseService } from '../../../core/services/course.service';
import { EnrollmentService } from '../../../core/services/enrollment.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { CourseClass } from '../../../core/models/course.model';
import { VoucherApplyResponse } from '../../../core/models/enrollment.model';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-enrollment-confirm',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './enrollment-confirm.component.html',
  styleUrl: './enrollment-confirm.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EnrollmentConfirmComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly courseService = inject(CourseService);
  private readonly enrollmentService = inject(EnrollmentService);
  readonly userState = inject(UserStateService);
  readonly translationService = inject(TranslationService);

  readonly courseClass = signal<CourseClass | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly isSubmitting = signal<boolean>(false);
  readonly isApplyingVoucher = signal<boolean>(false);
  readonly appliedVoucher = signal<VoucherApplyResponse | null>(null);
  readonly voucherError = signal<string | null>(null);
  readonly submitError = signal<string | null>(null);
  readonly showPolicyModal = signal<boolean>(false);

  form!: FormGroup;

  ngOnInit(): void {
    const classIdParam = this.route.snapshot.paramMap.get('classId');
    if (!this.userState.isAuthenticated()) {
      this.router.navigate(['/auth/login'], {
        queryParams: { redirectUrl: classIdParam ? `/courses/enroll/${classIdParam}` : '/courses' }
      });
      return;
    }
    this.initForm();
    if (classIdParam) {
      const classId = Number(classIdParam);
      this.loadClass(classId);
    } else {
      this.submitError.set('Không tìm thấy thông tin lớp học cần đăng ký');
      this.isLoading.set(false);
    }
  }

  private initForm(): void {
    const user = this.userState.currentUser();
    this.form = this.fb.group({
      studentName: [user?.fullName || '', [Validators.required, Validators.maxLength(100)]],
      studentPhone: [user?.phoneNumber || '', [Validators.required, Validators.pattern(/^0[0-9]{9}$/)]],
      studentEmail: [user?.email || '', [Validators.required, Validators.email]],
      voucherCodeInput: [''],
      note: [''],
      termsAgreed: [false, [Validators.requiredTrue]]
    });
  }

  loadClass(classId: number): void {
    this.isLoading.set(true);
    this.courseService.getClassDetail(classId).subscribe({
      next: res => {
        this.isLoading.set(false);
        if (res.data) {
          this.courseClass.set(res.data);
          if (res.data.status !== 'OPEN' || res.data.remainingSeats <= 0) {
            this.submitError.set('Lớp học này đã đủ sĩ số hoặc không còn nhận đăng ký.');
          }
        }
      },
      error: err => {
        this.isLoading.set(false);
        this.submitError.set('Không thể tải thông tin lớp học. Vui lòng thử lại sau.');
        console.error(err);
      }
    });
  }

  onApplyVoucher(): void {
    const code = this.form.get('voucherCodeInput')?.value?.trim();
    const cls = this.courseClass();
    if (!code) {
      this.voucherError.set('Vui lòng nhập mã giảm giá');
      return;
    }
    if (!cls) return;

    this.isApplyingVoucher.set(true);
    this.voucherError.set(null);

    this.enrollmentService.applyVoucher({ voucherCode: code, classId: cls.id }).subscribe({
      next: res => {
        this.isApplyingVoucher.set(false);
        if (res.data) {
          this.appliedVoucher.set(res.data);
          this.voucherError.set(null);
        }
      },
      error: err => {
        this.isApplyingVoucher.set(false);
        this.appliedVoucher.set(null);
        this.voucherError.set(err.error?.message || 'Mã giảm giá không hợp lệ hoặc không đủ điều kiện áp dụng.');
      }
    });
  }

  onRemoveVoucher(): void {
    this.appliedVoucher.set(null);
    this.voucherError.set(null);
    this.form.patchValue({ voucherCodeInput: '' });
  }

  onSubmit(): void {
    this.submitError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const cls = this.courseClass();
    if (!cls) return;

    this.isSubmitting.set(true);
    const formVal = this.form.value;

    const payload = {
      classId: cls.id,
      studentName: formVal.studentName.trim(),
      studentPhone: formVal.studentPhone.trim(),
      studentEmail: formVal.studentEmail.trim(),
      voucherCode: this.appliedVoucher() ? this.appliedVoucher()!.voucherCode : undefined,
      note: formVal.note?.trim() || undefined,
      termsAgreed: formVal.termsAgreed
    };

    this.enrollmentService.createEnrollment(payload).subscribe({
      next: res => {
        this.isSubmitting.set(false);
        if (res.data) {
          this.router.navigate(['/enrollments/success', res.data.enrollmentCode]);
        }
      },
      error: err => {
        this.isSubmitting.set(false);
        this.submitError.set(
          err.error?.message || 'Đăng ký giữ chỗ không thành công. Vui lòng kiểm tra lại thông tin.'
        );
      }
    });
  }

  openPolicyModal(): void {
    this.showPolicyModal.set(true);
  }

  closePolicyModal(agree: boolean = false): void {
    this.showPolicyModal.set(false);
    if (agree) {
      this.form.get('termsAgreed')?.setValue(true);
    }
  }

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
}

