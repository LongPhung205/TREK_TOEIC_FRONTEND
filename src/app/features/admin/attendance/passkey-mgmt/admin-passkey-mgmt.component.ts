import {ChangeDetectionStrategy, Component, OnInit, inject, signal, computed} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TranslatePipe} from '../../../../core/pipes/translate.pipe';
import {FormsModule} from '@angular/forms';
import {AdminAttendanceApiService} from '../services/admin-attendance-api.service';
import {WebAuthnCredentialItem} from '../../../teacher/attendance/services/teacher-attendance-api.service';
import {TranslationService} from '../../../../core/services/translation.service';

import { AdminPageHeaderComponent } from '../../../../shared/components/admin-page-header/admin-page-header.component';
import { AdminPageTemplateComponent } from '../../../../shared/components/admin-page-template/admin-page-template.component';
import { AdminStatItem, AdminStatsSectionComponent } from '../../../../shared/components/admin-stats-section/admin-stats-section.component';

@Component({
  selector: 'app-admin-passkey-mgmt',
  standalone: true,
  imports: [AdminPageHeaderComponent, AdminPageTemplateComponent, AdminStatsSectionComponent, CommonModule, FormsModule, TranslatePipe],
  templateUrl: './admin-passkey-mgmt.component.html',
  styleUrls: ['./admin-passkey-mgmt.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminPasskeyMgmtComponent implements OnInit {

  private readonly apiService = inject(AdminAttendanceApiService);
  private readonly translationService = inject(TranslationService);

  readonly isLoading = signal<boolean>(true);
  readonly isActionInProgress = signal<boolean>(false);
  readonly credentials = signal<WebAuthnCredentialItem[]>([]);
  readonly searchQuery = signal<string>('');
  readonly selectedTeacherId = signal<string>('');
  readonly selectedStatus = signal<'ALL' | 'ACTIVE' | 'UNUSED' | 'DISABLED'>('ALL');
  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(6);
  readonly copiedCredentialId = signal<string | null>(null);

  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Edit Modal State
  readonly selectedCredential = signal<WebAuthnCredentialItem | null>(null);
  readonly editNickname = signal<string>('');
  readonly editIsActive = signal<boolean>(true);
  readonly isEditModalOpen = signal<boolean>(false);

  // Filtered list
  readonly teacherOptions = computed(() => {
    const teachers = new Map<number, { id: number; name: string; email: string }>();
    this.credentials().forEach(credential => teachers.set(credential.teacherId, {
      id: credential.teacherId,
      name: credential.teacherName,
      email: credential.teacherEmail
    }));
    return Array.from(teachers.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  });

  readonly filteredCredentials = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    return this.credentials().filter(c =>
      (!q || c.teacherName?.toLowerCase().includes(q) ||
        c.teacherEmail?.toLowerCase().includes(q) ||
        c.credentialNickname?.toLowerCase().includes(q) ||
        c.credentialId?.toLowerCase().includes(q)) &&
      (!this.selectedTeacherId() || String(c.teacherId) === this.selectedTeacherId()) &&
      (this.selectedStatus() === 'ALL' ||
        (this.selectedStatus() === 'ACTIVE' && c.isActive && !!c.lastUsedAt) ||
        (this.selectedStatus() === 'UNUSED' && c.isActive && !c.lastUsedAt) ||
        (this.selectedStatus() === 'DISABLED' && !c.isActive))
    );
  });

  readonly pagedCredentials = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredCredentials().slice(start, start + this.pageSize());
  });
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredCredentials().length / this.pageSize())));
  readonly pageNumbers = computed(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    if (total <= 7) return Array.from({length: total}, (_, index) => index + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, -1, total];
    if (current >= total - 3) return [1, -1, total - 4, total - 3, total - 2, total - 1, total];
    return [1, -1, current - 1, current, current + 1, -1, total];
  });
  readonly pageStart = computed(() => this.filteredCredentials().length === 0 ? 0 : (this.currentPage() - 1) * this.pageSize() + 1);
  readonly pageEnd = computed(() => Math.min(this.currentPage() * this.pageSize(), this.filteredCredentials().length));

  // Summary counts
  readonly totalCredentials = computed(() => this.credentials().length);
  readonly activeCredentials = computed(() => this.credentials().filter(c => c.isActive && !!c.lastUsedAt).length);
  readonly unusedCredentials = computed(() => this.credentials().filter(c => c.isActive && !c.lastUsedAt).length);
  readonly disabledCredentials = computed(() => this.credentials().filter(c => !c.isActive).length);
  readonly summaryItems = computed<AdminStatItem[]>(() => [
    {labelKey: 'admin.passkeyManagement.total', value: this.totalCredentials(), icon: 'shield', tone: 'primary'},
    {labelKey: 'admin.passkeyManagement.active', value: this.activeCredentials(), icon: 'check', tone: 'success'},
    {labelKey: 'admin.passkeyManagement.unused', value: this.unusedCredentials(), icon: 'clock', tone: 'info'},
    {labelKey: 'admin.passkeyManagement.disabled', value: this.disabledCredentials(), icon: 'warning', tone: 'warning'}
  ]);
  readonly activeRate = computed(() => this.totalCredentials() === 0
    ? 0
    : Math.round(this.activeCredentials() / this.totalCredentials() * 100));

  onFilterChange(): void {
    this.currentPage.set(1);
  }

  setPage(page: number): void {
    this.currentPage.set(Math.min(Math.max(page, 1), this.totalPages()));
  }

  getDeviceIcon(nickname: string): string {
    const name = nickname.toLowerCase();
    if (/iphone|ipad|android|samsung|phone|mobile/.test(name)) return 'smartphone';
    if (/yubi|security key|usb/.test(name)) return 'key_vertical';
    return 'laptop_mac';
  }

  getTransportIcon(transport: string): string {
    const value = transport.toLowerCase();
    if (value.includes('usb')) return 'usb';
    if (value.includes('nfc')) return 'contactless';
    if (value.includes('bluetooth')) return 'bluetooth';
    return 'verified_user';
  }

  async copyCredentialId(credentialId: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(credentialId);
      this.copiedCredentialId.set(credentialId);
      window.setTimeout(() => {
        if (this.copiedCredentialId() === credentialId) this.copiedCredentialId.set(null);
      }, 1800);
    } catch {
      this.errorMessage.set(this.translationService.translate('admin.passkeyManagement.copyError'));
    }
  }

  ngOnInit(): void {
    this.loadCredentials();
  }

  loadCredentials(): void {
    this.isLoading.set(true);
    this.apiService.getAllPasskeys().subscribe({
      next: (res) => {
        const items = (res.data || []).map((c) => ({
          ...c,
          isActive: c.isActive !== undefined ? c.isActive : ((c as any).active ?? true)
        }));
        this.credentials.set(items);
        this.currentPage.set(1);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.passkeyManagement.loadError'));
        this.isLoading.set(false);
      }
    });
  }

  openEditModal(cred: WebAuthnCredentialItem): void {
    this.clearAlerts();
    this.selectedCredential.set(cred);
    this.editNickname.set(cred.credentialNickname || '');
    this.editIsActive.set(cred.isActive ?? true);
    this.isEditModalOpen.set(true);
  }

  closeEditModal(): void {
    this.isEditModalOpen.set(false);
    this.selectedCredential.set(null);
  }

  handleSaveEdit(): void {
    const cred = this.selectedCredential();
    if (!cred) return;

    const nickname = this.editNickname().trim();
    if (!nickname) {
      this.errorMessage.set(this.translationService.translate('admin.passkeyManagement.nicknameRequired'));
      return;
    }

    this.clearAlerts();
    this.isActionInProgress.set(true);

    this.apiService.updatePasskey(cred.id, {
      credentialNickname: nickname,
      isActive: this.editIsActive()
    }).subscribe({
      next: () => {
        this.isActionInProgress.set(false);
        this.closeEditModal();
        this.successMessage.set(this.translationService.translate('admin.passkeyManagement.updateSuccess', {nickname}));
        this.loadCredentials();
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err) => {
        this.isActionInProgress.set(false);
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.passkeyManagement.updateError'));
      }
    });
  }

  handleToggleLock(cred: WebAuthnCredentialItem): void {
    this.clearAlerts();
    this.isActionInProgress.set(true);

    this.apiService.toggleLockPasskey(cred.id).subscribe({
      next: () => {
        this.isActionInProgress.set(false);
        const key = cred.isActive ? 'lockSuccess' : 'unlockSuccess';
        this.successMessage.set(this.translationService.translate('admin.passkeyManagement.' + key, {nickname: cred.credentialNickname}));
        this.loadCredentials();
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err) => {
        this.isActionInProgress.set(false);
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.passkeyManagement.toggleError'));
      }
    });
  }

  handleRevoke(cred: WebAuthnCredentialItem): void {
    const confirmed = window.confirm(this.translationService.translate('admin.passkeyManagement.revokeConfirm', {
      nickname: cred.credentialNickname,
      teacher: cred.teacherName
    }));
    if (!confirmed) return;

    this.clearAlerts();
    this.isActionInProgress.set(true);

    this.apiService.revokePasskey(cred.id).subscribe({
      next: () => {
        this.isActionInProgress.set(false);
        this.successMessage.set(this.translationService.translate('admin.passkeyManagement.revokeSuccess', {nickname: cred.credentialNickname}));
        this.loadCredentials();
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err) => {
        this.isActionInProgress.set(false);
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.passkeyManagement.revokeError'));
      }
    });
  }

  private clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
