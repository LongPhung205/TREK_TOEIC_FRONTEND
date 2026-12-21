import {ChangeDetectionStrategy, Component, HostListener, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {Router, RouterLink, RouterLinkActive} from '@angular/router';
import {UserStateService} from '../../../core/services/user-state.service';
import {AuthService} from '../../../core/services/auth.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {LanguageSwitcherComponent} from '../language-switcher/language-switcher.component';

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

  readonly isDropdownOpen = signal<boolean>(false);
  readonly isMobileMenuOpen = signal<boolean>(false);
  readonly failedAvatarUrl = signal<string | null>(null);
  readonly isLogoutConfirmOpen = signal<boolean>(false);
  readonly isLogoutPending = signal<boolean>(false);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isLogoutConfirmOpen() && !this.isLogoutPending()) {
      this.cancelLogout();
    }
  }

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
    this.isLogoutConfirmOpen.set(true);
  }

  cancelLogout(): void {
    if (this.isLogoutPending()) return;
    this.isLogoutConfirmOpen.set(false);
  }

  confirmLogout(): void {
    if (this.isLogoutPending()) return;

    this.isLogoutPending.set(true);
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
