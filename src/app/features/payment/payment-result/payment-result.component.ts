import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PaymentService } from '../../../core/services/payment.service';
import { AuthService } from '../../../core/services/auth.service';
import { PaymentReceiptResponse, PaymentTransactionResponse } from '../../../core/models/payment.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

@Component({
  selector: 'app-payment-result',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe, HeaderComponent, FooterComponent],
  templateUrl: './payment-result.component.html',
  styleUrl: './payment-result.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentResultComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly paymentService = inject(PaymentService);
  private readonly authService = inject(AuthService);
  private readonly translationService = inject(TranslationService);

  readonly transaction = signal<PaymentTransactionResponse | null>(null);
  readonly receipt = signal<PaymentReceiptResponse | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly isPolling = signal<boolean>(false);
  readonly errorMsg = signal<string | null>(null);

  private pollInterval: any;
  private pollCount = 0;
  private readonly maxPolls = 40; // max 2 minutes for delayed gateway IPN delivery

  ngOnInit(): void {
    const params = this.route.snapshot.queryParams;
    const orderCode = params['orderCode'] || params['order_code'];
    const txnCode = params['txn'] || params['transactionCode'];

    if (txnCode) {
      this.checkStatusByTxnCode(txnCode);
    } else if (orderCode) {
      this.checkStatusByOrderCode(orderCode);
    } else {
      this.errorMsg.set(this.translationService.translate('payment.result.noOrderParam'));
      this.isLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  checkStatusByTxnCode(code: string): void {
    this.paymentService.getTransactionStatus(code).subscribe({
      next: (res) => {
        if (res.data) {
          this.transaction.set(res.data);
          if (res.data.status === 'SUCCESS') {
            this.loadReceipt(res.data.transactionCode);
          } else if (res.data.status === 'PENDING' && res.data.methodCode !== 'CASH') {
            this.startPolling(code, true);
          } else {
            this.isLoading.set(false);
          }
        } else {
          this.isLoading.set(false);
        }
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  checkStatusByOrderCode(orderCode: string): void {
    // Extract enrollment code: TOEIC_DK... -> DK...
    const enrollmentCode = orderCode.replace(/^TOEIC_/, '').replace(/^TOEIC/, '').trim();
    this.paymentService.getEnrollmentPaymentStatus(enrollmentCode).subscribe({
      next: (res) => {
        if (res.data) {
          this.transaction.set(res.data);
          if (res.data.status === 'SUCCESS') {
            this.loadReceipt(res.data.transactionCode);
          } else if (res.data.status === 'PENDING' && res.data.methodCode !== 'CASH') {
            this.startPolling(res.data.transactionCode, true);
          } else {
            this.isLoading.set(false);
          }
        } else {
          this.isLoading.set(false);
        }
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  startPolling(txnCode: string, _isTxn: boolean): void {
    this.isPolling.set(true);
    this.pollInterval = setInterval(() => {
      this.pollCount++;
      this.paymentService.getTransactionStatus(txnCode).subscribe({
        next: (res) => {
          if (res.data) {
            this.transaction.set(res.data);
            if (res.data.status === 'SUCCESS') {
              this.stopPolling();
              this.loadReceipt(res.data.transactionCode);
            }
          }
          if (this.pollCount >= this.maxPolls) {
            this.stopPolling();
            this.isLoading.set(false);
          }
        },
        error: () => {
          if (this.pollCount >= this.maxPolls) {
            this.stopPolling();
            this.isLoading.set(false);
          }
        }
      });
    }, 3000);
  }

  stopPolling(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.isPolling.set(false);
  }

  loadReceipt(txnCode: string): void {
    // Refresh role claims and the in-memory user state after enrollment promotion.
    this.authService.refreshToken().subscribe({ error: () => undefined });
    this.paymentService.getReceipt(txnCode).subscribe({
      next: (res) => {
        if (res.data) {
          this.receipt.set(res.data);
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  printReceipt(): void {
    window.print();
  }

  formatCurrency(amount?: number): string {
    return this.translationService.formatCurrency(amount);
  }
}
