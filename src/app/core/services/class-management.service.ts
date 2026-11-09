import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { PageResponse } from '../models/page-response.model';
import {
  ClassFilter,
  ClassKpiStats,
  ClassStatus,
  ClassSummary,
  CreateClassPayload,
  PreviewScheduleRequest,
  PreviewScheduleResponse,
  ScheduledSession,
  UpdateClassPayload
} from '../models/class-management.model';

@Injectable({
  providedIn: 'root'
})
export class ClassManagementService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admin/classes`;

  getClasses(
    filter: ClassFilter = {},
    page: number = 0,
    size: number = 10,
    sortBy: string = 'startDate',
    sortDir: string = 'DESC'
  ): Observable<ApiResponse<PageResponse<ClassSummary>>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString())
      .set('sortBy', sortBy)
      .set('sortDir', sortDir);

    if (filter.keyword) {
      params = params.set('keyword', filter.keyword.trim());
    }
    if (filter.courseId) {
      params = params.set('courseId', filter.courseId.toString());
    }
    if (filter.status) {
      params = params.set('status', filter.status);
    }
    if (filter.learningFormat) {
      params = params.set('learningFormat', filter.learningFormat);
    }

    return this.http.get<ApiResponse<PageResponse<ClassSummary>>>(this.baseUrl, { params });
  }

  getClassKpiStats(): Observable<ApiResponse<ClassKpiStats>> {
    return this.http.get<ApiResponse<ClassKpiStats>>(`${this.baseUrl}/stats`);
  }

  getClassDetail(classId: number): Observable<ApiResponse<ClassSummary>> {
    return this.http.get<ApiResponse<ClassSummary>>(`${this.baseUrl}/${classId}`);
  }

  getClassSessions(classId: number): Observable<ApiResponse<ScheduledSession[]>> {
    return this.http.get<ApiResponse<ScheduledSession[]>>(`${this.baseUrl}/${classId}/sessions`);
  }

  previewSchedule(request: PreviewScheduleRequest): Observable<ApiResponse<PreviewScheduleResponse>> {
    return this.http.post<ApiResponse<PreviewScheduleResponse>>(`${this.baseUrl}/preview-schedule`, request);
  }

  createClass(payload: CreateClassPayload): Observable<ApiResponse<ClassSummary>> {
    return this.http.post<ApiResponse<ClassSummary>>(this.baseUrl, payload);
  }

  updateClass(classId: number, payload: UpdateClassPayload): Observable<ApiResponse<ClassSummary>> {
    return this.http.put<ApiResponse<ClassSummary>>(`${this.baseUrl}/${classId}`, payload);
  }

  updateClassStatus(classId: number, status: ClassStatus): Observable<ApiResponse<void>> {
    const params = new HttpParams().set('status', status);
    return this.http.patch<ApiResponse<void>>(`${this.baseUrl}/${classId}/status`, null, { params });
  }

  deleteClass(classId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/${classId}`);
  }
}
