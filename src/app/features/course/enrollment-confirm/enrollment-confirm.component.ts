import { canReserveClass, isRegistrationClosed, registrationCutoff } from '../../../core/utils/registration-window';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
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
import { PaymentService } from '../../../core/services/payment.service';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

@Component({
  selector: 'app-enrollment-confirm',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, TranslatePipe, HeaderComponent, FooterComponent],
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
  private readonly paymentService = inject(PaymentService);
  readonly userState = inject(UserStateService);
  readonly translationService = inject(TranslationService);

  readonly courseClass = signal<CourseClass | null>(null);
  readonly courseFee = computed(() => {
    const course = this.courseClass();
    return course?.discountedFee ?? course?.originalFee ?? 0;
  });
  readonly isLoading = signal<boolean>(true);
  readonly isSubmitting = signal<boolean>(false);
  readonly isApplyingVoucher = signal<boolean>(false);
  readonly appliedVoucher = signal<VoucherApplyResponse | null>(null);
  readonly voucherError = signal<string | null>(null);
  readonly submitError = signal<string | null>(null);
  readonly showPolicyModal = signal<boolean>(false);
  readonly paymentMethod = signal<'CASH' | 'PAYOS' | 'SEPAY'>('PAYOS');
  readonly createdEnrollmentCode = signal<string | null>(null);

  readonly registrationCutoff = registrationCutoff;

  canReserve(): boolean {
    const cls = this.courseClass();
    return !!cls && canReserveClass(cls);
  }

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
      this.submitError.set(this.translationService.translate('enrollment.errClassNotFound'));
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
          if (!canReserveClass(res.data)) {
            this.showUnavailable(res.data);
          }
        }
      },
      error: err => {
        this.isLoading.set(false);
        this.submitError.set(this.translationService.translate('enrollment.errLoadClass'));
        console.error(err);
      }
    });
  }

  onVoucherInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.form.get('voucherCodeInput')?.setValue(input.value);
  }

  onApplyVoucher(): void {
    const code = this.form.get('voucherCodeInput')?.value?.trim();
    const cls = this.courseClass();
    if (!code) {
      this.voucherError.set(this.translationService.translate('enrollment.errVoucherRequired'));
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
        this.voucherError.set(err.error?.message || this.translationService.translate('enrollment.errVoucherInvalid'));
      }
    });
  }

  onRemoveVoucher(): void {
    this.appliedVoucher.set(null);
    this.voucherError.set(null);
    this.form.patchValue({ voucherCodeInput: '' });
  }

  private showUnavailable(cls: CourseClass): void {
    this.submitError.set(this.translationService.translate(
      isRegistrationClosed(cls) ? 'course.registrationClosed' : 'enrollment.errClassFull'
    ));
  }

  onSubmit(): void {
    const selectedClass = this.courseClass();
    if (!selectedClass || this.isSubmitting() || this.isLoading()) return;
    this.submitError.set(null);
    const existingEnrollmentCode = this.createdEnrollmentCode();
    if (existingEnrollmentCode) {
      this.startPayment(existingEnrollmentCode, this.form.get('note')?.value?.trim() || undefined);
      return;
    }
    if (!canReserveClass(selectedClass)) {
      this.showUnavailable(selectedClass);
      return;
    }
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
        const enrollmentCode = res.data?.enrollmentCode;
        if (!enrollmentCode) {
          this.isSubmitting.set(false);
          this.submitError.set(this.translationService.translate('enrollment.errSubmitFailed'));
          return;
        }
        this.createdEnrollmentCode.set(enrollmentCode);
        this.startPayment(enrollmentCode, payload.note);
      },
      error: err => {
        this.isSubmitting.set(false);
        if (Number(err.error?.code) === 1034) {
          this.courseClass.set({ ...cls, status: 'REGISTRATION_CLOSED' });
          this.showUnavailable(this.courseClass()!);
          this.loadClass(cls.id);
          return;
        }
        this.submitError.set(
          err.error?.message || this.translationService.translate('enrollment.errSubmitFailed')
        );
      }
    });
  }

  private startPayment(enrollmentCode: string, note?: string): void {
    const method = this.paymentMethod();
    const payment$ = method === 'CASH'
      ? this.paymentService.initCashCheckout(enrollmentCode, note)
      : method === 'PAYOS'
        ? this.paymentService.initPayosCheckout(enrollmentCode, note)
        : this.paymentService.initSepayCheckout(enrollmentCode, note);

    this.isSubmitting.set(true);
    this.submitError.set(null);
    payment$.subscribe({
      next: payment => {
        if (method === 'CASH' && payment.data) {
          this.router.navigate(['/enrollments/success', enrollmentCode]);
          return;
        }
        const checkoutUrl = payment.data?.checkoutUrl;
        if (checkoutUrl) {
          window.location.assign(checkoutUrl);
          return;
        }
        this.isSubmitting.set(false);
        this.submitError.set(this.translationService.translate('payment.checkout.errNoLink'));
      },
      error: err => {
        this.isSubmitting.set(false);
        this.submitError.set(err.error?.message || this.translationService.translate('payment.checkout.errInitFailed'));
      }
    });
  }

  openPolicyModal(): void {
    this.showPolicyModal.set(true);
  }

  closePolicyModal(agree = false): void {
    this.showPolicyModal.set(false);
    if (agree) {
      this.form.get('termsAgreed')?.setValue(true);
    }
  }

  formatCurrency(value?: number): string {
    return this.translationService.formatCurrency(value);
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
}

