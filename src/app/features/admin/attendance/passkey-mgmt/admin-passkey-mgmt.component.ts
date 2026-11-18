import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminAttendanceApiService } from '../services/admin-attendance-api.service';
import { WebAuthnCredentialItem } from '../../../teacher/attendance/services/teacher-attendance-api.service';

@Component({
  selector: 'app-admin-passkey-mgmt',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-passkey-mgmt.component.html',
  styleUrls: ['./admin-passkey-mgmt.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminPasskeyMgmtComponent implements OnInit {

  private readonly apiService = inject(AdminAttendanceApiService);

  readonly isLoading = signal<boolean>(true);
  readonly isActionInProgress = signal<boolean>(false);
  readonly credentials = signal<WebAuthnCredentialItem[]>([]);
  readonly searchQuery = signal<string>('');

  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Edit Modal State
  readonly selectedCredential = signal<WebAuthnCredentialItem | null>(null);
  readonly editNickname = signal<string>('');
  readonly editIsActive = signal<boolean>(true);
  readonly isEditModalOpen = signal<boolean>(false);

  // Filtered list
  readonly filteredCredentials = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.credentials();
    return this.credentials().filter(c =>
      c.teacherName?.toLowerCase().includes(q) ||
      c.teacherEmail?.toLowerCase().includes(q) ||
      c.credentialNickname?.toLowerCase().includes(q)
    );
  });

  // Summary counts
  readonly totalCredentials = computed(() => this.credentials().length);
  readonly activeCredentials = computed(() => this.credentials().filter(c => c.isActive).length);
  readonly lockedCredentials = computed(() => this.credentials().filter(c => !c.isActive).length);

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
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'Không thể tải danh sách khóa Passkey');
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
      this.errorMessage.set('Vui lòng nhập tên nhận diện thiết bị');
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
        this.successMessage.set(`Cập nhật thông tin và trạng thái khóa Passkey "${nickname}" thành công`);
        this.loadCredentials();
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err) => {
        this.isActionInProgress.set(false);
        this.errorMessage.set(err?.error?.message || 'Không thể cập nhật khóa Passkey');
      }
    });
  }

  handleToggleLock(cred: WebAuthnCredentialItem): void {
    this.clearAlerts();
    this.isActionInProgress.set(true);

    this.apiService.toggleLockPasskey(cred.id).subscribe({
      next: () => {
        this.isActionInProgress.set(false);
        const actionLabel = cred.isActive ? 'Khóa tạm thời' : 'Mở khóa';
        this.successMessage.set(`${actionLabel} khóa Passkey "${cred.credentialNickname}" thành công`);
        this.loadCredentials();
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err) => {
        this.isActionInProgress.set(false);
        this.errorMessage.set(err?.error?.message || 'Không thể thay đổi trạng thái khóa');
      }
    });
  }

  handleRevoke(cred: WebAuthnCredentialItem): void {
    const confirmed = window.confirm(
      `CẢNH BÁO: Bạn có chắc chắn muốn THU HỒI VĨNH VIỄN khóa Passkey "${cred.credentialNickname}" của giảng viên ${cred.teacherName}?\nThao tác này không thể hoàn tác.`
    );
    if (!confirmed) return;

    this.clearAlerts();
    this.isActionInProgress.set(true);

    this.apiService.revokePasskey(cred.id).subscribe({
      next: () => {
        this.isActionInProgress.set(false);
        this.successMessage.set(`Đã thu hồi vĩnh viễn khóa Passkey "${cred.credentialNickname}"`);
        this.loadCredentials();
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err) => {
        this.isActionInProgress.set(false);
        this.errorMessage.set(err?.error?.message || 'Không thể thu hồi khóa Passkey');
      }
    });
  }

  private clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
