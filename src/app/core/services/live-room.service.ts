import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  ChatMessage,
  LiveRoomState,
  LiveTokenResponse,
  SendChatMessageRequest,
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
}
