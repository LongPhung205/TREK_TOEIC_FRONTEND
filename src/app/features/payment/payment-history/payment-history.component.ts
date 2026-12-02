import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PaymentService } from '../../../core/services/payment.service';
import { PaymentReceiptResponse, PaymentTransactionResponse } from '../../../core/models/payment.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';

@Component({
  selector: 'app-payment-history',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './payment-history.component.html',
  styleUrl: './payment-history.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentHistoryComponent implements OnInit {
  private readonly paymentService = inject(PaymentService);
  private readonly translationService = inject(TranslationService);

  readonly transactions = signal<PaymentTransactionResponse[]>([]);
  readonly totalElements = signal<number>(0);
  readonly currentPage = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly pageSize = signal<number>(10);
  readonly isLoading = signal<boolean>(true);

  readonly selectedReceipt = signal<PaymentReceiptResponse | null>(null);
  readonly isReceiptLoading = signal<boolean>(false);

  ngOnInit(): void {
    this.loadHistory(0);
  }

  loadHistory(page: number): void {
    this.isLoading.set(true);
    this.currentPage.set(page);

    this.paymentService.getMyPaymentHistory(page, this.pageSize()).subscribe({
      next: (res) => {
        if (res.data) {
          this.transactions.set(res.data.content);
          this.totalElements.set(res.data.totalElements);
          this.totalPages.set(res.data.totalPages);
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  viewReceipt(txnCode: string): void {
    this.isReceiptLoading.set(true);
    this.paymentService.getReceipt(txnCode).subscribe({
      next: (res) => {
        if (res.data) {
          this.selectedReceipt.set(res.data);
        }
        this.isReceiptLoading.set(false);
      },
      error: () => {
        this.isReceiptLoading.set(false);
      }
    });
  }

  closeReceiptModal(): void {
    this.selectedReceipt.set(null);
  }

  printReceipt(): void {
    window.print();
  }

  formatCurrency(amount?: number): string {
    return this.translationService.formatCurrency(amount);
  }
}
