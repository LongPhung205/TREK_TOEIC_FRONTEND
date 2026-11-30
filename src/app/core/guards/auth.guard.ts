import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { TokenService } from '../services/token.service';
import { UserStateService } from '../services/user-state.service';

/**
 * Functional guard restricting access to authenticated users only.
 */
export const authGuard: CanActivateFn = (route, state) => {
  const tokenService = inject(TokenService);
  const userStateService = inject(UserStateService);
  const router = inject(Router);

  if (tokenService.hasToken() && userStateService.isAuthenticated()) {
    // Role-based authorization if route defines expected roles
    const expectedRoles = route.data?.['roles'] as string[] | undefined;
    if (expectedRoles && expectedRoles.length > 0) {
      const currentRole = userStateService.userRole();
      if (!currentRole || !expectedRoles.includes(currentRole)) {
        router.navigate(['/']);
        return false;
      }
    }
    return true;
  }

  // Not authenticated -> redirect to login with returnUrl
  router.navigate(['/auth/login'], { queryParams: { returnUrl: state.url } });
  return false;
};

