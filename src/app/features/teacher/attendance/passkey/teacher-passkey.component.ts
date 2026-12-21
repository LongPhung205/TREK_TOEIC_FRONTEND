import {ChangeDetectionStrategy, Component, OnInit, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {TeacherAttendanceApiService, WebAuthnCredentialItem} from '../services/teacher-attendance-api.service';
import {WebAuthnBrowserService} from '../services/webauthn-browser.service';
import {TranslatePipe} from '../../../../core/pipes/translate.pipe';
import {TranslationService} from '../../../../core/services/translation.service';
import {AdminPageHeaderComponent} from '../../../../shared/components/admin-page-header/admin-page-header.component';
import {AdminPageTemplateComponent} from '../../../../shared/components/admin-page-template/admin-page-template.component';

@Component({
  selector: 'app-teacher-passkey',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe, AdminPageHeaderComponent, AdminPageTemplateComponent],
  templateUrl: './teacher-passkey.component.html',
  styleUrls: ['./teacher-passkey.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherPasskeyComponent implements OnInit {
  private readonly apiService = inject(TeacherAttendanceApiService);
  private readonly webAuthnBrowser = inject(WebAuthnBrowserService);
  private readonly translationService = inject(TranslationService);

  readonly isLoading = signal<boolean>(true);
  readonly isCreating = signal<boolean>(false);
  readonly credentials = signal<WebAuthnCredentialItem[]>([]);
  readonly deviceNickname = signal<string>('');
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly activeCredentialCount = () => this.credentials().filter(item => item.isActive).length;
  readonly latestUsedAt = () => this.credentials()
    .map(item => item.lastUsedAt)
    .filter((value): value is string => !!value)
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

  focusRegistration(): void {
    document.getElementById('nickname')?.focus();
    document.getElementById('register-passkey')?.scrollIntoView({behavior: 'smooth', block: 'center'});
  }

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
        this.errorMessage.set(err?.error?.message || this.translationService.translate('teacher.passkey.loadError'));
        this.isLoading.set(false);
      }
    });
  }

  async handleRegisterPasskey(): Promise<void> {
    this.clearAlerts();
    const nickname = this.deviceNickname().trim();
    if (!nickname) {
      this.errorMessage.set(this.translationService.translate('teacher.passkey.nicknameRequired'));
      return;
    }
    if (this.credentials().length >= 3) {
      this.errorMessage.set(this.translationService.translate('teacher.passkey.limitReached'));
      return;
    }

    this.isCreating.set(true);
    try {
      const optionsRes = await this.apiService.startRegistration(nickname).toPromise();
      if (!optionsRes?.data) throw new Error(this.translationService.translate('teacher.passkey.registrationInitError'));
      const credentialJson = await this.webAuthnBrowser.createPasskey(optionsRes.data);
      const finishRes = await this.apiService.finishRegistration(nickname, credentialJson).toPromise();
      this.successMessage.set(this.translationService.translate('teacher.passkey.registrationSuccess', {
        name: finishRes?.data?.credentialNickname || nickname
      }));
      this.deviceNickname.set('');
      this.loadCredentials();
    } catch (err: any) {
      let message = err?.error?.message || err?.message || this.translationService.translate('teacher.passkey.registrationFailure');
      if (err?.name === 'NotAllowedError') {
        message = this.translationService.translate('teacher.passkey.registrationCancelled');
      }
      this.errorMessage.set(message);
    } finally {
      this.isCreating.set(false);
    }
  }

  handleRevoke(item: WebAuthnCredentialItem): void {
    const prompt = this.translationService.translate('teacher.passkey.revokeConfirm', {name: item.credentialNickname});
    if (!confirm(prompt)) return;

    this.apiService.revokeOwnCredential(item.id).subscribe({
      next: () => {
        this.successMessage.set(this.translationService.translate('teacher.passkey.revokeSuccess', {name: item.credentialNickname}));
        this.loadCredentials();
      },
      error: err => this.errorMessage.set(err?.error?.message || this.translationService.translate('teacher.passkey.revokeError'))
    });
  }

  clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
