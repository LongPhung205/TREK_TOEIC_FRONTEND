import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  AdminClassCapacity,
  AdminDashboardStats,
  AdminRecentEnrollment
} from '../models/admin-dashboard.model';

@Injectable({
  providedIn: 'root'
})
export class AdminDashboardService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admin/dashboard`;

  getStats(): Observable<ApiResponse<AdminDashboardStats>> {
    return this.http.get<ApiResponse<AdminDashboardStats>>(`${this.baseUrl}/stats`);
  }

  getRecentEnrollments(): Observable<ApiResponse<AdminRecentEnrollment[]>> {
    return this.http.get<ApiResponse<AdminRecentEnrollment[]>>(`${this.baseUrl}/recent-enrollments`);
  }

  getClassCapacities(): Observable<ApiResponse<AdminClassCapacity[]>> {
    return this.http.get<ApiResponse<AdminClassCapacity[]>>(`${this.baseUrl}/class-capacities`);
  }

  confirmPayment(enrollmentCode: string): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(
      `${this.baseUrl}/enrollments/${enrollmentCode}/confirm-payment`,
      {}
    );
  }

  cancelEnrollment(enrollmentCode: string, reason?: string): Observable<ApiResponse<any>> {
    const params = reason ? `?reason=${encodeURIComponent(reason)}` : '';
    return this.http.post<ApiResponse<any>>(
      `${this.baseUrl}/enrollments/${enrollmentCode}/cancel${params}`,
      {}
    );
  }
}

