import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { StudentDashboard } from '../models/student-dashboard.model';

@Injectable({ providedIn: 'root' })
export class StudentDashboardService {
  private readonly http = inject(HttpClient);
  getDashboard(): Observable<ApiResponse<StudentDashboard>> {
    return this.http.get<ApiResponse<StudentDashboard>>(`${environment.apiUrl}/student/dashboard`);
  }
}
