import {ChangeDetectionStrategy, Component, OnInit, computed, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {AdminVoucherService} from '../../../core/services/admin-voucher.service';
import {
  AdminVoucher,
  CreateVoucherRequest,
  DiscountType,
  UpdateVoucherRequest
} from '../../../core/models/voucher.model';
import {TranslationService} from '../../../core/services/translation.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';

import { AdminPageHeaderComponent } from '../../../shared/components/admin-page-header/admin-page-header.component';
import { AdminPageTemplateComponent } from '../../../shared/components/admin-page-template/admin-page-template.component';
import { AdminPaginationComponent } from '../../../shared/components/admin-pagination/admin-pagination.component';
import { AdminStatItem, AdminStatsSectionComponent } from '../../../shared/components/admin-stats-section/admin-stats-section.component';

@Component({
  selector: 'app-admin-vouchers',
  standalone: true,
  imports: [AdminPageHeaderComponent, AdminPageTemplateComponent, AdminPaginationComponent, AdminStatsSectionComponent, CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './admin-vouchers.component.html',
  styleUrl: './admin-vouchers.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminVouchersComponent implements OnInit {
  private readonly voucherService = inject(AdminVoucherService);
  readonly translationService = inject(TranslationService);

  // Data signals
  readonly vouchers = signal<AdminVoucher[]>([]);
  readonly isLoading = signal<boolean>(true);

  // Filters
  readonly searchKeyword = signal<string>('');
  readonly statusFilter = signal<'ALL' | 'ACTIVE' | 'DISABLED' | 'EXPIRED'>('ALL');
  readonly discountTypeFilter = signal<'ALL' | 'PERCENT' | 'FIXED_AMOUNT'>('ALL');
  readonly currentPage = signal(1);
  readonly pageSize = signal(6);

  // Copy-to-clipboard toast
  readonly copiedCode = signal<string | null>(null);

  // Alerts
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Modal Create / Edit
  readonly isModalOpen = signal<boolean>(false);
  readonly isEditing = signal<boolean>(false);
  readonly selectedVoucherId = signal<number | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly modalError = signal<string | null>(null);

  // Form Fields
  formCode = '';
  formName = '';
  formDiscountType: DiscountType = 'PERCENT';
  formDiscountValue = 10;
  formMaxDiscountAmount: number | null = 500000;
  formMinOrderValue: number | null = 1000000;
  formStartDate = '';
  formEndDate = '';
  formUsageLimit = 100;
  currentUsedCount = 0;

  // Delete Modal
  readonly isDeleteModalOpen = signal<boolean>(false);
  readonly deletingVoucher = signal<AdminVoucher | null>(null);
  readonly isDeleting = signal<boolean>(false);

  // Computed KPIs
  readonly kpiMetrics = computed(() => {
    const list = this.vouchers();
    return {
      total: list.length,
      active: list.filter(v => v.status === 'ACTIVE' && v.active).length,
      disabled: list.filter(v => v.status === 'DISABLED').length,
      expired: list.filter(v => v.status === 'EXPIRED' || (!v.active && v.status !== 'DISABLED')).length
    };
  });
  readonly summaryItems = computed<AdminStatItem[]>(() => [
    { labelKey: 'voucher.kpiTotal', value: this.kpiMetrics().total, icon: 'warning', tone: 'primary' },
    { labelKey: 'voucher.kpiActive', value: this.kpiMetrics().active, icon: 'check', tone: 'success' },
    { labelKey: 'voucher.kpiDisabled', value: this.kpiMetrics().disabled, icon: 'clock', tone: 'info' },
    { labelKey: 'voucher.kpiExpired', value: this.kpiMetrics().expired, icon: 'warning', tone: 'warning' }
  ]);

  // Filtered List
  readonly filteredVouchers = computed(() => {
    const kw = this.searchKeyword().trim().toLowerCase();
    const st = this.statusFilter();
    const dt = this.discountTypeFilter();

    return this.vouchers().filter(v => {
      // Keyword filter
      if (kw) {
        const matchCode = v.voucherCode.toLowerCase().includes(kw);
        const matchName = v.voucherName.toLowerCase().includes(kw);
        if (!matchCode && !matchName) return false;
      }

      // Status filter
      if (st === 'ACTIVE') {
        if (v.status !== 'ACTIVE' || !v.active) return false;
      } else if (st === 'DISABLED') {
        if (v.status !== 'DISABLED') return false;
      } else if (st === 'EXPIRED') {
        if (v.status !== 'EXPIRED' && (v.active || v.status === 'DISABLED')) return false;
      }

      // Discount type filter
      if (dt !== 'ALL' && v.discountType !== dt) {
        return false;
      }

      return true;
    });
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredVouchers().length / this.pageSize())));
  readonly pagedVouchers = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredVouchers().slice(start, start + this.pageSize());
  });
  readonly pageStart = computed(() => this.filteredVouchers().length === 0 ? 0 : (this.currentPage() - 1) * this.pageSize() + 1);
  readonly pageEnd = computed(() => Math.min(this.currentPage() * this.pageSize(), this.filteredVouchers().length));
  readonly pageNumbers = computed(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    if (total <= 7) return Array.from({length: total}, (_, index) => index + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, -1, total];
    if (current >= total - 3) return [1, -1, total - 4, total - 3, total - 2, total - 1, total];
    return [1, -1, current - 1, current, current + 1, -1, total];
  });

  onFiltersChanged(): void {
    this.currentPage.set(1);
  }

  setPage(page: number): void {
    this.currentPage.set(Math.min(Math.max(page, 1), this.totalPages()));
  }

  ngOnInit(): void {
    this.loadVouchers();
  }

  loadVouchers(): void {
    this.isLoading.set(true);
    this.voucherService.getAllVouchers().subscribe({
      next: res => {
        this.vouchers.set(res.data || []);
        this.currentPage.set(1);
        this.isLoading.set(false);
      },
      error: err => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.voucherManagement.loadError'));
      }
    });
  }

  // ==========================================
  // COPY CODE
  // ==========================================
  copyCode(code: string, event: Event): void {
    event.stopPropagation();
    navigator.clipboard.writeText(code).then(() => {
      this.copiedCode.set(code);
      setTimeout(() => {
        if (this.copiedCode() === code) {
          this.copiedCode.set(null);
        }
      }, 2000);
    }).catch(() => {
      // fallback
    });
  }

  // ==========================================
  // STATUS TOGGLE
  // ==========================================
  toggleStatus(voucher: AdminVoucher): void {
    this.voucherService.toggleVoucherStatus(voucher.id).subscribe({
      next: res => {
        const updated = res.data;
        this.vouchers.update(list => list.map(v => v.id === voucher.id ? updated : v));
        this.ensurePageInRange();
        this.showSuccess(this.translationService.translate('admin.voucherManagement.toggleSuccess'));
      },
      error: err => {
        this.showError(err?.error?.message || this.translationService.translate('admin.voucherManagement.toggleError'));
      }
    });
  }

  // ==========================================
  // CREATE / EDIT MODAL
  // ==========================================
  openCreateModal(): void {
    this.isEditing.set(false);
    this.selectedVoucherId.set(null);
    this.modalError.set(null);
    this.currentUsedCount = 0;

    const now = new Date();
    const future = new Date();
    future.setDate(future.getDate() + 30);

    this.formCode = '';
    this.formName = '';
    this.formDiscountType = 'PERCENT';
    this.formDiscountValue = 10;
    this.formMaxDiscountAmount = 500000;
    this.formMinOrderValue = 1000000;
    this.formStartDate = this.formatDateTimeLocal(now);
    this.formEndDate = this.formatDateTimeLocal(future);
    this.formUsageLimit = 100;

    this.isModalOpen.set(true);
  }

  openEditModal(voucher: AdminVoucher): void {
    this.isEditing.set(true);
    this.selectedVoucherId.set(voucher.id);
    this.modalError.set(null);
    this.currentUsedCount = voucher.usedCount || 0;

    this.formCode = voucher.voucherCode;
    this.formName = voucher.voucherName;
    this.formDiscountType = voucher.discountType;
    this.formDiscountValue = voucher.discountValue;
    this.formMaxDiscountAmount = voucher.maxDiscountAmount || null;
    this.formMinOrderValue = voucher.minOrderValue || null;
    this.formStartDate = this.formatDateTimeLocal(new Date(voucher.startDate));
    this.formEndDate = this.formatDateTimeLocal(new Date(voucher.endDate));
    this.formUsageLimit = voucher.usageLimit;

    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.modalError.set(null);
  }

  onCodeInput(val: string): void {
    // Auto capitalize, strip accented chars and spaces
    this.formCode = val.toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  submitModal(): void {
    this.modalError.set(null);

    // Validation
    if (!this.formName.trim()) {
      this.modalError.set(this.translationService.translate('admin.voucherManagement.nameRequired'));
      return;
    }

    if (!this.isEditing() && !this.formCode.trim()) {
      this.modalError.set(this.translationService.translate('admin.voucherManagement.codeRequired'));
      return;
    }

    if (this.formDiscountValue <= 0) {
      this.modalError.set(this.translationService.translate('admin.voucherManagement.positiveDiscount'));
      return;
    }

    if (this.formDiscountType === 'PERCENT' && this.formDiscountValue > 100) {
      this.modalError.set(this.translationService.translate('admin.voucherManagement.percentLimit'));
      return;
    }

    if (!this.formStartDate || !this.formEndDate) {
      this.modalError.set(this.translationService.translate('admin.voucherManagement.datesRequired'));
      return;
    }

    if (new Date(this.formEndDate) <= new Date(this.formStartDate)) {
      this.modalError.set(this.translationService.translate('admin.voucherManagement.endAfterStart'));
      return;
    }

    if (this.formUsageLimit < 1) {
      this.modalError.set(this.translationService.translate('admin.voucherManagement.usageMin'));
      return;
    }

    if (this.isEditing() && this.formUsageLimit < this.currentUsedCount) {
      this.modalError.set(this.translationService.translate('admin.voucherManagement.usageBelowUsed', {
        limit: this.formUsageLimit,
        used: this.currentUsedCount
      }));
      return;
    }

    this.isSubmitting.set(true);

    if (this.isEditing()) {
      const dto: UpdateVoucherRequest = {
        voucherName: this.formName.trim(),
        discountType: this.formDiscountType,
        discountValue: Number(this.formDiscountValue),
        maxDiscountAmount: this.formDiscountType === 'PERCENT' ? (this.formMaxDiscountAmount ? Number(this.formMaxDiscountAmount) : null) : null,
        minOrderValue: this.formMinOrderValue ? Number(this.formMinOrderValue) : null,
        startDate: new Date(this.formStartDate).toISOString().slice(0, 19),
        endDate: new Date(this.formEndDate).toISOString().slice(0, 19),
        usageLimit: Number(this.formUsageLimit)
      };

      this.voucherService.updateVoucher(this.selectedVoucherId()!, dto).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.vouchers.update(list => list.map(v => v.id === res.data.id ? res.data : v));
          this.ensurePageInRange();
          this.closeModal();
          this.showSuccess(this.translationService.translate('admin.voucherManagement.updateSuccess'));
        },
        error: err => {
          this.isSubmitting.set(false);
          this.modalError.set(err?.error?.message || this.translationService.translate('admin.voucherManagement.updateError'));
        }
      });
    } else {
      const dto: CreateVoucherRequest = {
        voucherCode: this.formCode.trim(),
        voucherName: this.formName.trim(),
        discountType: this.formDiscountType,
        discountValue: Number(this.formDiscountValue),
        maxDiscountAmount: this.formDiscountType === 'PERCENT' ? (this.formMaxDiscountAmount ? Number(this.formMaxDiscountAmount) : null) : null,
        minOrderValue: this.formMinOrderValue ? Number(this.formMinOrderValue) : null,
        startDate: new Date(this.formStartDate).toISOString().slice(0, 19),
        endDate: new Date(this.formEndDate).toISOString().slice(0, 19),
        usageLimit: Number(this.formUsageLimit)
      };

      this.voucherService.createVoucher(dto).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.vouchers.update(list => [res.data, ...list]);
          this.currentPage.set(1);
          this.closeModal();
          this.showSuccess(this.translationService.translate('admin.voucherManagement.createSuccess'));
        },
        error: err => {
          this.isSubmitting.set(false);
          this.modalError.set(err?.error?.message || this.translationService.translate('admin.voucherManagement.createError'));
        }
      });
    }
  }

  // ==========================================
  // DELETE MODAL
  // ==========================================
  openDeleteModal(voucher: AdminVoucher): void {
    this.deletingVoucher.set(voucher);
    this.isDeleteModalOpen.set(true);
  }

  closeDeleteModal(): void {
    this.isDeleteModalOpen.set(false);
    this.deletingVoucher.set(null);
  }

  confirmDelete(): void {
    const v = this.deletingVoucher();
    if (!v) return;

    this.isDeleting.set(true);
    this.voucherService.deleteVoucher(v.id).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.vouchers.update(list => list.filter(item => item.id !== v.id));
        this.ensurePageInRange();
        this.closeDeleteModal();
        this.showSuccess(this.translationService.translate('admin.voucherManagement.deleteSuccess', {code: v.voucherCode}));
      },
      error: err => {
        this.isDeleting.set(false);
        this.closeDeleteModal();
        this.showError(err?.error?.message || this.translationService.translate('admin.voucherManagement.deleteError'));
      }
    });
  }

  // ==========================================
  // HELPERS
  // ==========================================
  formatCurrency(val?: number | null): string {
    if (val === undefined || val === null) return '0 ₫';
    return new Intl.NumberFormat('vi-VN', {style: 'currency', currency: 'VND'}).format(val);
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('vi-VN', {day: '2-digit', month: '2-digit', year: 'numeric'});
  }

  getUsagePercent(used: number, limit: number): number {
    if (!limit || limit <= 0) return 0;
    return Math.min(100, Math.round((used / limit) * 100));
  }

  private ensurePageInRange(): void {
    this.currentPage.set(Math.min(this.currentPage(), this.totalPages()));
  }

  private formatDateTimeLocal(d: Date): string {
    const pad = (n: number) => n < 10 ? '0' + n : n;
    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hours = pad(d.getHours());
    const mins = pad(d.getMinutes());
    return `${year}-${month}-${day}T${hours}:${mins}`;
  }

  private showSuccess(msg: string): void {
    this.successMessage.set(msg);
    setTimeout(() => this.successMessage.set(null), 4000);
  }

  private showError(msg: string): void {
    this.errorMessage.set(msg);
    setTimeout(() => this.errorMessage.set(null), 5000);
  }
}
