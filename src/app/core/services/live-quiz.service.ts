import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  CreateLiveQuizRequest,
  LiveQuizAnswer,
  LiveQuizPollResult,
  LiveToeicQuiz,
  SubmitQuizAnswerRequest
} from '../models/live-room.model';

@Injectable({
  providedIn: 'root'
})
export class LiveQuizService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/live/rooms`;

  createQuiz(roomId: number, request: CreateLiveQuizRequest): Observable<ApiResponse<LiveToeicQuiz>> {
    return this.http.post<ApiResponse<LiveToeicQuiz>>(`${this.baseUrl}/${roomId}/quiz`, request);
  }

  getActiveQuiz(roomId: number): Observable<ApiResponse<LiveToeicQuiz | null>> {
    return this.http.get<ApiResponse<LiveToeicQuiz | null>>(`${this.baseUrl}/${roomId}/quiz/active`);
  }

  submitAnswer(roomId: number, quizId: number, chosenOption: string): Observable<ApiResponse<LiveQuizAnswer>> {
    const body: SubmitQuizAnswerRequest = { chosenOption };
    return this.http.post<ApiResponse<LiveQuizAnswer>>(`${this.baseUrl}/${roomId}/quiz/${quizId}/answer`, body);
  }

  getPollResults(roomId: number, quizId: number): Observable<ApiResponse<LiveQuizPollResult>> {
    return this.http.get<ApiResponse<LiveQuizPollResult>>(`${this.baseUrl}/${roomId}/quiz/${quizId}/results`);
  }

  closeQuiz(roomId: number, quizId: number): Observable<ApiResponse<LiveQuizPollResult>> {
    return this.http.post<ApiResponse<LiveQuizPollResult>>(`${this.baseUrl}/${roomId}/quiz/${quizId}/close`, {});
  }
}
