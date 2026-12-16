import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

/** Only allow the OTP screen after registration has started in this browser session. */
export const pendingOtpGuard: CanActivateFn = () => {
  const router = inject(Router);
  const pendingEmail = sessionStorage.getItem('pending_verify_email')?.trim();

  return pendingEmail ? true : router.createUrlTree(['/auth/register']);
};
