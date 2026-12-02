import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EnrollmentService } from '../../../core/services/enrollment.service';
import { PaymentService } from '../../../core/services/payment.service';
import { EnrollmentResponse } from '../../../core/models/enrollment.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';

@Component({
  selector: 'app-payment-checkout',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './payment-checkout.component.html',
  styleUrl: './payment-checkout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentCheckoutComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly enrollmentService = inject(EnrollmentService);
  private readonly paymentService = inject(PaymentService);
  readonly translationService = inject(TranslationService);

  readonly enrollment = signal<EnrollmentResponse | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly isProcessing = signal<boolean>(false);
  readonly errorMsg = signal<string | null>(null);

  readonly selectedMethod = signal<'SEPAY_SANDBOX' | 'CASH'>('SEPAY_SANDBOX');
  readonly cashSuccess = signal<boolean>(false);
  readonly cashTransactionCode = signal<string | null>(null);

  ngOnInit(): void {
    const code = this.route.snapshot.paramMap.get('enrollmentCode');
    if (code) {
      this.loadEnrollment(code);
    } else {
      this.errorMsg.set(this.translationService.translate('payment.checkout.errNotFound'));
      this.isLoading.set(false);
    }
  }

  loadEnrollment(code: string): void {
    this.isLoading.set(true);
    this.errorMsg.set(null);

    this.enrollmentService.getEnrollmentByCode(code).subscribe({
      next: (res) => {
        if (res.data) {
          this.enrollment.set(res.data);
          if (res.data.status === 'PAID') {
            this.router.navigate(['/payment/result'], { queryParams: { orderCode: `TOEIC_${code}` } });
          }
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMsg.set(err.error?.message || this.translationService.translate('payment.checkout.errLoadFailed'));
        this.isLoading.set(false);
      }
    });
  }

  selectMethod(method: 'SEPAY_SANDBOX' | 'CASH'): void {
    this.selectedMethod.set(method);
    this.errorMsg.set(null);
  }

  proceedPayment(): void {
    if (this.selectedMethod() === 'SEPAY_SANDBOX') {
      this.proceedToSepay();
    } else {
      this.proceedCashPayment();
    }
  }

  proceedToSepay(): void {
    const enr = this.enrollment();
    if (!enr || this.isProcessing()) return;

    this.isProcessing.set(true);
    this.errorMsg.set(null);

    this.paymentService.initSepayCheckout(enr.enrollmentCode).subscribe({
      next: (res) => {
        if (res.data && res.data.checkoutUrl) {
          // Redirect to SePay Sandbox Gateway
          window.location.href = res.data.checkoutUrl;
        } else {
          this.errorMsg.set(this.translationService.translate('payment.checkout.errNoLink'));
          this.isProcessing.set(false);
        }
      },
      error: (err) => {
        this.errorMsg.set(err.error?.message || this.translationService.translate('payment.checkout.errInitFailed'));
        this.isProcessing.set(false);
      }
    });
  }

  proceedCashPayment(): void {
    const enr = this.enrollment();
    if (!enr || this.isProcessing()) return;

    this.isProcessing.set(true);
    this.errorMsg.set(null);

    this.paymentService.initCashCheckout(enr.enrollmentCode, 'Học viên chọn nộp tiền mặt tại quầy').subscribe({
      next: (res) => {
        this.isProcessing.set(false);
        if (res.data) {
          this.cashSuccess.set(true);
          this.cashTransactionCode.set(res.data.transactionCode);
        }
      },
      error: (err) => {
        this.errorMsg.set(err.error?.message || 'Có lỗi khi tạo yêu cầu nộp tiền mặt. Vui lòng thử lại.');
        this.isProcessing.set(false);
      }
    });
  }

  formatCurrency(amount?: number): string {
    return this.translationService.formatCurrency(amount);
  }
}
