import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { TokenService } from '../services/token.service';

let isRefreshing = false;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);

/**
 * Functional HTTP Interceptor following the jwt-spring-angular skill pattern:
 * 1. Attaches Bearer Access Token to outgoing API requests.
 * 2. Catches HTTP 401 Unauthorized errors and performs thread-safe silent refresh.
 * 3. Prevents race conditions using BehaviorSubject queue.
 * 4. Bypasses refresh loop on login, refresh-token, and logout endpoints.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const tokenService = inject(TokenService);
  const authService = inject(AuthService);

  const accessToken = tokenService.getAccessToken();
  let authReq = req;

  if (accessToken && req.url.startsWith(environment.apiUrl)) {
    authReq = req.clone({
      setHeaders: {
        Authorization: `Bearer ${accessToken}`
      }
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
                    Authorization: `Bearer ${newAccessToken}`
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
                    Authorization: `Bearer ${newToken}`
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

