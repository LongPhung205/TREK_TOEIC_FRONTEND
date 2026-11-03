import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { TokenService } from '../services/token.service';
import { UserStateService } from '../services/user-state.service';

/**
 * Functional guard preventing authenticated users from accessing guest pages (login, register, forgot-password).
 */
export const guestGuard: CanActivateFn = () => {
  const tokenService = inject(TokenService);
  const userStateService = inject(UserStateService);
  const router = inject(Router);

  if (tokenService.hasToken() && userStateService.isAuthenticated()) {
    router.navigate(['/']);
    return false;
  }

  return true;
};

