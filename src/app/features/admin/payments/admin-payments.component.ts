import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PaymentService } from '../../../core/services/payment.service';
import { TranslationService } from '../../../core/services/translation.service';
import { PaymentStats, PaymentTransactionResponse, ReconciliationType } from '../../../core/models/payment.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { AdminPageHeaderComponent } from '../../../shared/components/admin-page-header/admin-page-header.component';
import { AdminPageTemplateComponent } from '../../../shared/components/admin-page-template/admin-page-template.component';
import { AdminPaginationComponent } from '../../../shared/components/admin-pagination/admin-pagination.component';
import { AdminStatItem, AdminStatsSectionComponent } from '../../../shared/components/admin-stats-section/admin-stats-section.component';

export type AdminPaymentTab = 'ALL' | 'AUTO_RECONCILED' | 'PENDING_CASH' | 'MANUAL_CONFIRMED' | 'REVIEW';
type RevenuePeriodMode = 'MONTH' | 'QUARTER';

interface RevenuePeriodSummary {
  key: string;
  label: string;
  revenue: number;
}

@Component({
  selector: 'app-admin-payments',
  standalone: true,
  imports: [AdminPageHeaderComponent, AdminPageTemplateComponent, AdminPaginationComponent, AdminStatsSectionComponent, CommonModule, FormsModule, TranslatePipe],
  templateUrl: './admin-payments.component.html',
  styleUrl: './admin-payments.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminPaymentsComponent implements OnInit {
  private readonly paymentService = inject(PaymentService);
  private readonly translationService = inject(TranslationService);

  readonly transactions = signal<PaymentTransactionResponse[]>([]);
  readonly stats = signal<PaymentStats | null>(null);
  readonly showUnverifiedNotification = signal(false);
  readonly monthlyRevenue = computed(() => this.stats()?.monthlyRevenue ?? []);
  readonly monthlyRevenueMax = computed(() => Math.max(0, ...this.monthlyRevenue().map(point => point.revenue)));
  readonly selectedTransaction = signal<PaymentTransactionResponse | null>(null);
  readonly searchTerm = signal<string>('');
  readonly periodMode = signal<RevenuePeriodMode>('MONTH');
  readonly periodSummaries = computed<RevenuePeriodSummary[]>(() => {
    const points = this.monthlyRevenue();
    if (this.periodMode() === 'MONTH') {
      return points.map(point => ({
        key: point.month,
        label: this.formatRevenuePeriod(point.month, 'MONTH'),
        revenue: point.revenue
      }));
    }

    const quarters = new Map<string, RevenuePeriodSummary>();
    for (const point of points) {
      const [year, month] = point.month.split('-').map(Number);
      if (!year || !month) continue;
      const quarter = Math.floor((month - 1) / 3) + 1;
      const key = `${year}-Q${quarter}`;
      const current = quarters.get(key);
      quarters.set(key, {
        key,
        label: this.translationService.translate('admin.paymentReconciliation.quarterLabel', { quarter, year }),
        revenue: (current?.revenue ?? 0) + point.revenue
      });
    }
    return [...quarters.values()];
  });
  readonly periodRevenueMax = computed(() => Math.max(0, ...this.periodSummaries().map(period => period.revenue)));
  readonly currentPeriodSummary = computed(() => {
    const periods = this.periodSummaries();
    return periods.length > 0 ? periods[periods.length - 1] : null;
  });
  readonly previousPeriodSummary = computed(() => {
    const periods = this.periodSummaries();
    return periods.length > 1 ? periods[periods.length - 2] : null;
  });
  readonly periodChangePercent = computed(() => {
    const current = this.currentPeriodSummary()?.revenue ?? 0;
    const previous = this.previousPeriodSummary()?.revenue ?? 0;
    if (previous <= 0) return null;
    return Math.round(((current - previous) / previous) * 100);
  });
  readonly reconciledCount = computed(() =>
    (this.stats()?.autoReconciledCount ?? 0) + (this.stats()?.manualReconciledCount ?? 0)
  );
  readonly summaryItems = computed<AdminStatItem[]>(() => [
    { labelKey: 'admin.paymentReconciliation.statPaid', value: this.stats()?.successCount ?? 0, icon: 'check', tone: 'primary' },
    { labelKey: 'admin.paymentReconciliation.statReconciled', value: this.reconciledCount(), icon: 'shield', tone: 'success' },
    { labelKey: 'admin.paymentReconciliation.statPending', value: this.stats()?.pendingCount ?? 0, icon: 'clock', tone: 'info' },
    { labelKey: 'admin.paymentReconciliation.statReview', value: this.stats()?.reviewCount ?? 0, icon: 'warning', tone: 'warning' },
    { labelKey: 'admin.paymentReconciliation.statRevenue', value: this.formatCurrency(this.stats()?.totalRevenue), icon: 'campus', tone: 'info', compact: true }
  ]);
  readonly trackedStatusCount = computed(() => {
    const stats = this.stats();
    return this.allTransactionsCount() || ((stats?.successCount ?? 0) + (stats?.pendingCount ?? 0)
      + (stats?.reviewCount ?? 0) + (stats?.failedCount ?? 0));
  });
  readonly statusDonutBackground = computed(() => {
    const stats = this.stats();
    const success = stats?.successCount ?? 0;
    const pending = stats?.pendingCount ?? 0;
    const review = stats?.reviewCount ?? 0;
    const failed = stats?.failedCount ?? 0;
    const total = success + pending + review + failed;
    if (total === 0) return 'conic-gradient(#e2e8f0 0 100%)';

    const successEnd = (success / total) * 100;
    const pendingEnd = successEnd + (pending / total) * 100;
    const reviewEnd = pendingEnd + (review / total) * 100;
    return `conic-gradient(#22c55e 0 ${successEnd}%, #f59e0b ${successEnd}% ${pendingEnd}%, #ef4444 ${pendingEnd}% ${reviewEnd}%, #cbd5e1 ${reviewEnd}% 100%)`;
  });
  readonly visibleTransactions = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const items = this.transactions();
    if (!query) return items;
    return items.filter(transaction => [
      transaction.transactionCode,
      transaction.referenceCode,
      transaction.enrollmentCode,
      transaction.studentName,
      transaction.studentEmail,
      transaction.studentPhone,
      transaction.courseName,
      transaction.className,
      transaction.methodName,
      transaction.methodCode
    ].some(value => value?.toLocaleLowerCase().includes(query)));
  });
  readonly selectedTab = signal<AdminPaymentTab>('ALL');
  readonly allTransactionsCount = signal<number>(0);
  readonly totalElements = signal<number>(0);
  readonly currentPage = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly pageSize = signal<number>(7);
  readonly isLoading = signal<boolean>(true);

  // Modal confirmation state
  readonly selectedTxForConfirm = signal<PaymentTransactionResponse | null>(null);
  readonly confirmNote = signal<string>('');
  readonly isSubmittingConfirm = signal<boolean>(false);
  readonly modalErrorMsg = signal<string | null>(null);
  readonly processingCashTransactionId = signal<number | null>(null);
  readonly cashActionErrorMsg = signal<string | null>(null);
  readonly selectedTxForReviewCancellation = signal<PaymentTransactionResponse | null>(null);
  readonly reviewCancellationNote = signal<string>('');
  readonly isSubmittingReviewCancellation = signal<boolean>(false);
  readonly reviewCancellationError = signal<string | null>(null);
  readonly processingReviewCancellationId = signal<number | null>(null);
  readonly selectedTxForReconciliationAdjustment = signal<PaymentTransactionResponse | null>(null);
  readonly reconciliationAdjustmentTarget = signal<ReconciliationType>('NONE');
  readonly reconciliationAdjustmentNote = signal('');
  readonly isSubmittingReconciliationAdjustment = signal(false);
  readonly reconciliationAdjustmentError = signal<string | null>(null);

  ngOnInit(): void {
    this.loadStats();
    this.loadTransactions(0);
  }

  toggleUnverifiedNotification(): void {
    this.showUnverifiedNotification.update(isOpen => !isOpen);
  }

  closeUnverifiedNotification(): void {
    this.showUnverifiedNotification.set(false);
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
          if (tab === 'ALL') this.allTransactionsCount.set(res.data.totalElements);
          const selectedId = this.selectedTransaction()?.id;
          this.selectedTransaction.set(
            res.data.content.find(transaction => transaction.id === selectedId)
              ?? res.data.content[0]
              ?? null
          );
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
    this.searchTerm.set('');
    this.loadTransactions(0);
  }

  selectTransaction(transaction: PaymentTransactionResponse): void {
    this.selectedTransaction.set(transaction);
  }

  onTransactionRowKeydown(event: KeyboardEvent, transaction: PaymentTransactionResponse): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.selectTransaction(transaction);
    }
  }

  refreshData(): void {
    this.loadStats();
    this.loadTransactions(this.currentPage());
  }

  cancelCashNotReceived(tx: PaymentTransactionResponse): void {
    if (this.processingCashTransactionId() !== null) return;
    const confirmed = window.confirm(
      this.translationService.translate('admin.paymentReconciliation.cancelCashConfirm', {
        amount: this.formatCurrency(tx.amount),
        code: tx.enrollmentCode || tx.transactionCode
      })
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
        this.cashActionErrorMsg.set(err.error?.message || this.translationService.translate('admin.paymentReconciliation.cancelCashError'));
      }
    });
  }

  openReviewCancellationModal(tx: PaymentTransactionResponse): void {
    this.selectedTxForReviewCancellation.set(tx);
    this.reviewCancellationNote.set('');
    this.reviewCancellationError.set(null);
  }

  closeReviewCancellationModal(): void {
    if (this.isSubmittingReviewCancellation()) return;
    this.selectedTxForReviewCancellation.set(null);
    this.reviewCancellationNote.set('');
    this.reviewCancellationError.set(null);
  }

  submitReviewCancellation(): void {
    const tx = this.selectedTxForReviewCancellation();
    const reason = this.reviewCancellationNote().trim();
    if (!tx || this.isSubmittingReviewCancellation()) return;
    if (!reason) {
      this.reviewCancellationError.set(this.translationService.translate('admin.paymentCancelReview.reasonRequired'));
      return;
    }

    this.reviewCancellationError.set(null);
    this.isSubmittingReviewCancellation.set(true);
    this.processingReviewCancellationId.set(tx.id);
    this.paymentService.cancelManualReviewTransaction(tx.id, reason).subscribe({
      next: () => {
        this.isSubmittingReviewCancellation.set(false);
        this.processingReviewCancellationId.set(null);
        this.closeReviewCancellationModal();
        this.loadStats();
        const page = this.transactions().length === 1 && this.currentPage() > 0
          ? this.currentPage() - 1
          : this.currentPage();
        this.loadTransactions(page);
      },
      error: err => {
        this.isSubmittingReviewCancellation.set(false);
        this.processingReviewCancellationId.set(null);
        this.reviewCancellationError.set(
          err.error?.message || this.translationService.translate('admin.paymentCancelReview.error')
        );
      }
    });
  }

  openReconciliationAdjustment(transaction: PaymentTransactionResponse): void {
    this.selectedTxForReconciliationAdjustment.set(transaction);
    const currentType = transaction.reconciliationType ?? 'NONE';
    this.reconciliationAdjustmentTarget.set(currentType === 'AUTO' ? 'NONE' : currentType);
    this.reconciliationAdjustmentNote.set('');
    this.reconciliationAdjustmentError.set(null);
  }

  closeReconciliationAdjustment(): void {
    if (this.isSubmittingReconciliationAdjustment()) return;
    this.selectedTxForReconciliationAdjustment.set(null);
    this.reconciliationAdjustmentNote.set('');
    this.reconciliationAdjustmentError.set(null);
  }

  reconciliationAdjustmentOptions(transaction: PaymentTransactionResponse): ReconciliationType[] {
    const options: ReconciliationType[] = ['MANUAL', 'NEEDS_REVIEW', 'NONE'];
    if (transaction.status === 'PENDING' && transaction.methodCode === 'CASH') {
      options.unshift('PENDING_MANUAL');
    }
    return options;
  }

  submitReconciliationAdjustment(): void {
    const transaction = this.selectedTxForReconciliationAdjustment();
    const note = this.reconciliationAdjustmentNote().trim();
    if (!transaction || !note || this.isSubmittingReconciliationAdjustment()) return;
    if (this.reconciliationAdjustmentTarget() === 'AUTO') {
      this.reconciliationAdjustmentError.set(this.translationService.translate('admin.paymentReconciliation.adjustAutoForbidden'));
      return;
    }

    this.isSubmittingReconciliationAdjustment.set(true);
    this.reconciliationAdjustmentError.set(null);
    this.paymentService.adjustReconciliationStatus(
      transaction.id,
      this.reconciliationAdjustmentTarget(),
      note
    ).subscribe({
      next: () => {
        this.isSubmittingReconciliationAdjustment.set(false);
        this.closeReconciliationAdjustment();
        this.loadStats();
        this.loadTransactions(this.currentPage());
      },
      error: err => {
        this.isSubmittingReconciliationAdjustment.set(false);
        this.reconciliationAdjustmentError.set(
          err.error?.message || this.translationService.translate('admin.paymentReconciliation.adjustError')
        );
      }
    });
  }

  openConfirmModal(tx: PaymentTransactionResponse): void {
    this.selectedTxForConfirm.set(tx);
    this.modalErrorMsg.set(null);
    if (tx.methodCode === 'CASH') {
      this.confirmNote.set(this.translationService.translate('admin.paymentReconciliation.cashReceivedNote', {
        amount: this.formatCurrency(tx.amount)
      }));
    } else {
      this.confirmNote.set(this.translationService.translate('admin.paymentReconciliation.reviewedNote'));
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
        this.modalErrorMsg.set(err.error?.message || this.translationService.translate('admin.paymentReconciliation.confirmError'));
      }
    });
  }

  getMonthlyBarHeight(revenue: number): number {
    const max = this.monthlyRevenueMax();
    if (max <= 0 || revenue <= 0) return 0;
    return Math.max(5, Math.round((revenue / max) * 75));
  }

  formatRevenueMonthNumber(period: string): string {
    const month = Number(period.split('-')[1]);
    return Number.isInteger(month) && month >= 1 && month <= 12 ? String(month) : period;
  }

  formatRevenuePeriod(period: string, mode: RevenuePeriodMode): string {
    if (mode === 'QUARTER') {
      const [year, quarterLabel] = period.split('-');
      const quarter = Number(quarterLabel?.replace('Q', ''));
      return this.translationService.translate('admin.paymentReconciliation.quarterLabel', { quarter, year });
    }
    const [year, month] = period.split('-').map(Number);
    if (!year || !month) return period;
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return new Intl.DateTimeFormat(locale, { month: 'short' }).format(new Date(year, month - 1, 1));
  }

  methodLabel(transaction: PaymentTransactionResponse): string {
    if (transaction.methodCode === 'CASH') return this.translationService.translate('admin.paymentReconciliation.methodCash');
    if (transaction.methodCode === 'PAYOS') return 'PayOS';
    if (transaction.methodCode === 'SEPAY' || transaction.methodCode === 'SEPAY_SANDBOX') return 'SePay';
    return transaction.methodName || transaction.methodCode || this.translationService.translate('admin.paymentReconciliation.methodOther');
  }

  statusLabel(status: PaymentTransactionResponse['status']): string {
    const keys: Record<PaymentTransactionResponse['status'], string> = {
      PENDING: 'statusPending',
      SUCCESS: 'statusSuccess',
      FAILED: 'statusFailed',
      EXPIRED: 'statusExpired',
      CANCELLED: 'statusCancelled',
      MANUAL_REVIEW: 'statusReview'
    };
    return this.translationService.translate(`admin.paymentReconciliation.${keys[status]}`);
  }

  reconciliationLabel(type?: PaymentTransactionResponse['reconciliationType']): string {
    const keys: Record<string, string> = {
      AUTO: 'reconciliationAuto',
      PENDING_MANUAL: 'reconciliationPending',
      MANUAL: 'reconciliationManual',
      NEEDS_REVIEW: 'reconciliationReview',
      NONE: 'reconciliationNone'
    };
    return this.translationService.translate(`admin.paymentReconciliation.${keys[type ?? 'NONE'] ?? 'reconciliationNone'}`);
  }

  get reconciliationBreakdown() {
    const stats = this.stats();
    const total = this.trackedStatusCount();
    const entries = [
      { key: 'statusSuccess', count: stats?.successCount ?? 0, className: 'success' },
      { key: 'statusPending', count: stats?.pendingCount ?? 0, className: 'pending' },
      { key: 'statusReview', count: stats?.reviewCount ?? 0, className: 'review' },
      { key: 'statusFailed', count: stats?.failedCount ?? 0, className: 'failed' }
    ];
    return entries.map(entry => ({
      ...entry,
      percent: total > 0 ? Math.round((entry.count / total) * 100) : 0
    }));
  }

  exportCurrentPage(): void {
    const rows = this.visibleTransactions();
    if (rows.length === 0) return;

    const t = (key: string) => this.translationService.translate(`admin.paymentReconciliation.export.${key}`);
    const values: (string | number)[][] = [
      [t('transactionCode'), t('reference'), t('student'), t('enrollment'), t('courseClass'), t('amount'), t('method'), t('status'), t('reconciliation'), t('date')],
      ...rows.map(transaction => [
        transaction.transactionCode,
        transaction.referenceCode,
        transaction.studentName,
        transaction.enrollmentCode,
        `${transaction.courseName} - ${transaction.className}`,
        transaction.amount,
        this.methodLabel(transaction),
        this.statusLabel(transaction.status),
        this.reconciliationLabel(transaction.reconciliationType),
        transaction.paidAt || transaction.createdAt
      ])
    ];
    const csv = values.map(row => row.map(value => {
      let text = String(value ?? '');
      if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
      return `"${text.replaceAll('"', '""')}"`;
    }).join(';')).join('\r\n');
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'trek-toeic-payment-reconciliation.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  formatCurrency(amount?: number): string {
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    if (amount === undefined || amount === null) return '0 ₫';
    return `${amount.toLocaleString(locale)} ₫`;
  }
}
