import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AccountAuditLogItem,
  AccountProfile,
  AccountSessionItem,
  AdminAccountItem,
  AdminUpdateAccountRequest,
  ChangePasswordPayload,
  NotificationSetting,
  NotificationSettingPayload,
  PageResponse,
  UpdateProfilePayload
} from '../models/account.model';
import { TokenService } from './token.service';

export interface ApiResponse<T> {
  code: number;
  message?: string;
  data: T;
}

@Injectable({
  providedIn: 'root'
})
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly tokenService = inject(TokenService);
  private readonly baseUrl = `${environment.apiUrl}/accounts/me`;
  private readonly adminUrl = `${environment.apiUrl}/admin/accounts`;

  getProfile(): Observable<ApiResponse<AccountProfile>> {
    return this.http.get<ApiResponse<AccountProfile>>(`${this.baseUrl}/profile`);
  }

  updateProfile(payload: UpdateProfilePayload): Observable<ApiResponse<AccountProfile>> {
    return this.http.put<ApiResponse<AccountProfile>>(`${this.baseUrl}/profile`, payload);
  }

  uploadAvatar(file: File): Observable<ApiResponse<string>> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/avatar`, formData);
  }

  changePassword(payload: ChangePasswordPayload): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/change-password`, payload);
  }

  getActiveSessions(): Observable<ApiResponse<AccountSessionItem[]>> {
    const headers = this.getRefreshTokenHeaders();
    return this.http.get<ApiResponse<AccountSessionItem[]>>(`${this.baseUrl}/sessions`, { headers });
  }

  revokeSession(sessionId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/sessions/${sessionId}`);
  }

  revokeOtherSessions(): Observable<ApiResponse<void>> {
    const headers = this.getRefreshTokenHeaders();
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/sessions/other`, { headers });
  }

  getNotificationSettings(): Observable<ApiResponse<NotificationSetting>> {
    return this.http.get<ApiResponse<NotificationSetting>>(`${this.baseUrl}/notification-settings`);
  }

  updateNotificationSettings(payload: NotificationSettingPayload): Observable<ApiResponse<NotificationSetting>> {
    return this.http.put<ApiResponse<NotificationSetting>>(`${this.baseUrl}/notification-settings`, payload);
  }

  getAuditLogs(params: {
    actionType?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    size?: number;
  }): Observable<ApiResponse<PageResponse<AccountAuditLogItem>>> {
    let httpParams = new HttpParams();
    if (params.actionType) httpParams = httpParams.set('actionType', params.actionType);
    if (params.startDate) httpParams = httpParams.set('startDate', params.startDate);
    if (params.endDate) httpParams = httpParams.set('endDate', params.endDate);
    if (params.page !== undefined) httpParams = httpParams.set('page', params.page.toString());
    if (params.size !== undefined) httpParams = httpParams.set('size', params.size.toString());

    return this.http.get<ApiResponse<PageResponse<AccountAuditLogItem>>>(`${this.baseUrl}/audit-logs`, {
      params: httpParams
    });
  }

  // ================= ADMIN APIS =================

  getAdminAccounts(params: {
    keyword?: string;
    role?: string;
    status?: string;
    page?: number;
    size?: number;
  }): Observable<ApiResponse<PageResponse<AdminAccountItem>>> {
    let httpParams = new HttpParams();
    if (params.keyword) httpParams = httpParams.set('keyword', params.keyword);
    if (params.role) httpParams = httpParams.set('role', params.role);
    if (params.status) httpParams = httpParams.set('status', params.status);
    if (params.page !== undefined) httpParams = httpParams.set('page', params.page.toString());
    if (params.size !== undefined) httpParams = httpParams.set('size', params.size.toString());

    return this.http.get<ApiResponse<PageResponse<AdminAccountItem>>>(this.adminUrl, { params: httpParams });
  }

  getAdminAccountDetail(accountId: number): Observable<ApiResponse<AccountProfile>> {
    return this.http.get<ApiResponse<AccountProfile>>(`${this.adminUrl}/${accountId}`);
  }

  updateAccountStatus(accountId: number, status: string, reason?: string): Observable<ApiResponse<void>> {
    return this.http.patch<ApiResponse<void>>(`${this.adminUrl}/${accountId}/status`, { status, reason });
  }

  updateAccountRole(accountId: number, role: string): Observable<ApiResponse<void>> {
    return this.http.patch<ApiResponse<void>>(`${this.adminUrl}/${accountId}/role`, { role });
  }

  updateAccountByAdmin(accountId: number, payload: AdminUpdateAccountRequest): Observable<ApiResponse<AccountProfile>> {
    return this.http.put<ApiResponse<AccountProfile>>(`${this.adminUrl}/${accountId}`, payload);
  }

  uploadAccountAvatarByAdmin(accountId: number, file: File): Observable<ApiResponse<string>> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ApiResponse<string>>(`${this.adminUrl}/${accountId}/avatar`, formData);
  }

  getAdminAuditLogs(params: {
    actionType?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    size?: number;
  }): Observable<ApiResponse<PageResponse<AccountAuditLogItem>>> {
    let httpParams = new HttpParams();
    if (params.actionType) httpParams = httpParams.set('actionType', params.actionType);
    if (params.startDate) httpParams = httpParams.set('startDate', params.startDate);
    if (params.endDate) httpParams = httpParams.set('endDate', params.endDate);
    if (params.page !== undefined) httpParams = httpParams.set('page', params.page.toString());
    if (params.size !== undefined) httpParams = httpParams.set('size', params.size.toString());

    return this.http.get<ApiResponse<PageResponse<AccountAuditLogItem>>>(`${this.adminUrl}/audit-logs`, {
      params: httpParams
    });
  }

  private getRefreshTokenHeaders(): HttpHeaders {
    let headers = new HttpHeaders();
    const token = this.tokenService.getRefreshToken();
    if (token) {
      headers = headers.set('X-Refresh-Token', token);
    }
    return headers;
  }
}

