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
        this.credentials.set(res.data || []);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'Không thể tải danh sách khóa Passkey');
        this.isLoading.set(false);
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
