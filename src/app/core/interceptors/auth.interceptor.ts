import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { CsrfTokenService } from '../services/csrf-token.service';

let isRefreshing = false;
const refreshResultSubject = new BehaviorSubject<boolean | null>(null);

/** Sends auth cookies, adds CSRF protection, and refreshes expired access cookies once per request burst. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const csrfTokenService = inject(CsrfTokenService);
  const currentLang = localStorage.getItem('trek_lang') || 'vi';
  const isApiRequest = req.url.startsWith(environment.apiUrl);

  if (!isApiRequest) return next(req);

  const apiRequest = req.clone({
    withCredentials: true,
    setHeaders: { 'Accept-Language': currentLang }
  });
  const unsafeMethod = !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(req.method.toUpperCase());

  const dispatch = () => {
    if (!unsafeMethod || req.url.endsWith('/auth/csrf')) return next(apiRequest);
    return csrfTokenService.getToken().pipe(
      switchMap(token => {
        const requestWithCsrf = apiRequest.clone({ setHeaders: { 'X-XSRF-TOKEN': token } });
        return next(requestWithCsrf);
      })
    );
  };

  const dispatchWithCsrfRetry = () => dispatch().pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 403 || error.headers.get('X-CSRF-ERROR') !== 'invalid-token') {
        return throwError(() => error);
      }

      // The CSRF cookie may have rotated while this SPA was open. Fetch the current
      // cookie token and retry once; authorization 403 responses are never retried.
      csrfTokenService.clear();
      return dispatch();
    })
  );

  return dispatchWithCsrfRetry().pipe(
    catchError((error: HttpErrorResponse) => {
      const bypassRefresh = [
        '/auth/login', '/auth/refresh-token', '/auth/logout', '/auth/csrf'
      ].some(path => req.url.includes(path));
      if (bypassRefresh || error.status !== 401) return throwError(() => error);

      if (!isRefreshing) {
        isRefreshing = true;
        refreshResultSubject.next(null);
        return authService.refreshToken().pipe(
          catchError(refreshError => {
            isRefreshing = false;
            refreshResultSubject.next(false);
            authService.logout().subscribe();
            return throwError(() => refreshError);
          }),
          switchMap(() => {
            isRefreshing = false;
            refreshResultSubject.next(true);
            csrfTokenService.clear();
            return dispatchWithCsrfRetry();
          })
        );
      }

      return refreshResultSubject.pipe(
        filter((refreshed): refreshed is boolean => refreshed !== null),
        take(1),
        switchMap(refreshed => {
          if (!refreshed) return throwError(() => error);
          csrfTokenService.clear();
          return dispatchWithCsrfRetry();
        })
      );
    })
  );
};
