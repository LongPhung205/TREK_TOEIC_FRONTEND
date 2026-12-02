import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, RouterOutlet, TranslatePipe],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminLayoutComponent {
  // Admin navigation layout
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly userState = inject(UserStateService);
  readonly translationService = inject(TranslationService);

  readonly isLogoutConfirmOpen = signal<boolean>(false);

  toggleLang(): void {
    const nextLang = this.translationService.currentLang() === 'vi' ? 'en' : 'vi';
    this.translationService.setLanguage(nextLang);
  }

  openLogoutConfirm(): void {
    this.isLogoutConfirmOpen.set(true);
  }

  closeLogoutConfirm(): void {
    this.isLogoutConfirmOpen.set(false);
  }

  confirmLogout(): void {
    this.closeLogoutConfirm();
    this.authService.logout().subscribe({
      next: () => this.router.navigateByUrl('/auth/login', { replaceUrl: true }),
      error: () => this.router.navigateByUrl('/auth/login', { replaceUrl: true })
    });
  }
}

