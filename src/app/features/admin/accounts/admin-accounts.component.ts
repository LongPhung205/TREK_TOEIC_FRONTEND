import {CommonModule} from '@angular/common';
import {Component, OnInit, inject, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, RouterModule} from '@angular/router';
import {
  AccountAuditLogItem,
  AccountProfile,
  AccountStatusType,
  AdminAccountItem,
  AdminAccountStats,
  AdminCreateAccountRequest,
  AdminUpdateAccountRequest,
  AuditActionType,
  GenderType,
  RoleType
} from '../../../core/models/account.model';
import {AccountService} from '../../../core/services/account.service';
import {TranslationService} from '../../../core/services/translation.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';

import {AdminPageHeaderComponent} from '../../../shared/components/admin-page-header/admin-page-header.component';
import {AdminPageTemplateComponent} from '../../../shared/components/admin-page-template/admin-page-template.component';
import {AdminPaginationComponent} from '../../../shared/components/admin-pagination/admin-pagination.component';
@Component({
  selector: 'app-admin-accounts',
  standalone: true,
  imports: [AdminPageHeaderComponent, AdminPageTemplateComponent, AdminPaginationComponent, CommonModule, FormsModule, RouterModule, TranslatePipe],
  templateUrl: './admin-accounts.component.html',
  styleUrls: ['./admin-accounts.component.scss']
})
export class AdminAccountsComponent implements OnInit {
  private readonly accountService = inject(AccountService);
  private readonly route = inject(ActivatedRoute);
  readonly translationService = inject(TranslationService);

  readonly activeView = signal<'accounts' | 'audit-logs'>('accounts');
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // Accounts List & Pagination
  readonly accounts = signal<AdminAccountItem[]>([]);
  readonly accountStats = signal<AdminAccountStats | null>(null);
  readonly isStatsLoading = signal<boolean>(false);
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

  // Edit Account Modal
  readonly isEditModalOpen = signal<boolean>(false);
  readonly isCreateModalOpen = signal<boolean>(false);
  readonly isSubmittingCreate = signal<boolean>(false);
  readonly createAccountError = signal<string | null>(null);
  createFullName = '';
  createEmail = '';
  createTeacherEmailLocalPart = '';
  private createTeacherEmailCustomized = false;
  createPhoneNumber = '';
  createPassword = '';
  createConfirmPassword = '';
  createDateOfBirth = '';
  createGender: GenderType = 'OTHER';
  createRole: RoleType = 'STUDENT';
  createStatus: AccountStatusType = 'ACTIVE';
  createTargetScore: number | null = null;
  createTeacherCode = '';
  createSpecialization = '';
  createToeicScore: number | null = null;
  createExperienceYears: number | null = null;
  createCertificateDetails = '';
  readonly isSubmittingEdit = signal<boolean>(false);
  readonly isUploadingAvatar = signal<boolean>(false);
  readonly showNewPassword = signal<boolean>(false);
  editAccountId = 0;
  editEmail = '';
  editPhoneNumber = '';
  editNewPassword = '';
  editRole: RoleType = 'USER';
  editStatus: AccountStatusType = 'ACTIVE';
  editFullName = '';
  editGender: GenderType = 'OTHER';
  editDateOfBirth = '';
  editAddress = '';
  editBio = '';
  editAvatarUrl = '';
  // Student fields
  editTargetScore: number | null = null;
  editPlacementScore: number | null = null;
  // Teacher fields
  editTeacherCode = '';
  editSpecialization = '';
  editToeicScore: number | null = null;
  editExperienceYears: number | null = null;
  editCertificateDetails = '';

