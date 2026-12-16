import {ChangeDetectionStrategy, Component, HostListener, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {Router, RouterLink, RouterLinkActive} from '@angular/router';
import {UserStateService} from '../../../core/services/user-state.service';
import {AuthService} from '../../../core/services/auth.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {LanguageSwitcherComponent} from '../language-switcher/language-switcher.component';
import {TranslationService} from '../../../core/services/translation.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, TranslatePipe, LanguageSwitcherComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderComponent {
  readonly userState = inject(UserStateService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly translationService = inject(TranslationService);

  readonly isDropdownOpen = signal<boolean>(false);
  readonly isMobileMenuOpen = signal<boolean>(false);
  readonly failedAvatarUrl = signal<string | null>(null);

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.user-menu-wrapper')) {
      this.isDropdownOpen.set(false);
    }
    if (!target.closest('.navbar')) {
      this.isMobileMenuOpen.set(false);
    }
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (this.isDropdownOpen()) {
      this.isDropdownOpen.set(false);
    }
  }

  toggleDropdown(event?: Event): void {
    event?.stopPropagation();
    this.isDropdownOpen.update(v => !v);
  }

  closeDropdown(): void {
    this.isDropdownOpen.set(false);
  }

  toggleMobileMenu(): void {
    this.isMobileMenuOpen.update(v => !v);
  }

  closeMobileMenu(): void {
    this.isMobileMenuOpen.set(false);
  }

  isAvatarBroken(url?: string | null): boolean {
    return !!url && this.failedAvatarUrl() === url;
  }

  onAvatarError(url?: string | null): void {
    if (url) this.failedAvatarUrl.set(url);
  }

  onLogout(): void {
    if (!window.confirm(this.translationService.translate('admin.logoutModalDesc'))) return;
    this.closeDropdown();
    this.closeMobileMenu();
    this.authService.logout().subscribe({
      next: () => this.router.navigateByUrl('/auth/login', {replaceUrl: true}),
      error: () => this.router.navigateByUrl('/auth/login', {replaceUrl: true})
    });
  }

  getRoleLabel(role?: string): string {
    switch (role) {
      case 'ADMIN':
        return 'Quản trị viên';
      case 'TEACHER':
        return 'Giảng viên';
      case 'STUDENT':
        return 'Học viên';
      case 'USER':
        return 'Người dùng';
      default:
        return 'Thành viên';
    }
  }
}
