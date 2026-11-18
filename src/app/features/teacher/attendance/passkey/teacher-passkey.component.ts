import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TeacherAttendanceApiService, WebAuthnCredentialItem } from '../services/teacher-attendance-api.service';
import { WebAuthnBrowserService } from '../services/webauthn-browser.service';

@Component({
  selector: 'app-teacher-passkey',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './teacher-passkey.component.html',
  styleUrls: ['./teacher-passkey.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherPasskeyComponent implements OnInit {

  private readonly apiService = inject(TeacherAttendanceApiService);
  private readonly webAuthnBrowser = inject(WebAuthnBrowserService);

  readonly isLoading = signal<boolean>(true);
  readonly isCreating = signal<boolean>(false);
  readonly credentials = signal<WebAuthnCredentialItem[]>([]);
  readonly deviceNickname = signal<string>('');
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.loadCredentials();
  }

  loadCredentials(): void {
    this.isLoading.set(true);
    this.apiService.getOwnCredentials().subscribe({
      next: res => {
        const items = (res.data || []).map(item => ({
          ...item,
          isActive: item.isActive !== undefined ? item.isActive : ((item as any).active ?? true)
        }));
        this.credentials.set(items);
        this.isLoading.set(false);
      },
      error: err => {
        this.errorMessage.set(err?.error?.message || 'Không thể tải danh sách Passkey');
        this.isLoading.set(false);
      }
    });
  }

  async handleRegisterPasskey(): Promise<void> {
    this.clearAlerts();
    const nickname = this.deviceNickname().trim();
    if (!nickname) {
      this.errorMessage.set('Vui lòng nhập tên gợi nhớ cho thiết bị (VD: Laptop HP của tôi)');
      return;
    }

    if (this.credentials().length >= 3) {
      this.errorMessage.set('Bạn đã đạt giới hạn tối đa 3 thiết bị Passkey. Vui lòng hủy bớt thiết bị cũ trước khi thêm mới.');
      return;
    }

    this.isCreating.set(true);
    try {
      // 1. Get Creation options from backend (Yubico Server)
      const optionsRes = await this.apiService.startRegistration(nickname).toPromise();
      if (!optionsRes?.data) {
        throw new Error('Không thể khởi tạo yêu cầu đăng ký Passkey từ máy chủ');
      }

      // 2. Browser native WebAuthn create dialog (PIN/Biometric)
      const credentialJson = await this.webAuthnBrowser.createPasskey(optionsRes.data);

      // 3. Send Attestation response to backend
      const finishRes = await this.apiService.finishRegistration(nickname, credentialJson).toPromise();

      this.successMessage.set(`Đăng ký thiết bị Passkey "${finishRes?.data?.credentialNickname}" thành công!`);
      this.deviceNickname.set('');
      this.loadCredentials();
    } catch (err: any) {
      let msg = err?.error?.message || err?.message || 'Đăng ký Passkey thất bại hoặc bị hủy.';
      if (err?.name === 'NotAllowedError') {
        msg = 'Thao tác đăng ký Passkey bị hủy hoặc quá thời gian chờ trên thiết bị.';
      }
      this.errorMessage.set(msg);
    } finally {
      this.isCreating.set(false);
    }
  }

  handleRevoke(item: WebAuthnCredentialItem): void {
    if (!confirm(`Bạn có chắc chắn muốn hủy liên kết Passkey "${item.credentialNickname}"? Sau khi hủy, thiết bị này không thể dùng để điểm danh.`)) {
      return;
    }

    this.apiService.revokeOwnCredential(item.id).subscribe({
      next: () => {
        this.successMessage.set(`Đã hủy liên kết thiết bị "${item.credentialNickname}" thành công.`);
        this.loadCredentials();
      },
      error: err => {
        this.errorMessage.set(err?.error?.message || 'Không thể hủy liên kết thiết bị');
      }
    });
  }

  clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
