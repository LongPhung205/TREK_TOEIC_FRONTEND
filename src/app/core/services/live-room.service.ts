import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { ScheduledSession } from '../models/class-management.model';
import {
  ChatMessage,
  LiveParticipantAuditItem,
  LiveRoomState,
  LiveSessionSummary,
  LiveTokenResponse,
  RoomRecording,
  SendChatMessageRequest,
  UpdateLiveAttendanceRequest,
  WhiteboardState
} from '../models/live-room.model';

@Injectable({
  providedIn: 'root'
})
export class LiveRoomService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/live`;

  getToken(sessionId: number): Observable<ApiResponse<LiveTokenResponse>> {
    return this.http.post<ApiResponse<LiveTokenResponse>>(`${this.baseUrl}/sessions/${sessionId}/token`, {});
  }

  openSession(sessionId: number): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/sessions/${sessionId}/open`, {});
  }

  getRoomState(roomId: number): Observable<ApiResponse<LiveRoomState>> {
    return this.http.get<ApiResponse<LiveRoomState>>(`${this.baseUrl}/rooms/${roomId}`);
  }

  getRoomStateBySessionId(sessionId: number): Observable<ApiResponse<LiveRoomState>> {
    return this.http.get<ApiResponse<LiveRoomState>>(`${this.baseUrl}/sessions/${sessionId}/room`);
  }

  getChatMessages(roomId: number): Observable<ApiResponse<ChatMessage[]>> {
    return this.http.get<ApiResponse<ChatMessage[]>>(`${this.baseUrl}/rooms/${roomId}/chat`);
  }

  sendChatMessage(roomId: number, request: SendChatMessageRequest): Observable<ApiResponse<ChatMessage>> {
    return this.http.post<ApiResponse<ChatMessage>>(`${this.baseUrl}/rooms/${roomId}/chat`, request);
  }

  getWhiteboardState(roomId: number): Observable<ApiResponse<WhiteboardState>> {
    return this.http.get<ApiResponse<WhiteboardState>>(`${this.baseUrl}/rooms/${roomId}/whiteboard`);
  }

  saveWhiteboardStroke(roomId: number, stroke: string): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/rooms/${roomId}/whiteboard/stroke`, { stroke });
  }

  clearWhiteboard(roomId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/rooms/${roomId}/whiteboard`);
  }

  // Phase 4: Host Controls & Moderation
  endRoom(roomId: number): Observable<ApiResponse<LiveSessionSummary>> {
    return this.http.post<ApiResponse<LiveSessionSummary>>(`${this.baseUrl}/rooms/${roomId}/end`, {});
  }

  muteAll(roomId: number): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/rooms/${roomId}/mute-all`, {});
  }

  kickParticipant(roomId: number, participantIdentity: string): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/rooms/${roomId}/kick/${participantIdentity}`, {});
  }

  // Phase 4: Recording Upload & Audit Summary
  uploadRecording(roomId: number, file: Blob | File, durationSeconds: number): Observable<ApiResponse<RoomRecording>> {
    const formData = new FormData();
    formData.append('file', file, 'recording_' + Date.now() + '.webm');
    formData.append('durationSeconds', durationSeconds.toString());
    return this.http.post<ApiResponse<RoomRecording>>(`${this.baseUrl}/rooms/${roomId}/recordings`, formData);
  }

  getRecordings(roomId: number): Observable<ApiResponse<RoomRecording[]>> {
    return this.http.get<ApiResponse<RoomRecording[]>>(`${this.baseUrl}/rooms/${roomId}/recordings`);
  }

  getSessionSummary(sessionId: number): Observable<ApiResponse<LiveSessionSummary>> {
    return this.http.get<ApiResponse<LiveSessionSummary>>(`${this.baseUrl}/sessions/${sessionId}/summary`);
  }

  updateParticipantAttendance(
    sessionId: number,
    request: UpdateLiveAttendanceRequest
  ): Observable<ApiResponse<LiveParticipantAuditItem>> {
    return this.http.put<ApiResponse<LiveParticipantAuditItem>>(
      `${this.baseUrl}/sessions/${sessionId}/summary/attendance`,
      request
    );
  }

  exportAttendanceSummary(sessionId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/sessions/${sessionId}/summary/export`, {
      responseType: 'blob'
    });
  }

  getActiveSessionForClass(classId: number): Observable<ApiResponse<ScheduledSession>> {
    return this.http.get<ApiResponse<ScheduledSession>>(`${this.baseUrl}/classes/${classId}/active-session`);
  }

  getClassSessions(classId: number): Observable<ApiResponse<ScheduledSession[]>> {
    return this.http.get<ApiResponse<ScheduledSession[]>>(`${this.baseUrl}/classes/${classId}/sessions`);
  }

  getSessionByNumber(classId: number, sessionNumber: number): Observable<ApiResponse<ScheduledSession>> {
    return this.http.get<ApiResponse<ScheduledSession>>(`${this.baseUrl}/classes/${classId}/sessions/${sessionNumber}`);
  }

  reopenSession(sessionId: number): Observable<ApiResponse<LiveRoomState>> {
    return this.http.post<ApiResponse<LiveRoomState>>(`${this.baseUrl}/sessions/${sessionId}/reopen`, {});
  }
}
