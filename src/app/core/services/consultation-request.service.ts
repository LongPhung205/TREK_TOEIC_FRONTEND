import {Injectable, inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../environments/environment';
import {ApiResponse} from '../models/api-response.model';
import {ConsultationRequest, CreateConsultationRequest, ConsultationStatus} from '../models/consultation-request.model';

@Injectable({providedIn: 'root'})
export class ConsultationRequestService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/consultation-requests`;
  private readonly adminUrl = `${environment.apiUrl}/admin/consultation-requests`;

  create(request: CreateConsultationRequest): Observable<ApiResponse<ConsultationRequest>> {
    return this.http.post<ApiResponse<ConsultationRequest>>(this.baseUrl, request);
  }

  listAdmin(): Observable<ApiResponse<ConsultationRequest[]>> {
    return this.http.get<ApiResponse<ConsultationRequest[]>>(this.adminUrl);
  }

  updateAdmin(id: number, update: {
    status?: ConsultationStatus;
    adminNote?: string
  }): Observable<ApiResponse<ConsultationRequest>> {
    return this.http.patch<ApiResponse<ConsultationRequest>>(`${this.adminUrl}/${id}`, update);
  }
}
