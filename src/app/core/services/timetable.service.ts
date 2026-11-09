import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { Campus } from '../models/classroom.model';
import { TimetableGridResponse } from '../models/timetable.model';

@Injectable({
  providedIn: 'root'
})
export class TimetableService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/api/v1/admin/timetable`;

  getWeeklyTimetable(campus?: Campus | 'ALL', date?: string): Observable<ApiResponse<TimetableGridResponse>> {
    let params = new HttpParams();
    if (campus && campus !== 'ALL') {
      params = params.set('campus', campus);
    }
    if (date) {
      params = params.set('date', date);
    }
    return this.http.get<ApiResponse<TimetableGridResponse>>(this.apiUrl, { params });
  }

  exportWeeklyTimetableExcel(campus?: Campus | 'ALL', date?: string): Observable<Blob> {
    let params = new HttpParams();
    if (campus && campus !== 'ALL') {
      params = params.set('campus', campus);
    }
    if (date) {
      params = params.set('date', date);
    }
    return this.http.get(`${this.apiUrl}/export-excel`, {
      params,
      responseType: 'blob'
    });
  }
}
