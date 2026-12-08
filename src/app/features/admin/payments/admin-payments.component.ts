import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PaymentService } from '../../../core/services/payment.service';
import { PaymentStats, PaymentTransactionResponse } from '../../../core/models/payment.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

export type AdminPaymentTab = 'ALL' | 'AUTO_RECONCILED' | 'PENDING_CASH' | 'MANUAL_CONFIRMED' | 'REVIEW';

@Component({
  selector: 'app-admin-payments',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: './admin-payments.component.html',
  styleUrl: './admin-payments.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminPaymentsComponent implements OnInit {
  private readonly paymentService = inject(PaymentService);

  readonly transactions = signal<PaymentTransactionResponse[]>([]);
  readonly stats = signal<PaymentStats | null>(null);
  readonly monthlyRevenue = computed(() => this.stats()?.monthlyRevenue ?? []);
  readonly monthlyRevenueMax = computed(() => Math.max(0, ...this.monthlyRevenue().map(point => point.revenue)));
  readonly reconciliationRevenueMax = computed(() => Math.max(
    this.stats()?.autoReconciledRevenue ?? 0,
    this.stats()?.manualReconciledRevenue ?? 0
  ));
  readonly selectedTab = signal<AdminPaymentTab>('ALL');
  readonly totalElements = signal<number>(0);
  readonly currentPage = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly pageSize = signal<number>(15);
  readonly isLoading = signal<boolean>(true);

  // Modal confirmation state
  readonly selectedTxForConfirm = signal<PaymentTransactionResponse | null>(null);
  readonly confirmNote = signal<string>('');
  readonly isSubmittingConfirm = signal<boolean>(false);
  readonly modalErrorMsg = signal<string | null>(null);
  readonly reconcileErrorMsg = signal<string | null>(null);
  readonly reconcilingTransactionId = signal<number | null>(null);
  readonly processingCashTransactionId = signal<number | null>(null);
  readonly cashActionErrorMsg = signal<string | null>(null);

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

    const tab = this.selectedTab();
    let status: string | undefined;
    let methodCode: string | undefined;
    let reconciliationType: string | undefined;

    switch (tab) {
      case 'AUTO_RECONCILED':
        status = 'SUCCESS';
        reconciliationType = 'AUTO';
        break;
      case 'PENDING_CASH':
        status = 'PENDING';
        methodCode = 'CASH';
        reconciliationType = 'PENDING_MANUAL';
        break;
      case 'MANUAL_CONFIRMED':
        status = 'SUCCESS';
        methodCode = 'CASH';
        reconciliationType = 'MANUAL';
        break;
      case 'REVIEW':
        status = 'MANUAL_REVIEW';
        reconciliationType = 'NEEDS_REVIEW';
        break;
      case 'ALL':
      default:
        break;
    }

    this.paymentService.getAllTransactionsForAdmin(status, methodCode, reconciliationType, page, this.pageSize()).subscribe({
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

  setTabFilter(tab: AdminPaymentTab): void {
    this.selectedTab.set(tab);
    this.loadTransactions(0);
  }

  reconcileMomo(tx: PaymentTransactionResponse): void {
    if (this.reconcilingTransactionId() !== null) return;
    this.reconcilingTransactionId.set(tx.id);
    this.reconcileErrorMsg.set(null);
    this.paymentService.reconcileMomoTransaction(tx.id).subscribe({
      next: () => {
        this.reconcilingTransactionId.set(null);
        this.loadStats();
        this.loadTransactions(this.currentPage());
      },
      error: (err) => {
        this.reconcilingTransactionId.set(null);
        this.reconcileErrorMsg.set(err.error?.message || 'Không thể truy vấn trạng thái giao dịch MoMo.');
      }
    });
  }

  closeUnpaidMomoAttempt(tx: PaymentTransactionResponse): void {
    if (this.reconcilingTransactionId() !== null) return;
    const confirmed = window.confirm(
      `Chỉ tiếp tục nếu đã kiểm tra MoMo Partner Portal và xác nhận giao dịch ${tx.transactionCode} chưa nhận được tiền. Đơn giữ chỗ vẫn được giữ để học viên có thể thanh toán lại.`
    );
    if (!confirmed) return;

    this.reconcilingTransactionId.set(tx.id);
    this.reconcileErrorMsg.set(null);
    this.paymentService.cancelUnpaidMomoTransaction(tx.id).subscribe({
      next: () => {
        this.reconcilingTransactionId.set(null);
        this.loadTransactions(this.currentPage());
      },
      error: err => {
        this.reconcilingTransactionId.set(null);
        this.reconcileErrorMsg.set(err.error?.message || 'Không thể đóng giao dịch MoMo chưa thanh toán.');
      }
    });
  }

  cancelCashNotReceived(tx: PaymentTransactionResponse): void {
    if (this.processingCashTransactionId() !== null) return;
    const confirmed = window.confirm(
      `Xác nhận trung tâm chưa nhận được ${this.formatCurrency(tx.amount)} từ đơn ${tx.enrollmentCode || tx.transactionCode}? Đơn giữ chỗ sẽ bị hủy và chỗ được trả lại.`
    );
    if (!confirmed) return;

    this.cashActionErrorMsg.set(null);
    this.processingCashTransactionId.set(tx.id);
    this.paymentService.cancelCashTransactionNotReceived(tx.id).subscribe({
      next: () => {
        this.processingCashTransactionId.set(null);
        this.loadStats();
        this.loadTransactions(this.currentPage());
      },
      error: err => {
        this.processingCashTransactionId.set(null);
        this.cashActionErrorMsg.set(err.error?.message || 'Không thể hủy đơn tiền mặt này.');
      }
    });
  }

  openConfirmModal(tx: PaymentTransactionResponse): void {
    this.selectedTxForConfirm.set(tx);
    this.modalErrorMsg.set(null);
    if (tx.methodCode === 'CASH') {
      this.confirmNote.set(`Đã thu đủ ${this.formatCurrency(tx.amount)} tiền mặt tại quầy lễ tân`);
    } else if (tx.methodCode === 'MOMO_SANDBOX') {
      this.confirmNote.set('');
    } else {
      this.confirmNote.set('Admin duyệt đối soát sau khi kiểm tra thông tin giao dịch');
    }
  }

  closeConfirmModal(): void {
    if (this.isSubmittingConfirm()) return;
    this.selectedTxForConfirm.set(null);
    this.confirmNote.set('');
    this.modalErrorMsg.set(null);
  }

  submitManualConfirm(): void {
    const tx = this.selectedTxForConfirm();
    if (!tx || this.isSubmittingConfirm()) return;

    this.isSubmittingConfirm.set(true);
    this.modalErrorMsg.set(null);

    const note = this.confirmNote().trim();
    this.paymentService.manualConfirmTransaction(tx.id, note).subscribe({
      next: () => {
        this.isSubmittingConfirm.set(false);
        this.closeConfirmModal();
        this.loadStats();
        this.loadTransactions(this.currentPage());
      },
      error: (err) => {
        this.isSubmittingConfirm.set(false);
        this.modalErrorMsg.set(err.error?.message || 'Có lỗi xảy ra khi xác nhận đối soát giao dịch');
      }
    });
  }

  getMonthlyBarHeight(revenue: number): number {
    const max = this.monthlyRevenueMax();
    if (max <= 0 || revenue <= 0) return 0;
    return Math.max(4, Math.round((revenue / max) * 100));
  }

  getReconciliationBarWidth(revenue?: number): number {
    const max = this.reconciliationRevenueMax();
    if (max <= 0 || !revenue || revenue <= 0) return 0;
    return Math.max(2, Math.round((revenue / max) * 100));
  }

  formatRevenueMonth(month: string): string {
    const [year, monthNumber] = month.split('-').map(Number);
    if (!year || !monthNumber) return month;
    return new Intl.DateTimeFormat('vi-VN', { month: 'short' }).format(new Date(year, monthNumber - 1, 1));
  }

  formatCurrency(amount?: number): string {
    if (amount === undefined || amount === null) return '0 đ';
    return amount.toLocaleString('vi-VN') + ' đ';
  }
}
