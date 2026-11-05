import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { PageResponse } from '../models/page-response.model';
import {
  AdminVoucher,
  ApplyVoucherRequest,
  CreateEnrollmentRequest,
  CreateVoucherRequest,
  EnrollmentResponse,
  VoucherApplyResponse
} from '../models/enrollment.model';

@Injectable({
  providedIn: 'root'
})
export class EnrollmentService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/enrollments`;

  applyVoucher(payload: ApplyVoucherRequest): Observable<ApiResponse<VoucherApplyResponse>> {
    return this.http.post<ApiResponse<VoucherApplyResponse>>(`${this.baseUrl}/apply-voucher`, payload);
  }

  createEnrollment(payload: CreateEnrollmentRequest): Observable<ApiResponse<EnrollmentResponse>> {
    return this.http.post<ApiResponse<EnrollmentResponse>>(this.baseUrl, payload);
  }

  getEnrollmentByCode(enrollmentCode: string): Observable<ApiResponse<EnrollmentResponse>> {
    return this.http.get<ApiResponse<EnrollmentResponse>>(`${this.baseUrl}/${encodeURIComponent(enrollmentCode)}`);
  }

  getMyEnrollments(page: number = 0, size: number = 10): Observable<ApiResponse<PageResponse<EnrollmentResponse>>> {
    const params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    return this.http.get<ApiResponse<PageResponse<EnrollmentResponse>>>(`${this.baseUrl}/my`, { params });
  }

  cancelEnrollment(enrollmentCode: string, reason?: string): Observable<ApiResponse<EnrollmentResponse>> {
    const params = reason ? new HttpParams().set('reason', reason) : new HttpParams();
    return this.http.patch<ApiResponse<EnrollmentResponse>>(`${this.baseUrl}/${encodeURIComponent(enrollmentCode)}/cancel`, {}, { params });
  }

  confirmPayment(enrollmentCode: string): Observable<ApiResponse<EnrollmentResponse>> {
    return this.http.patch<ApiResponse<EnrollmentResponse>>(`${this.baseUrl}/${encodeURIComponent(enrollmentCode)}/confirm-payment`, {});
  }

  getAdminVouchers(): Observable<ApiResponse<AdminVoucher[]>> {
    return this.http.get<ApiResponse<AdminVoucher[]>>(`${environment.apiUrl}/admin/vouchers`);
  }

  createVoucher(payload: CreateVoucherRequest): Observable<ApiResponse<AdminVoucher>> {
    return this.http.post<ApiResponse<AdminVoucher>>(`${environment.apiUrl}/admin/vouchers`, payload);
  }

  toggleVoucherStatus(voucherId: number): Observable<ApiResponse<AdminVoucher>> {
    return this.http.patch<ApiResponse<AdminVoucher>>(`${environment.apiUrl}/admin/vouchers/${voucherId}/toggle-status`, {});
  }
}
