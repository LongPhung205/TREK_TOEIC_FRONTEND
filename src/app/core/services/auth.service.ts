import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  AuthResponse,
  GoogleLoginResult,
  ForgotPasswordPayload,
  LoginPayload,
  RegisterPayload,
  RegisterResponse,
  ResetPasswordPayload,
  UserInfo,
  VerifyOtpPayload,
  ResendOtpPayload
} from '../models/auth.model';
import { TokenService } from './token.service';
import { UserStateService } from './user-state.service';
import { Router } from '@angular/router';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tokenService = inject(TokenService);
  private readonly userStateService = inject(UserStateService);
  private readonly router = inject(Router);

  private readonly baseUrl = `${environment.apiUrl}/auth`;

  register(payload: RegisterPayload): Observable<ApiResponse<RegisterResponse>> {
    return this.http.post<ApiResponse<RegisterResponse>>(`${this.baseUrl}/register`, payload);
  }

  verifyOtp(payload: VerifyOtpPayload): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/verify-otp`, payload);
  }

  resendOtp(payload: ResendOtpPayload): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/resend-otp`, payload);
  }

  login(payload: LoginPayload): Observable<ApiResponse<AuthResponse>> {
    return this.http.get<ApiResponse<string>>(`${this.baseUrl}/csrf`).pipe(
      switchMap(csrf => this.http.post<ApiResponse<AuthResponse>>(`${this.baseUrl}/login`, payload, {
        withCredentials: true,
        headers: { 'X-XSRF-TOKEN': csrf.data }
      })),
      tap(response => {
        if (response.data) {
          this.tokenService.clearTokens();
          this.userStateService.setUser(response.data.user);
        }
      })
    );
  }

  loginWithGoogle(credential: string, rememberMe: boolean): Observable<ApiResponse<GoogleLoginResult>> {
    return this.http.get<ApiResponse<string>>(`${this.baseUrl}/csrf`).pipe(
      switchMap(csrf => this.http.post<ApiResponse<GoogleLoginResult>>(`${this.baseUrl}/google`,
        { credential, rememberMe }, {
          withCredentials: true,
          headers: { 'X-XSRF-TOKEN': csrf.data }
        })),
      tap(response => {
        const user = response.data?.state === 'AUTHENTICATED' ? response.data.user : undefined;
        if (user) {
          this.tokenService.clearTokens();
          this.userStateService.setUser(user);
        }
      })
    );
  }

  verifyGoogleLink(challengeId: string, otp: string, rememberMe: boolean): Observable<ApiResponse<AuthResponse>> {
    return this.http.get<ApiResponse<string>>(`${this.baseUrl}/csrf`).pipe(
      switchMap(csrf => this.http.post<ApiResponse<AuthResponse>>(`${this.baseUrl}/google/link/verify`,
        { challengeId, otp, rememberMe }, {
          withCredentials: true,
          headers: { 'X-XSRF-TOKEN': csrf.data }
        })),
      tap(response => {
        if (response.data?.user) {
          this.tokenService.clearTokens();
          this.userStateService.setUser(response.data.user);
        }
      })
    );
  }

  refreshToken(): Observable<ApiResponse<AuthResponse>> {
    return this.http.post<ApiResponse<AuthResponse>>(`${this.baseUrl}/refresh-token`, {}, { withCredentials: true }).pipe(
      tap(response => {
        if (response.data) {
          this.tokenService.clearTokens();
          this.userStateService.setUser(response.data.user);
        }
      })
    );
  }

  logout(): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/logout`, {}, { withCredentials: true }).pipe(
      tap({
        next: () => this.handleLogoutCleanup(),
        error: () => this.handleLogoutCleanup()
      })
    );
  }

  logoutLocally(): void {
    this.handleLogoutCleanup();
  }

  forgotPassword(payload: ForgotPasswordPayload): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/forgot-password`, payload);
  }

  resetPassword(payload: ResetPasswordPayload): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/reset-password`, payload);
  }

  getMe(): Observable<ApiResponse<UserInfo>> {
    return this.http.get<ApiResponse<UserInfo>>(`${this.baseUrl}/me`).pipe(
      tap(response => {
        if (response.data) {
          this.userStateService.setUser(response.data);
        }
      })
    );
  }

  private handleLogoutCleanup(): void {
    this.tokenService.clearTokens();
    this.userStateService.clearUser();
    this.router.navigate(['/auth/login']);
  }
}

