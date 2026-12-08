import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserStateService } from '../services/user-state.service';

/**
 * Functional guard preventing authenticated users from accessing guest pages (login, register, forgot-password).
 */
export const guestGuard: CanActivateFn = () => {
  const userStateService = inject(UserStateService);
  const router = inject(Router);

  if (userStateService.isAuthenticated()) {
    router.navigate(['/']);
    return false;
  }

  return true;
};

