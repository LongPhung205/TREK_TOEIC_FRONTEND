import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { AttemptStartResponse } from '../models/exam-attempt.model';
import {
  CreateLiveExamSessionRequest,
  LiveExamLeaderboard,
  LiveExamSession
} from '../models/live-room.model';

@Injectable({ providedIn: 'root' })
export class LiveExamService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/live/rooms`;

  launch(roomId: number, request: CreateLiveExamSessionRequest): Observable<ApiResponse<LiveExamSession>> {
    return this.http.post<ApiResponse<LiveExamSession>>(`${this.baseUrl}/${roomId}/exam-session`, request);
  }

  getActive(roomId: number): Observable<ApiResponse<LiveExamSession | null>> {
    return this.http.get<ApiResponse<LiveExamSession | null>>(`${this.baseUrl}/${roomId}/exam-session/active`);
  }

  start(roomId: number, sessionId: number): Observable<ApiResponse<AttemptStartResponse>> {
    return this.http.post<ApiResponse<AttemptStartResponse>>(
      `${this.baseUrl}/${roomId}/exam-session/${sessionId}/start`, {}
    );
  }

  cancel(roomId: number, sessionId: number): Observable<ApiResponse<LiveExamSession>> {
    return this.http.post<ApiResponse<LiveExamSession>>(
      `${this.baseUrl}/${roomId}/exam-session/${sessionId}/cancel`, {}
    );
  }

  getLeaderboard(roomId: number, sessionId: number): Observable<ApiResponse<LiveExamLeaderboard>> {
    return this.http.get<ApiResponse<LiveExamLeaderboard>>(
      `${this.baseUrl}/${roomId}/exam-session/${sessionId}/leaderboard`
    );
  }
}
