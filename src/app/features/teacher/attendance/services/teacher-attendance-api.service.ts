import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { ApiResponse } from '../../../../core/models/api-response.model';

export interface TeachingShiftItem {
  id: number;
  shiftCode: string;
  teacherId: number;
  teacherName: string;
  campusId: number;
  campusName: string;
  roomName: string;
  scheduledStartTime: string;
  scheduledEndTime: string;
  shiftType: string;
  shiftStatus: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  campusLatitude?: number;
  campusLongitude?: number;
  geofenceRadiusMeters?: number;
  allowedWifiSsid?: string;
  isNetworkEnforced?: boolean;
  attendanceRecord?: AttendanceRecordDetail;
  classSessionId?: number;
  classId?: number;
  classCode?: string;
  className?: string;
  sessionNumber?: number;
  livekitRoomName?: string;
}

export interface AttendanceRecordDetail {
  id: number;
  shiftId: number;
  shiftCode: string;
  teacherId: number;
  teacherName: string;
  campusId: number;
  campusName: string;
  checkInTime?: string;
  checkInLat?: number;
  checkInLng?: number;
  checkInDistanceMeters?: number;
  checkInIp?: string;
  checkInPasskeyNickname?: string;
  checkInUserVerified: boolean;
  checkOutTime?: string;
  checkOutLat?: number;
  checkOutLng?: number;
  checkOutDistanceMeters?: number;
  checkOutIp?: string;
  checkOutPasskeyNickname?: string;
  gpsStatus: 'IN_RANGE' | 'OUT_OF_RANGE' | 'GPS_ERROR' | 'PENDING';
  networkStatus: 'MATCHED' | 'UNMATCHED' | 'SKIPPED' | 'PENDING';
  attendanceStatus: 'VALID' | 'LATE' | 'EARLY_DEPARTURE' | 'MISSED_CHECKOUT' | 'INVALID' | 'PENDING';
  actualTeachingHours: number;
  note?: string;
}

export interface WebAuthnCredentialItem {
  id: number;
  credentialNickname: string;
  credentialId: string;
  transports?: string;
  isActive: boolean;
  active?: boolean;
  createdAt: string;
  lastUsedAt?: string;
  signatureCount: number;
  signatureCounterAnomaly?: boolean;
  counterExpectedMinimum?: number | null;
  counterReceived?: number | null;
  counterAnomalyDetectedAt?: string | null;
  teacherId: number;
  teacherName: string;
  teacherEmail: string;
}

export interface AttendanceAdjustmentItem {
  id: number;
  attendanceId: number;
  shiftId: number;
  shiftCode: string;
  teacherId: number;
  teacherName: string;
  adjustmentType: 'FORGOT_CHECK_IN' | 'FORGOT_CHECK_OUT' | 'TECHNICAL_ERROR' | 'LOCATION_MISMATCH';
  requestedCheckIn?: string;
  requestedCheckOut?: string;
  reason: string;
  proofImageUrl?: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminResponseNote?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface CheckInPayload {
  shiftId: number;
  latitude: number;
  longitude: number;
  accuracy?: number;
  credentialJson: string;
}

export interface CheckOutPayload {
  shiftId: number;
  latitude: number;
  longitude: number;
  accuracy?: number;
  credentialJson: string;
}

export interface SubmitAdjustmentPayload {
  attendanceId: number;
  shiftId: number;
  adjustmentType: string;
  requestedCheckIn?: string;
  requestedCheckOut?: string;
  reason: string;
  proofImageUrl?: string;
}

@Injectable({
  providedIn: 'root'
})
export class TeacherAttendanceApiService {

  private readonly baseUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  // --- ATTENDANCE APIS ---

  getTodayShifts(): Observable<ApiResponse<TeachingShiftItem[]>> {
    return this.http.get<ApiResponse<TeachingShiftItem[]>>(`${this.baseUrl}/attendance/shifts/today`);
  }

  checkIn(payload: CheckInPayload): Observable<ApiResponse<AttendanceRecordDetail>> {
    return this.http.post<ApiResponse<AttendanceRecordDetail>>(`${this.baseUrl}/attendance/check-in`, payload);
  }

  checkOut(payload: CheckOutPayload): Observable<ApiResponse<AttendanceRecordDetail>> {
    return this.http.post<ApiResponse<AttendanceRecordDetail>>(`${this.baseUrl}/attendance/check-out`, payload);
  }

  getHistory(year?: number, month?: number): Observable<ApiResponse<AttendanceRecordDetail[]>> {
    let params = new HttpParams();
    if (year) params = params.set('year', year.toString());
    if (month) params = params.set('month', month.toString());
    return this.http.get<ApiResponse<AttendanceRecordDetail[]>>(`${this.baseUrl}/attendance/history`, { params });
  }

  submitAdjustment(payload: SubmitAdjustmentPayload): Observable<ApiResponse<AttendanceAdjustmentItem>> {
    return this.http.post<ApiResponse<AttendanceAdjustmentItem>>(`${this.baseUrl}/attendance/adjustments`, payload);
  }

  getMyAdjustments(): Observable<ApiResponse<AttendanceAdjustmentItem[]>> {
    return this.http.get<ApiResponse<AttendanceAdjustmentItem[]>>(`${this.baseUrl}/attendance/adjustments`);
  }

  // --- WEBAUTHN PASSKEY APIS ---

  startRegistration(credentialNickname: string): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/webauthn/registration/start`, {
      credentialNickname
    });
  }

  finishRegistration(credentialNickname: string, credentialJson: string): Observable<ApiResponse<WebAuthnCredentialItem>> {
    return this.http.post<ApiResponse<WebAuthnCredentialItem>>(`${this.baseUrl}/webauthn/registration/finish`, {
      credentialNickname,
      credentialJson
    });
  }

  startAssertion(shiftId?: number): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/webauthn/assertion/start`, {
      shiftId
    });
  }

  getOwnCredentials(): Observable<ApiResponse<WebAuthnCredentialItem[]>> {
    return this.http.get<ApiResponse<WebAuthnCredentialItem[]>>(`${this.baseUrl}/webauthn/credentials`);
  }

  revokeOwnCredential(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/webauthn/credentials/${id}`);
  }
}
