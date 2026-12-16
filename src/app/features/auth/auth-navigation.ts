import {Router} from '@angular/router';
import {RoleType} from '../../core/models/auth.model';

export function safeInternalRedirect(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  if ([...value].some((character) => {
    const code = character.charCodeAt(0);
    return code < 0x20 || (code >= 0x7f && code <= 0x9f);
  })) return null;
  try {
    const target = new URL(value, window.location.origin);
    if (target.origin !== window.location.origin) return null;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return null;
  }
}

export function navigateForRole(router: Router, role: RoleType | undefined, redirect: string | null): void {
  if (redirect) {
    void router.navigateByUrl(redirect);
    return;
  }
  const rolePath: Record<RoleType, string> = {
    USER: '/',
    STUDENT: '/student',
    TEACHER: '/teacher',
    ADMIN: '/admin'
  };
  void router.navigateByUrl(rolePath[role ?? 'USER']);
}
