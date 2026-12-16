import {Injectable, inject} from '@angular/core';
import {HttpClient, HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../environments/environment';
import {ApiResponse} from '../models/api-response.model';
import {
  AtRiskStudent,
  AttendanceAuditEntry,
  AttendanceOverview,
  AttendanceSessionData,
  RecordAttendanceSessionRequest,
  SendWarningAlertRequest
} from '../models/attendance.model';

@Injectable({
  providedIn: 'root'
})
export class AttendanceService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/teacher/classes`;

  getSessionAttendance(classId: number, sessionNumber: number): Observable<ApiResponse<AttendanceSessionData>> {
    const params = new HttpParams().set('sessionNumber', sessionNumber.toString());
    return this.http.get<ApiResponse<AttendanceSessionData>>(`${this.baseUrl}/${classId}/attendance`, {params});
  }

  recordAttendance(classId: number, request: RecordAttendanceSessionRequest): Observable<ApiResponse<AttendanceSessionData>> {
    return this.http.post<ApiResponse<AttendanceSessionData>>(`${this.baseUrl}/${classId}/attendance`, request);
  }

  getAttendanceAuditHistory(classId: number, sessionNumber: number): Observable<ApiResponse<AttendanceAuditEntry[]>> {
    const params = new HttpParams().set('sessionNumber', sessionNumber.toString());
    return this.http.get<ApiResponse<AttendanceAuditEntry[]>>(`${this.baseUrl}/${classId}/attendance/history`, {params});
  }

  getMarkedAttendanceSessions(classId: number): Observable<ApiResponse<number[]>> {
    return this.http.get<ApiResponse<number[]>>(`${this.baseUrl}/${classId}/attendance/marked-sessions`);
  }

  getAttendanceOverview(classId: number): Observable<ApiResponse<AttendanceOverview>> {
    return this.http.get<ApiResponse<AttendanceOverview>>(`${this.baseUrl}/${classId}/attendance/overview`);
  }

  getAtRiskStudents(classId: number): Observable<ApiResponse<AtRiskStudent[]>> {
    return this.http.get<ApiResponse<AtRiskStudent[]>>(`${this.baseUrl}/${classId}/attendance/at-risk`);
  }

  sendWarningAlert(classId: number, studentId: number, request: SendWarningAlertRequest): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/${classId}/attendance/at-risk/${studentId}/warn`, request);
  }

  exportAttendanceExcel(classId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${classId}/attendance/export`, {
      responseType: 'blob'
    });
  }
}
