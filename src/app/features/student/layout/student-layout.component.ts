import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-student-layout', standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, RouterOutlet, TranslatePipe],
  templateUrl: './student-layout.component.html', styleUrl: './student-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentLayoutComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly userState = inject(UserStateService);
  readonly i18n = inject(TranslationService);
  readonly logoutConfirm = signal(false);
  readonly failedAvatarUrl = signal<string | null>(null);

  isAvatarBroken(url?: string | null): boolean {
    return !!url && this.failedAvatarUrl() === url;
  }

  onAvatarError(url?: string | null): void {
    if (url) this.failedAvatarUrl.set(url);
  }

  toggleLanguage(): void { this.i18n.setLanguage(this.i18n.currentLang() === 'vi' ? 'en' : 'vi'); }
  logout(): void {
    this.logoutConfirm.set(false);
    this.auth.logout().subscribe({ next: () => this.router.navigateByUrl('/auth/login'), error: () => this.router.navigateByUrl('/auth/login') });
  }
}
