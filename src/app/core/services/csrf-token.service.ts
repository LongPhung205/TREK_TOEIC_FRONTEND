import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, shareReplay, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';

@Injectable({ providedIn: 'root' })
export class CsrfTokenService {
  private readonly http = inject(HttpClient);
  private tokenRequest?: Observable<string>;

  getToken(): Observable<string> {
    if (!this.tokenRequest) {
      this.tokenRequest = this.http.get<ApiResponse<string>>(`${environment.apiUrl}/auth/csrf`, { withCredentials: true }).pipe(
        map(response => response.data),
        catchError(error => {
          this.tokenRequest = undefined;
          return throwError(() => error);
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.tokenRequest;
  }

  clear(): void {
    this.tokenRequest = undefined;
  }
}
