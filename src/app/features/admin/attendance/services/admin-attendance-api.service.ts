import {Injectable} from '@angular/core';
import {HttpClient, HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../../environments/environment';
import {ApiResponse} from '../../../../core/models/api-response.model';
import {
  AttendanceAdjustmentItem,
  AttendanceRecordDetail,
  WebAuthnCredentialItem
} from '../../../teacher/attendance/services/teacher-attendance-api.service';

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface CalendarShift {
  id: number;
  shiftCode: string;
  teacherId: number;
  teacherName: string;
  campusId: number;
  campusName: string;
  scheduledStartTime: string;
  scheduledEndTime: string;
  shiftStatus: string;
  attendanceRecord: AttendanceRecordDetail | null;
}

export interface CalendarTeacher {
  teacherId: number;
  teacherName: string;
  avatarUrl?: string;
}

export interface CampusItem {
  id: number;
  name: string;
  code: string;
  address: string;
  imageUrl?: string;
  phoneNumber?: string;
  status: string;
  latitude?: number;
  longitude?: number;
  geofenceRadiusMeters?: number;
  allowedIpRanges?: string;
  allowedWifiSsid?: string;
  isNetworkEnforced?: boolean;
  classroomCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateCampusGeofencePayload {
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  allowedIpRanges?: string;
  allowedWifiSsid?: string;
  isNetworkEnforced?: boolean;
}

export interface RejectAdjustmentPayload {
  adminResponseNote: string;
}

export interface PublicIpInfo {
  ip: string;
  clientIp?: string;
  echoIp?: string;
  isPublic?: boolean;
  source?: string;
}

@Injectable({
  providedIn: 'root'
})
export class AdminAttendanceApiService {

  private readonly baseUrl = environment.apiUrl;

  constructor(private http: HttpClient) {
  }

  // --- CC04: ATTENDANCE MONITOR & RECORDS ---

  getCalendarShifts(fromTime: string, toTime: string, campusId?: number | null): Observable<ApiResponse<CalendarShift[]>> {
    let params = new HttpParams().set('fromTime', fromTime).set('toTime', toTime);
    if (campusId) params = params.set('campusId', campusId.toString());
    return this.http.get<ApiResponse<CalendarShift[]>>(`${this.baseUrl}/admin/attendance/calendar`, {params});
  }

  getCalendarTeachers(): Observable<ApiResponse<CalendarTeacher[]>> {
    return this.http.get<ApiResponse<CalendarTeacher[]>>(`${this.baseUrl}/admin/attendance/calendar/teachers`);
  }

  getAttendanceRecords(
    filters: {
      campusId?: number | null;
      teacherId?: number | null;
      status?: string | null;
      fromTime?: string | null;
      toTime?: string | null;
      page?: number;
      size?: number;
    }
  ): Observable<ApiResponse<PageResponse<AttendanceRecordDetail>>> {
    let params = new HttpParams();
    if (filters.campusId) params = params.set('campusId', filters.campusId.toString());
    if (filters.teacherId) params = params.set('teacherId', filters.teacherId.toString());
    if (filters.status) params = params.set('status', filters.status);
    if (filters.fromTime) params = params.set('fromTime', filters.fromTime);
    if (filters.toTime) params = params.set('toTime', filters.toTime);
    params = params.set('page', (filters.page ?? 0).toString());
    params = params.set('size', (filters.size ?? 20).toString());

    return this.http.get<ApiResponse<PageResponse<AttendanceRecordDetail>>>(
      `${this.baseUrl}/admin/attendance`,
      {params}
    );
  }

  getAdjustments(
    status?: string | null,
    page = 0,
    size = 20
  ): Observable<ApiResponse<PageResponse<AttendanceAdjustmentItem>>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    if (status) params = params.set('status', status);

    return this.http.get<ApiResponse<PageResponse<AttendanceAdjustmentItem>>>(
      `${this.baseUrl}/admin/attendance/adjustments`,
      {params}
    );
  }

  approveAdjustment(id: number): Observable<ApiResponse<AttendanceAdjustmentItem>> {
    return this.http.put<ApiResponse<AttendanceAdjustmentItem>>(
      `${this.baseUrl}/admin/attendance/adjustments/${id}/approve`,
      {}
    );
  }

  rejectAdjustment(id: number, payload: RejectAdjustmentPayload): Observable<ApiResponse<AttendanceAdjustmentItem>> {
    return this.http.put<ApiResponse<AttendanceAdjustmentItem>>(
      `${this.baseUrl}/admin/attendance/adjustments/${id}/reject`,
      payload
    );
  }

  exportAttendanceExcel(
    campusId?: number | null,
    fromTime?: string | null,
    toTime?: string | null,
    status?: string | null
  ): Observable<Blob> {
    let params = new HttpParams();
    if (campusId) params = params.set('campusId', campusId.toString());
    if (fromTime) params = params.set('fromTime', fromTime);
    if (toTime) params = params.set('toTime', toTime);
    if (status) params = params.set('status', status);

    return this.http.get(`${this.baseUrl}/admin/attendance/export`, {
      params,
      responseType: 'blob'
    });
  }

  // --- CC05: CAMPUS GEOFENCE & NETWORK CONFIG ---

  getAllCampuses(): Observable<ApiResponse<CampusItem[]>> {
    return this.http.get<ApiResponse<CampusItem[]>>(`${this.baseUrl}/admin/campuses`);
  }

  getMyCurrentIp(): Observable<ApiResponse<PublicIpInfo>> {
    return this.http.get<ApiResponse<PublicIpInfo>>(`${this.baseUrl}/admin/campuses/my-ip`);
  }

  updateCampusGeofence(campusId: number, payload: UpdateCampusGeofencePayload): Observable<ApiResponse<CampusItem>> {
    return this.http.put<ApiResponse<CampusItem>>(
      `${this.baseUrl}/admin/campuses/${campusId}/geofence`,
      payload
    );
  }

  // --- CC06: WEBAUTHN PASSKEY SECURITY MONITOR ---

  getAllPasskeys(): Observable<ApiResponse<WebAuthnCredentialItem[]>> {
    return this.http.get<ApiResponse<WebAuthnCredentialItem[]>>(`${this.baseUrl}/admin/webauthn/credentials`);
  }

  updatePasskey(id: number, payload: {
    credentialNickname?: string;
    isActive?: boolean
  }): Observable<ApiResponse<WebAuthnCredentialItem>> {
    return this.http.put<ApiResponse<WebAuthnCredentialItem>>(`${this.baseUrl}/admin/webauthn/credentials/${id}`, payload);
  }

  toggleLockPasskey(id: number): Observable<ApiResponse<void>> {
    return this.http.put<ApiResponse<void>>(`${this.baseUrl}/admin/webauthn/credentials/${id}/lock`, {});
  }

  revokePasskey(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/admin/webauthn/credentials/${id}/revoke`);
  }
}
