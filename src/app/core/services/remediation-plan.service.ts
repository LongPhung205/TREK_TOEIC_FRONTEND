import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { AvailabilityPreview, PlanSessionStartResponse, RemediationPlanResponse } from '../models/remediation-plan.model';

@Injectable({ providedIn: 'root' })
export class RemediationPlanService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/exam/learning-plans`;

  createPlan(baselineAttemptId: number, targetDays: number): Observable<ApiResponse<RemediationPlanResponse>> {
    return this.http.post<ApiResponse<RemediationPlanResponse>>(this.baseUrl, { baselineAttemptId, targetDays });
  }

  previewAvailability(message: string, history: string): Observable<ApiResponse<AvailabilityPreview>> {
    return this.http.post<ApiResponse<AvailabilityPreview>>(`${this.baseUrl}/agent/availability-preview`, { message, history });
  }

  getBaseline(): Observable<ApiResponse<{ attemptId: number; testTitle: string }>> {
    return this.http.get<ApiResponse<{ attemptId: number; testTitle: string }>>(`${this.baseUrl}/baseline`);
  }

  getPlan(planId: number): Observable<ApiResponse<RemediationPlanResponse>> {
    return this.http.get<ApiResponse<RemediationPlanResponse>>(`${this.baseUrl}/${planId}`);
  }

  getMyPlans(): Observable<ApiResponse<RemediationPlanResponse[]>> {
    return this.http.get<ApiResponse<RemediationPlanResponse[]>>(`${this.baseUrl}/my`);
  }

  startDay(planId: number, dayNumber: number, durationMinutes: number): Observable<ApiResponse<PlanSessionStartResponse>> {
    return this.http.post<ApiResponse<PlanSessionStartResponse>>(
      `${this.baseUrl}/${planId}/days/${dayNumber}/start`, { durationMinutes }
    );
  }
}
