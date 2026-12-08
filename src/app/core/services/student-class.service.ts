import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { StudentClassDetails } from '../models/student-class.model';

@Injectable({ providedIn: 'root' })
export class StudentClassService {
  private readonly http = inject(HttpClient);
  getClassDetails(classId: number): Observable<ApiResponse<StudentClassDetails>> {
    return this.http.get<ApiResponse<StudentClassDetails>>(`${environment.apiUrl}/student/classes/${classId}`);
  }
}
