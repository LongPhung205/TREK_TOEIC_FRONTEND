import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';

let isRefreshing = false;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);

/**
 * Functional HTTP Interceptor following the jwt-spring-angular skill pattern:
 * 1. Sends API requests with the HttpOnly authentication cookies.
 * 2. Injects 'Accept-Language' header for backend internationalization (i18n).
 * 3. Catches HTTP 401 Unauthorized errors and performs thread-safe silent refresh.
 * 4. Prevents race conditions using BehaviorSubject queue.
 * 5. Bypasses refresh loop on login, refresh-token, and logout endpoints.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);

  const currentLang = localStorage.getItem('trek_lang') || 'vi';
  const isApiRequest = req.url.startsWith(environment.apiUrl);
  const xsrfToken = isApiRequest && !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())
    ? readCookie('XSRF-TOKEN')
    : null;
  const apiHeaders: Record<string, string> = { 'Accept-Language': currentLang };
  if (xsrfToken) apiHeaders['X-XSRF-TOKEN'] = xsrfToken;
  const authReq = isApiRequest
    ? req.clone({
        withCredentials: true,
        setHeaders: apiHeaders
      })
    : req;

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      // Bypass refresh loop
      if (
        req.url.includes('/auth/login') ||
        req.url.includes('/auth/refresh-token') ||
        req.url.includes('/auth/logout')
      ) {
        return throwError(() => error);
      }

      if (error.status === 401) {
        if (!isRefreshing) {
          isRefreshing = true;
          refreshTokenSubject.next(null);

          return authService.refreshToken().pipe(
            switchMap(() => {
              isRefreshing = false;
              refreshTokenSubject.next('cookie-session-refreshed');

              return next(
                authReq.clone({ withCredentials: true })
              );
            }),
            catchError(refreshError => {
              isRefreshing = false;
              refreshTokenSubject.next(null);
              authService.logout().subscribe();
              return throwError(() => refreshError);
            })
          );
        } else {
          return refreshTokenSubject.pipe(
            filter((token): token is string => token !== null),
            take(1),
            switchMap(() => next(authReq.clone({ withCredentials: true })))
          );
        }
      }

      return throwError(() => error);
    })
  );
};

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  const value = document.cookie.split(';').map(cookie => cookie.trim()).find(cookie => cookie.startsWith(prefix));
  return value ? decodeURIComponent(value.slice(prefix.length)) : null;
}
