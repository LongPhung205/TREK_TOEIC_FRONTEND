import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { PlanSessionStartResponse, RemediationPlanResponse } from '../models/remediation-plan.model';

@Injectable({ providedIn: 'root' })
export class RemediationPlanService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/exam/learning-plans`;

  createPlan(baselineAttemptId: number, targetDays: number): Observable<ApiResponse<RemediationPlanResponse>> {
    return this.http.post<ApiResponse<RemediationPlanResponse>>(this.baseUrl, { baselineAttemptId, targetDays });
  }

  getPlan(planId: number): Observable<ApiResponse<RemediationPlanResponse>> {
    return this.http.get<ApiResponse<RemediationPlanResponse>>(`${this.baseUrl}/${planId}`);
  }

  getMyPlans(): Observable<ApiResponse<RemediationPlanResponse[]>> {
    return this.http.get<ApiResponse<RemediationPlanResponse[]>>(`${this.baseUrl}/my`);
  }

  startDay(planId: number, dayNumber: number): Observable<ApiResponse<PlanSessionStartResponse>> {
    return this.http.post<ApiResponse<PlanSessionStartResponse>>(
      `${this.baseUrl}/${planId}/days/${dayNumber}/start`, {}
    );
  }
}
