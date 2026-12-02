import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { PageResponse } from '../models/page-response.model';
import {
  ApproveTransferPayload,
  AssignSubstitutePayload,
  AvailableClassroom,
  AvailableTeacher,
  CancelSessionPayload,
  ClassFilter,
  ClassKpiStats,
  ClassStatus,
  ClassSummary,
  ClassTransfer,
  CreateClassPayload,
  CreateClassTransferPayload,
  CreateSuspensionPayload,
  PreviewScheduleRequest,
  PreviewScheduleResponse,
  RejectTransferPayload,
  RescheduleSessionPayload,
  ResumeStudyPayload,
  ScheduledSession,
  StudentSuspension,
  SuggestedClassForResume,
  SuspensionStatus,
  TransferStatus,
  UpdateClassPayload
} from '../models/class-management.model';
import { Campus } from '../models/classroom.model';

@Injectable({
  providedIn: 'root'
})
export class ClassManagementService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admin/classes`;

  getClasses(
    filter: ClassFilter = {},
    page = 0,
    size = 10,
    sortBy = 'startDate',
    sortDir = 'DESC'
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
    if (filter.teacherId) {
      params = params.set('teacherId', filter.teacherId.toString());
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

  getNextClassCode(courseId: number): Observable<ApiResponse<string>> {
    const params = new HttpParams().set('courseId', courseId.toString());
    return this.http.get<ApiResponse<string>>(`${this.baseUrl}/next-code`, { params });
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

  // ==========================================
  // SESSION COORDINATION (LH-M02)
  // ==========================================
  private readonly sessionApiUrl = `${environment.apiUrl}/admin/sessions`;

  getAvailableTeachers(sessionId: number): Observable<ApiResponse<AvailableTeacher[]>> {
    return this.http.get<ApiResponse<AvailableTeacher[]>>(`${this.sessionApiUrl}/${sessionId}/available-teachers`);
  }

  getAvailableClassrooms(params: {
    campus?: Campus;
    date: string;
    startTime: string;
    endTime: string;
    minCapacity?: number;
  }): Observable<ApiResponse<AvailableClassroom[]>> {
    let httpParams = new HttpParams()
      .set('date', params.date)
      .set('startTime', params.startTime)
      .set('endTime', params.endTime);

    if (params.campus) {
      httpParams = httpParams.set('campus', params.campus);
    }
    if (params.minCapacity) {
      httpParams = httpParams.set('minCapacity', params.minCapacity.toString());
    }

    return this.http.get<ApiResponse<AvailableClassroom[]>>(`${this.sessionApiUrl}/available-classrooms`, {
      params: httpParams
    });
  }

  assignSubstitute(sessionId: number, payload: AssignSubstitutePayload): Observable<ApiResponse<ScheduledSession>> {
    return this.http.post<ApiResponse<ScheduledSession>>(`${this.sessionApiUrl}/${sessionId}/substitute`, payload);
  }

  rescheduleSession(sessionId: number, payload: RescheduleSessionPayload): Observable<ApiResponse<ScheduledSession>> {
    return this.http.post<ApiResponse<ScheduledSession>>(`${this.sessionApiUrl}/${sessionId}/reschedule`, payload);
  }

  cancelSession(sessionId: number, payload: CancelSessionPayload): Observable<ApiResponse<ScheduledSession>> {
    return this.http.post<ApiResponse<ScheduledSession>>(`${this.sessionApiUrl}/${sessionId}/cancel`, payload);
  }

  // ==========================================
  // ACADEMIC REQUESTS (LH01 Tab 2 / LH05)
  // ==========================================
  private readonly academicApiUrl = `${environment.apiUrl}/admin/academic-requests`;

  getTransfers(status?: TransferStatus): Observable<ApiResponse<ClassTransfer[]>> {
    let params = new HttpParams();
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<ApiResponse<ClassTransfer[]>>(`${this.academicApiUrl}/transfers`, { params });
  }

  createTransfer(payload: CreateClassTransferPayload): Observable<ApiResponse<ClassTransfer>> {
    return this.http.post<ApiResponse<ClassTransfer>>(`${this.academicApiUrl}/transfers`, payload);
  }

  approveTransfer(id: number, payload?: ApproveTransferPayload): Observable<ApiResponse<ClassTransfer>> {
    return this.http.post<ApiResponse<ClassTransfer>>(`${this.academicApiUrl}/transfers/${id}/approve`, payload || {});
  }

  rejectTransfer(id: number, payload: RejectTransferPayload): Observable<ApiResponse<ClassTransfer>> {
    return this.http.post<ApiResponse<ClassTransfer>>(`${this.academicApiUrl}/transfers/${id}/reject`, payload);
  }

  getSuspensions(status?: SuspensionStatus): Observable<ApiResponse<StudentSuspension[]>> {
    let params = new HttpParams();
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<ApiResponse<StudentSuspension[]>>(`${this.academicApiUrl}/suspensions`, { params });
  }

  createSuspension(payload: CreateSuspensionPayload): Observable<ApiResponse<StudentSuspension>> {
    return this.http.post<ApiResponse<StudentSuspension>>(`${this.academicApiUrl}/suspensions`, payload);
  }

  getSuggestedClassesForResume(suspensionId: number): Observable<ApiResponse<SuggestedClassForResume[]>> {
    return this.http.get<ApiResponse<SuggestedClassForResume[]>>(`${this.academicApiUrl}/suspensions/${suspensionId}/suggested-classes`);
  }

  resumeStudy(suspensionId: number, payload: ResumeStudyPayload): Observable<ApiResponse<StudentSuspension>> {
    return this.http.post<ApiResponse<StudentSuspension>>(`${this.academicApiUrl}/suspensions/${suspensionId}/resume`, payload);
  }
}
