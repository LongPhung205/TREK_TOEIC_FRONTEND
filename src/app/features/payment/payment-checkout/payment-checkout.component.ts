import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EnrollmentService } from '../../../core/services/enrollment.service';
import { PaymentService } from '../../../core/services/payment.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';

type PaymentMethod = 'SEPAY' | 'MOMO_SANDBOX' | 'PAYOS' | 'CASH';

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

  readonly isLoading = signal(true);
  readonly isProcessing = signal(false);
  readonly errorMsg = signal<string | null>(null);
  private enrollmentCode = '';
  private selectedMethod: PaymentMethod = 'SEPAY';

  ngOnInit(): void {
    this.enrollmentCode = this.route.snapshot.paramMap.get('enrollmentCode') || '';
    const method = this.route.snapshot.queryParamMap.get('method');
    if (method === 'SEPAY' || method === 'SEPAY_SANDBOX') {
      this.selectedMethod = 'SEPAY';
    } else if (method === 'PAYOS' || method === 'MOMO_SANDBOX' || method === 'CASH') {
      this.selectedMethod = method;
    }
    if (!this.enrollmentCode) {
      this.isLoading.set(false);
      this.errorMsg.set(this.translationService.translate('payment.checkout.errNotFound'));
      return;
    }

    this.enrollmentService.getEnrollmentByCode(this.enrollmentCode).subscribe({
      next: response => {
        this.isLoading.set(false);
        if (!response.data) {
          this.errorMsg.set(this.translationService.translate('payment.checkout.errNotFound'));
          return;
        }
        if (response.data.status === 'PAID') {
          this.router.navigate(['/payment/result'], { queryParams: { orderCode: `TOEIC_${this.enrollmentCode}` } });
          return;
        }
        this.proceedPayment();
      },
      error: error => {
        this.isLoading.set(false);
        this.errorMsg.set(error.error?.message || this.translationService.translate('payment.checkout.errLoadFailed'));
      }
    });
  }

  proceedPayment(): void {
    if (this.isProcessing() || !this.enrollmentCode) return;
    this.isProcessing.set(true);
    this.errorMsg.set(null);
    const payment$ = this.selectedMethod === 'PAYOS'
      ? this.paymentService.initPayosCheckout(this.enrollmentCode)
      : this.selectedMethod === 'MOMO_SANDBOX'
        ? this.paymentService.initMomoCheckout(this.enrollmentCode)
        : this.selectedMethod === 'CASH'
          ? this.paymentService.initCashCheckout(this.enrollmentCode)
          : this.paymentService.initSepayCheckout(this.enrollmentCode);

    payment$.subscribe({
      next: response => {
        if (this.selectedMethod === 'CASH' && response.data) {
          this.router.navigate(['/enrollments/success', this.enrollmentCode]);
          return;
        }
        if (response.data?.checkoutUrl) {
          window.location.assign(response.data.checkoutUrl);
          return;
        }
        this.isProcessing.set(false);
        this.errorMsg.set(this.translationService.translate('payment.checkout.errNoLink'));
      },
      error: error => {
        this.isProcessing.set(false);
        this.errorMsg.set(error.error?.message || this.translationService.translate('payment.checkout.errInitFailed'));
      }
    });
  }

}
