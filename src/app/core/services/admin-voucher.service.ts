import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { AdminVoucher, CreateVoucherRequest, UpdateVoucherRequest } from '../models/voucher.model';

@Injectable({
  providedIn: 'root'
})
export class AdminVoucherService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admin/vouchers`;

  getAllVouchers(): Observable<ApiResponse<AdminVoucher[]>> {
    return this.http.get<ApiResponse<AdminVoucher[]>>(this.baseUrl);
  }

  createVoucher(request: CreateVoucherRequest): Observable<ApiResponse<AdminVoucher>> {
    return this.http.post<ApiResponse<AdminVoucher>>(this.baseUrl, request);
  }

  updateVoucher(voucherId: number, request: UpdateVoucherRequest): Observable<ApiResponse<AdminVoucher>> {
    return this.http.put<ApiResponse<AdminVoucher>>(`${this.baseUrl}/${voucherId}`, request);
  }

  toggleVoucherStatus(voucherId: number): Observable<ApiResponse<AdminVoucher>> {
    return this.http.patch<ApiResponse<AdminVoucher>>(`${this.baseUrl}/${voucherId}/toggle-status`, {});
  }

  deleteVoucher(voucherId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/${voucherId}`);
  }
}
