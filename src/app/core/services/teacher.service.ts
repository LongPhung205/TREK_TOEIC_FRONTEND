import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  TeacherClassSummary,
  TeacherDashboardOverview
} from '../models/teacher.model';
import { ScheduledSession } from '../models/class-management.model';

@Injectable({
  providedIn: 'root'
})
export class TeacherService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/teacher/dashboard`;

  getDashboardOverview(): Observable<ApiResponse<TeacherDashboardOverview>> {
    return this.http.get<ApiResponse<TeacherDashboardOverview>>(`${this.baseUrl}/overview`);
  }

  getTeacherClasses(): Observable<ApiResponse<TeacherClassSummary[]>> {
    return this.http.get<ApiResponse<TeacherClassSummary[]>>(`${this.baseUrl}/classes`);
  }

  getTeacherSchedule(startDate?: string, endDate?: string): Observable<ApiResponse<ScheduledSession[]>> {
    let params = new HttpParams();
    if (startDate) params = params.set('startDate', startDate);
    if (endDate) params = params.set('endDate', endDate);
    return this.http.get<ApiResponse<ScheduledSession[]>>(`${this.baseUrl}/schedule`, { params });
  }
}
