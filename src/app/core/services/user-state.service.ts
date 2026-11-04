import { Injectable, computed, signal } from '@angular/core';
import { RoleType, UserInfo } from '../models/auth.model';

@Injectable({
  providedIn: 'root'
})
export class UserStateService {
  private readonly USER_INFO_KEY = 'trek_user_info';

  readonly currentUser = signal<UserInfo | null>(this.getInitialUser());
  readonly isAuthenticated = computed(() => !!this.currentUser());
  readonly userRole = computed<RoleType | undefined>(() => this.currentUser()?.role);
  readonly userFullName = computed(() => this.currentUser()?.fullName ?? '');

  setUser(user: UserInfo | null): void {
    this.currentUser.set(user);
    if (user) {
      localStorage.setItem(this.USER_INFO_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(this.USER_INFO_KEY);
    }
  }

  clearUser(): void {
    this.currentUser.set(null);
    localStorage.removeItem(this.USER_INFO_KEY);
  }

  private getInitialUser(): UserInfo | null {
    try {
      const stored = localStorage.getItem(this.USER_INFO_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  }
}

