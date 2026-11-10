import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  CurriculumLesson,
  CreateLessonRequest,
  UpdateLessonRequest,
  ReorderLessonsRequest
} from '../models/curriculum.model';

@Injectable({
  providedIn: 'root'
})
export class CurriculumService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/teacher/classes`;

  getCurriculum(classId: number): Observable<ApiResponse<CurriculumLesson[]>> {
    return this.http.get<ApiResponse<CurriculumLesson[]>>(`${this.baseUrl}/${classId}/curriculum`);
  }

  getLesson(classId: number, lessonId: number): Observable<ApiResponse<CurriculumLesson>> {
    return this.http.get<ApiResponse<CurriculumLesson>>(`${this.baseUrl}/${classId}/curriculum/${lessonId}`);
  }

  createLesson(classId: number, request: CreateLessonRequest): Observable<ApiResponse<CurriculumLesson>> {
    return this.http.post<ApiResponse<CurriculumLesson>>(`${this.baseUrl}/${classId}/curriculum`, request);
  }

  updateLesson(classId: number, lessonId: number, request: UpdateLessonRequest): Observable<ApiResponse<CurriculumLesson>> {
    return this.http.put<ApiResponse<CurriculumLesson>>(`${this.baseUrl}/${classId}/curriculum/${lessonId}`, request);
  }

  deleteLesson(classId: number, lessonId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/${classId}/curriculum/${lessonId}`);
  }

  reorderLessons(classId: number, lessonIds: number[]): Observable<ApiResponse<void>> {
    const payload: ReorderLessonsRequest = { lessonIds };
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/${classId}/curriculum/reorder`, payload);
  }

  downloadMaterialsZip(classId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${classId}/curriculum/download-materials`, {
      responseType: 'blob'
    });
  }
}