  // Global Audit Logs
  readonly auditLogs = signal<AccountAuditLogItem[]>([]);
  readonly auditLogPage = signal<number>(0);
  readonly auditLogTotalPages = signal<number>(0);
  readonly auditLogTotalElements = signal<number>(0);
  auditActionFilter = '';
  auditStartDate = '';
  auditEndDate = '';

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      if (params['role']) {
        this.selectedRole = params['role'];
      }
      this.loadAccountStats();
      this.loadAccounts();
    });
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
          this.errorMessage.set(err.error?.message || this.translationService.translate('admin.accountManagement.loadError'));
        }
      });
  }

  loadAccountStats(): void {
    this.isStatsLoading.set(true);
    this.accountService.getAdminAccountStats().subscribe({
      next: response => {
        this.accountStats.set(response.data);
        this.isStatsLoading.set(false);
      },
      error: () => {
        this.accountStats.set(null);
        this.isStatsLoading.set(false);
      }
    });
  }

  selectQuickFilter(role = '', status = ''): void {
    this.selectedRole = role;
    this.selectedStatus = status;
    this.loadAccounts(0);
  }

  openCreateAccountModal(): void {
    this.createFullName = '';
    this.createEmail = '';
    this.createTeacherEmailLocalPart = '';
    this.createTeacherEmailCustomized = false;
    this.createPhoneNumber = '';
    this.createPassword = '';
    this.createConfirmPassword = '';
    this.createDateOfBirth = '';
    this.createGender = 'OTHER';
    this.createRole = 'STUDENT';
    this.createStatus = 'ACTIVE';
    this.createTargetScore = null;
    this.createTeacherCode = '';
    this.createSpecialization = '';
    this.createToeicScore = null;
    this.createExperienceYears = null;
    this.createCertificateDetails = '';
    this.createAccountError.set(null);
    this.isCreateModalOpen.set(true);
  }

  setCreateRole(role: RoleType): void {
    this.createRole = role;
    if (role === 'TEACHER' && !this.createTeacherEmailCustomized) {
      this.fillTeacherEmailFromName();
    }
  }

  onCreateFullNameChange(): void {
    if (this.createRole === 'TEACHER' && !this.createTeacherEmailCustomized) {
      this.fillTeacherEmailFromName();
    }
  }

  onTeacherEmailPrefixChange(): void {
    this.createTeacherEmailCustomized = true;
  }

  fillTeacherEmailFromName(): void {
    this.createTeacherEmailLocalPart = this.createFullName
      .trim()
      .toLocaleLowerCase()
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
    this.createTeacherEmailCustomized = false;
  }

  getCreateEmailAddress(): string {
    return this.createRole === 'TEACHER'
      ? `${this.createTeacherEmailLocalPart.trim().toLowerCase()}@trektoeic.teacher`
      : this.createEmail.trim();
  }

  passwordsMatch(): boolean {
    return this.createPassword.length > 0 && this.createPassword === this.createConfirmPassword;
  }

  closeCreateAccountModal(): void {
    if (!this.isSubmittingCreate()) {
      this.isCreateModalOpen.set(false);
    }
  }

  submitCreateAccount(): void {
    if (this.isSubmittingCreate()) return;
    const payload: AdminCreateAccountRequest = {
      fullName: this.createFullName.trim(),
      email: this.getCreateEmailAddress(),
      phoneNumber: this.createPhoneNumber.trim(),
      password: this.createPassword,
      role: this.createRole,
      statusAccount: this.createStatus,
      gender: this.createGender,
      dateOfBirth: this.createDateOfBirth || null,
      targetScore: this.createRole === 'STUDENT' ? this.createTargetScore : null,
      teacherCode: this.createRole === 'TEACHER' ? this.createTeacherCode.trim() || null : null,
      specialization: this.createRole === 'TEACHER' ? this.createSpecialization.trim() || null : null,
      toeicScore: this.createRole === 'TEACHER' ? this.createToeicScore : null,
      experienceYears: this.createRole === 'TEACHER' ? this.createExperienceYears : null,
      certificateDetails: this.createRole === 'TEACHER' ? this.createCertificateDetails.trim() || null : null
    };

    this.isSubmittingCreate.set(true);
    this.createAccountError.set(null);
    this.accountService.createAdminAccount(payload).subscribe({
      next: response => {
        this.isSubmittingCreate.set(false);
        this.isCreateModalOpen.set(false);
        this.successMessage.set(this.translationService.translate('admin.accountManagement.createSuccess', {email: response.data.email}));
        this.loadAccounts(0);
        this.loadAccountStats();
      },
      error: error => {
        this.isSubmittingCreate.set(false);
        this.createAccountError.set(error.error?.message || this.translationService.translate('admin.accountManagement.createError'));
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
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.accountManagement.detailError'));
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
        this.successMessage.set(this.translationService.translate('admin.accountManagement.statusSuccess', {email: acc.email}));
        this.closeStatusModal();
        this.loadAccounts(this.currentPage());
        this.loadAccountStats();
      },
      error: err => {
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.accountManagement.statusError'));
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
        this.successMessage.set(this.translationService.translate('admin.accountManagement.roleSuccess', {
          email: acc.email,
          role: this.getRoleLabel(this.targetRole)
        }));
        this.closeRoleModal();
        this.loadAccounts(this.currentPage());
        this.loadAccountStats();
      },
      error: err => {
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.accountManagement.roleError'));
      }
    });
  }

  // ================= EDIT ACCOUNT (TK05 Extension) =================

  openEditModal(acc: AdminAccountItem): void {
    this.editAccountId = acc.id;
    this.editEmail = acc.email;
    this.editPhoneNumber = acc.phoneNumber;
    this.editNewPassword = '';
    this.editRole = acc.role;
    this.editStatus = acc.statusAccount;
    this.editFullName = acc.fullName;
    this.editGender = acc.gender || 'OTHER';
    this.editDateOfBirth = '';
    this.editAddress = '';
    this.editBio = '';
    this.editAvatarUrl = acc.avatarUrl || '';
    this.editTargetScore = null;
    this.editPlacementScore = null;
    this.editTeacherCode = '';
    this.editSpecialization = '';
    this.editToeicScore = null;
    this.editExperienceYears = null;
    this.editCertificateDetails = '';
    this.showNewPassword.set(false);
    this.clearAlerts();
    this.isEditModalOpen.set(true);

    this.accountService.getAdminAccountDetail(acc.id).subscribe({
      next: res => {
        const d = res.data;
        this.editEmail = d.email;
        this.editPhoneNumber = d.phoneNumber;
        this.editRole = d.role;
        this.editStatus = d.statusAccount;
        this.editFullName = d.fullName;
        this.editGender = d.gender || 'OTHER';
        this.editDateOfBirth = d.dateOfBirth || '';
        this.editAddress = d.address || '';
        this.editBio = d.bio || '';
        this.editAvatarUrl = d.avatarUrl || '';
        if (d.studentProfile) {
          this.editTargetScore = d.studentProfile.targetScore || null;
          this.editPlacementScore = d.studentProfile.placementScore || null;
        }
        if (d.teacherProfile) {
          this.editTeacherCode = d.teacherProfile.teacherCode || '';
          this.editSpecialization = d.teacherProfile.specialization || '';
          this.editToeicScore = d.teacherProfile.toeicScore || null;
          this.editExperienceYears = d.teacherProfile.experienceYears || null;
          this.editCertificateDetails = d.teacherProfile.certificateDetails || '';
        }
      },
      error: err => {
        console.error('Không thể nạp chi tiết bổ sung cho tài khoản:', err);
      }
    });
  }

  closeEditModal(): void {
    this.isEditModalOpen.set(false);
    this.showNewPassword.set(false);
  }

  toggleShowPassword(): void {
    this.showNewPassword.set(!this.showNewPassword());
  }

  generateRandomPassword(): void {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    this.editNewPassword = `TrekToeic@${randomSuffix}`;
    this.showNewPassword.set(true);
  }

  onAvatarFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    if (file.size > 5 * 1024 * 1024) {
      this.errorMessage.set(this.translationService.translate('admin.accountManagement.avatarSizeError'));
      input.value = '';
      return;
    }

    this.isUploadingAvatar.set(true);
    this.accountService.uploadAccountAvatarByAdmin(this.editAccountId, file).subscribe({
      next: res => {
        this.isUploadingAvatar.set(false);
        this.editAvatarUrl = res.data;
        this.successMessage.set(this.translationService.translate('admin.accountManagement.avatarSuccess'));
        input.value = '';
      },
      error: err => {
        this.isUploadingAvatar.set(false);
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.accountManagement.avatarError'));
        input.value = '';
      }
    });
  }

  removeAvatar(): void {
    this.editAvatarUrl = '';
  }

  submitEditAccount(): void {
    if (!this.editFullName || !this.editFullName.trim()) {
      this.errorMessage.set(this.translationService.translate('admin.accountManagement.fullNameRequired'));
      return;
    }
    if (!this.editEmail || !this.editEmail.trim()) {
      this.errorMessage.set(this.translationService.translate('admin.accountManagement.emailRequired'));
      return;
    }
    if (!this.editPhoneNumber || !this.editPhoneNumber.trim()) {
      this.errorMessage.set(this.translationService.translate('admin.accountManagement.phoneRequired'));
      return;
    }

    const payload: AdminUpdateAccountRequest = {
      email: this.editEmail.trim(),
      phoneNumber: this.editPhoneNumber.trim(),
      newPassword: this.editNewPassword ? this.editNewPassword.trim() : null,
      role: this.editRole,
      statusAccount: this.editStatus,
      fullName: this.editFullName.trim(),
      gender: this.editGender,
      dateOfBirth: this.editDateOfBirth || null,
      address: this.editAddress || null,
      bio: this.editBio || null,
      avatarUrl: this.editAvatarUrl || null,
      targetScore: this.editRole === 'STUDENT' ? this.editTargetScore : null,
      placementScore: this.editRole === 'STUDENT' ? this.editPlacementScore : null,
      teacherCode: this.editRole === 'TEACHER' ? this.editTeacherCode : null,
      specialization: this.editRole === 'TEACHER' ? this.editSpecialization : null,
      toeicScore: this.editRole === 'TEACHER' ? this.editToeicScore : null,
      experienceYears: this.editRole === 'TEACHER' ? this.editExperienceYears : null,
      certificateDetails: this.editRole === 'TEACHER' ? this.editCertificateDetails : null
    };

    this.isSubmittingEdit.set(true);
    this.accountService.updateAccountByAdmin(this.editAccountId, payload).subscribe({
      next: () => {
        this.isSubmittingEdit.set(false);
        this.successMessage.set(this.translationService.translate('admin.accountManagement.editSuccess', {
          id: this.editAccountId,
          email: payload.email
        }));
        this.closeEditModal();
        this.loadAccounts(this.currentPage());
        this.loadAccountStats();
      },
      error: err => {
        this.isSubmittingEdit.set(false);
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.accountManagement.editError'));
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
        return this.translationService.translate('admin.accountManagement.roleAdminLabel');
      case 'TEACHER':
        return this.translationService.translate('admin.accountManagement.roleTeacherLabel');
      case 'STUDENT':
        return this.translationService.translate('admin.accountManagement.roleStudentLabel');
      default:
        return this.translationService.translate('admin.accountManagement.roleUserLabel');
    }
  }

  getStatusLabel(status: AccountStatusType): string {
    switch (status) {
      case 'ACTIVE':
        return this.translationService.translate('admin.accountManagement.statusActiveLabel');
      case 'PENDING':
        return this.translationService.translate('admin.accountManagement.statusPendingLabel');
      case 'BANNED':
        return this.translationService.translate('admin.accountManagement.statusBannedLabel');
    }
  }

  getActionLabel(type: AuditActionType): string {
    switch (type) {
      case 'LOGIN_SUCCESS':
        return this.translationService.translate('account.actionLoginSuccess');
      case 'LOGIN_FAILED':
        return this.translationService.translate('account.actionLoginFailed');
      case 'CHANGE_PASSWORD':
        return this.translationService.translate('account.actionChangePassword');
      case 'UPDATE_PROFILE':
        return this.translationService.translate('account.actionUpdateProfile');
      case 'UPDATE_AVATAR':
        return this.translationService.translate('account.actionUpdateAvatar');
      case 'REVOKE_SESSION':
        return this.translationService.translate('account.actionRevokeSession');
      case 'UPDATE_NOTIFICATION_SETTING':
        return this.translationService.translate('account.actionUpdateNotification');
      case 'ADMIN_LOCK_ACCOUNT':
        return this.translationService.translate('account.actionAdminLockAccount');
      case 'ADMIN_UNLOCK_ACCOUNT':
        return this.translationService.translate('account.actionAdminUnlockAccount');
      case 'ADMIN_CHANGE_ROLE':
        return this.translationService.translate('account.actionAdminChangeRole');
      case 'ADMIN_CREATE_ACCOUNT':
        return this.translationService.translate('account.actionAdminCreateAccount');
      default:
        return type;
    }
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return date.toLocaleDateString(locale, {day: '2-digit', month: '2-digit', year: 'numeric'});
  }

  clearAlerts(): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
  }
}
