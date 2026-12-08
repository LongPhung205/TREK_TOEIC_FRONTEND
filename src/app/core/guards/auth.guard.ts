import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { TokenService } from '../services/token.service';
import { UserStateService } from '../services/user-state.service';
import { AuthService } from '../services/auth.service';
import { catchError, map, of } from 'rxjs';

/**
 * Functional guard restricting access to authenticated users only.
 */
export const authGuard: CanActivateFn = (route, state) => {
  const tokenService = inject(TokenService);
  const userStateService = inject(UserStateService);
  const authService = inject(AuthService);
  const router = inject(Router);

  const loginUrl = router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });

  return authService.getMe().pipe(
    map(response => {
      tokenService.clearTokens();
      userStateService.setUser(response.data);
      const expectedRoles = route.data?.['roles'] as string[] | undefined;
      if (expectedRoles && expectedRoles.length > 0) {
        const currentRole = userStateService.userRole();
        if (!currentRole || !expectedRoles.includes(currentRole)) {
          return router.createUrlTree(['/']);
        }
      }
      return true;
    }),
    catchError(() => {
      tokenService.clearTokens();
      userStateService.clearUser();
      return of(loginUrl);
    })
  );
};

