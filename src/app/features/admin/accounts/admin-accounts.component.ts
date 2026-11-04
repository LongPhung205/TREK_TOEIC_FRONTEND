import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import {
  AccountAuditLogItem,
  AccountProfile,
  AccountStatusType,
  AdminAccountItem,
  AuditActionType,
  RoleType
} from '../../../core/models/account.model';
import { AccountService } from '../../../core/services/account.service';

@Component({
  selector: 'app-admin-accounts',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './admin-accounts.component.html',
  styleUrls: ['./admin-accounts.component.scss']
})
export class AdminAccountsComponent implements OnInit {
  private readonly accountService = inject(AccountService);

  readonly activeView = signal<'accounts' | 'audit-logs'>('accounts');
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // Accounts List & Pagination
  readonly accounts = signal<AdminAccountItem[]>([]);
  readonly currentPage = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly totalElements = signal<number>(0);

  // Filters
  searchKeyword = '';
  selectedRole = '';
  selectedStatus = '';

  // Account Detail Modal
  readonly selectedAccount = signal<AccountProfile | null>(null);
  readonly isDetailModalOpen = signal<boolean>(false);

  // Status Change Modal
  readonly isStatusModalOpen = signal<boolean>(false);
  readonly targetAccount = signal<AdminAccountItem | null>(null);
  targetStatus: AccountStatusType = 'BANNED';
  statusReason = '';

  // Role Change Modal
  readonly isRoleModalOpen = signal<boolean>(false);
  targetRole: RoleType = 'STUDENT';

  // Global Audit Logs
  readonly auditLogs = signal<AccountAuditLogItem[]>([]);
  readonly auditLogPage = signal<number>(0);
  readonly auditLogTotalPages = signal<number>(0);
  readonly auditLogTotalElements = signal<number>(0);
  auditActionFilter = '';
  auditStartDate = '';
  auditEndDate = '';

  ngOnInit(): void {
    this.loadAccounts();
  }

  setView(view: 'accounts' | 'audit-logs'): void {
    this.activeView.set(view);
    this.clearAlerts();
    if (view === 'accounts') {
      this.loadAccounts();
    } else {
      this.loadGlobalAuditLogs();
    }
  }

  loadAccounts(page = 0): void {
    this.currentPage.set(page);
    this.isLoading.set(true);

    this.accountService
      .getAdminAccounts({
        keyword: this.searchKeyword || undefined,
        role: this.selectedRole || undefined,
        status: this.selectedStatus || undefined,
        page,
        size: 15
      })
      .subscribe({
        next: res => {
          this.isLoading.set(false);
          this.accounts.set(res.data.content);
          this.totalPages.set(res.data.totalPages);
          this.totalElements.set(res.data.totalElements);
        },
        error: err => {
          this.isLoading.set(false);
          this.errorMessage.set(err.error?.message || 'Không thể tải danh sách tài khoản.');
        }
      });
  }

  onFilterChange(): void {
    this.loadAccounts(0);
  }

  // Account Detail
  viewDetail(accountId: number): void {
    this.accountService.getAdminAccountDetail(accountId).subscribe({
      next: res => {
        this.selectedAccount.set(res.data);
        this.isDetailModalOpen.set(true);
      },
      error: err => {
        this.errorMessage.set(err.error?.message || 'Không thể tải chi tiết tài khoản.');
      }
    });
  }

  closeDetailModal(): void {
    this.isDetailModalOpen.set(false);
    this.selectedAccount.set(null);
  }

  // Status Change
  openStatusModal(account: AdminAccountItem, newStatus: AccountStatusType): void {
    this.targetAccount.set(account);
    this.targetStatus = newStatus;
    this.statusReason = '';
    this.isStatusModalOpen.set(true);
  }

  closeStatusModal(): void {
    this.isStatusModalOpen.set(false);
    this.targetAccount.set(null);
  }

  confirmStatusChange(): void {
    const acc = this.targetAccount();
    if (!acc) return;

    this.accountService.updateAccountStatus(acc.id, this.targetStatus, this.statusReason).subscribe({
      next: () => {
        this.successMessage.set(`Đã cập nhật trạng thái tài khoản ${acc.email} thành công.`);
        this.closeStatusModal();
        this.loadAccounts(this.currentPage());
      },
      error: err => {
        this.errorMessage.set(err.error?.message || 'Cập nhật trạng thái thất bại.');
      }
    });
  }

  // Role Change
  openRoleModal(account: AdminAccountItem): void {
    this.targetAccount.set(account);
    this.targetRole = account.role;
    this.isRoleModalOpen.set(true);
  }

  closeRoleModal(): void {
    this.isRoleModalOpen.set(false);
    this.targetAccount.set(null);
  }

  confirmRoleChange(): void {
    const acc = this.targetAccount();
    if (!acc) return;

    this.accountService.updateAccountRole(acc.id, this.targetRole).subscribe({
      next: () => {
        this.successMessage.set(`Đã chuyển đổi vai trò của ${acc.email} thành ${this.targetRole}.`);
        this.closeRoleModal();
        this.loadAccounts(this.currentPage());
      },
      error: err => {
        this.errorMessage.set(err.error?.message || 'Chuyển vai trò thất bại.');
      }
    });
  }

  // Global Audit Logs
  loadGlobalAuditLogs(page = 0): void {
    this.auditLogPage.set(page);
    this.accountService
      .getAdminAuditLogs({
        actionType: this.auditActionFilter || undefined,
        startDate: this.auditStartDate || undefined,
        endDate: this.auditEndDate || undefined,
        page,
        size: 20
      })
      .subscribe({
        next: res => {
          this.auditLogs.set(res.data.content);
          this.auditLogTotalPages.set(res.data.totalPages);
          this.auditLogTotalElements.set(res.data.totalElements);
        }
      });
  }

  onFilterAuditLogs(): void {
    this.loadGlobalAuditLogs(0);
  }

  // Formatting helpers
  getRoleLabel(role?: RoleType): string {
    switch (role) {
      case 'ADMIN':
        return 'Quản trị viên';
      case 'TEACHER':
        return 'Giảng viên';
      case 'STUDENT':
        return 'Học viên';
      default:
        return 'Người dùng';
    }
  }

  getStatusLabel(status: AccountStatusType): string {
    switch (status) {
      case 'ACTIVE':
        return 'Hoạt động';
      case 'PENDING':
        return 'Chờ kích hoạt';
      case 'BANNED':
        return 'Bị khóa';
    }
  }

  getActionLabel(type: AuditActionType): string {
    switch (type) {
      case 'LOGIN_SUCCESS':
        return 'Đăng nhập thành công';
      case 'LOGIN_FAILED':
        return 'Đăng nhập thất bại';
      case 'CHANGE_PASSWORD':
        return 'Đổi mật khẩu';
      case 'UPDATE_PROFILE':
        return 'Cập nhật hồ sơ';
      case 'UPDATE_AVATAR':
        return 'Đổi avatar';
      case 'REVOKE_SESSION':
        return 'Thu hồi phiên thiết bị';
      case 'UPDATE_NOTIFICATION_SETTING':
        return 'Cập nhật thông báo';
      case 'ADMIN_LOCK_ACCOUNT':
        return 'Khóa tài khoản';
      case 'ADMIN_UNLOCK_ACCOUNT':
        return 'Mở khóa tài khoản';
      case 'ADMIN_CHANGE_ROLE':
        return 'Đổi vai trò';
      default:
        return type;
    }
  }

  clearAlerts(): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
  }
}

