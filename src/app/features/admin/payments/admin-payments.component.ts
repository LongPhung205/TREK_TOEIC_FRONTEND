import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PaymentService } from '../../../core/services/payment.service';
import { PaymentStats, PaymentTransactionResponse } from '../../../core/models/payment.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-admin-payments',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './admin-payments.component.html',
  styleUrl: './admin-payments.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminPaymentsComponent implements OnInit {
  private readonly paymentService = inject(PaymentService);

  readonly transactions = signal<PaymentTransactionResponse[]>([]);
  readonly stats = signal<PaymentStats | null>(null);
  readonly selectedStatus = signal<string>('ALL');
  readonly totalElements = signal<number>(0);
  readonly currentPage = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly pageSize = signal<number>(15);
  readonly isLoading = signal<boolean>(true);
  readonly isConfirming = signal<number | null>(null);

  ngOnInit(): void {
    this.loadStats();
    this.loadTransactions(0);
  }

  loadStats(): void {
    this.paymentService.getPaymentStats().subscribe({
      next: (res) => {
        if (res.data) {
          this.stats.set(res.data);
        }
      }
    });
  }

  loadTransactions(page: number): void {
    this.isLoading.set(true);
    this.currentPage.set(page);

    this.paymentService.getAllTransactionsForAdmin(this.selectedStatus(), page, this.pageSize()).subscribe({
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

  setStatusFilter(status: string): void {
    this.selectedStatus.set(status);
    this.loadTransactions(0);
  }

  manualConfirm(transaction: PaymentTransactionResponse): void {
    if (this.isConfirming() !== null) return;
    const confirmed = confirm(`Bạn có chắc chắn muốn duyệt thủ công giao dịch ${transaction.transactionCode} (Đơn ${transaction.enrollmentCode}) sang trạng thái THÀNH CÔNG?`);
    if (!confirmed) return;

    this.isConfirming.set(transaction.id);
    this.paymentService.manualConfirmTransaction(transaction.id, 'Admin duyệt thủ công từ đối soát SePay').subscribe({
      next: () => {
        this.isConfirming.set(null);
        this.loadStats();
        this.loadTransactions(this.currentPage());
      },
      error: (err) => {
        alert(err.error?.message || 'Có lỗi khi duyệt giao dịch');
        this.isConfirming.set(null);
      }
    });
  }

  formatCurrency(amount?: number): string {
    if (amount === undefined || amount === null) return '0 đ';
    return amount.toLocaleString('vi-VN') + ' đ';
  }
}
