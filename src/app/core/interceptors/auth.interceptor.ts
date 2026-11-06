import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { TokenService } from '../services/token.service';
import { TranslationService } from '../services/translation.service';

let isRefreshing = false;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);

/**
 * Functional HTTP Interceptor following the jwt-spring-angular skill pattern:
 * 1. Attaches Bearer Access Token to outgoing API requests.
 * 2. Injects 'Accept-Language' header for backend internationalization (i18n).
 * 3. Catches HTTP 401 Unauthorized errors and performs thread-safe silent refresh.
 * 4. Prevents race conditions using BehaviorSubject queue.
 * 5. Bypasses refresh loop on login, refresh-token, and logout endpoints.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const tokenService = inject(TokenService);
  const authService = inject(AuthService);
  const translationService = inject(TranslationService);

  const accessToken = tokenService.getAccessToken();
  const currentLang = translationService.currentLang();
  let authReq = req;

  if (req.url.startsWith(environment.apiUrl)) {
    const headers: Record<string, string> = {
      'Accept-Language': currentLang
    };
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }
    authReq = req.clone({
      setHeaders: headers
    });
  }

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
        const refreshToken = tokenService.getRefreshToken();
        if (!refreshToken) {
          authService.logout().subscribe();
          return throwError(() => error);
        }

        if (!isRefreshing) {
          isRefreshing = true;
          refreshTokenSubject.next(null);

          return authService.refreshToken({ refreshToken }).pipe(
            switchMap(response => {
              isRefreshing = false;
              const newAccessToken = response.data.accessToken;
              refreshTokenSubject.next(newAccessToken);

              return next(
                req.clone({
                  setHeaders: {
                    Authorization: `Bearer ${newAccessToken}`,
                    'Accept-Language': currentLang
                  }
                })
              );
            }),
            catchError(refreshError => {
              isRefreshing = false;
              authService.logout().subscribe();
              return throwError(() => refreshError);
            })
          );
        } else {
          return refreshTokenSubject.pipe(
            filter((token): token is string => token !== null),
            take(1),
            switchMap(newToken =>
              next(
                req.clone({
                  setHeaders: {
                    Authorization: `Bearer ${newToken}`,
                    'Accept-Language': currentLang
                  }
                })
              )
            )
          );
        }
      }

      return throwError(() => error);
    })
  );
};
