import {Injectable, inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable, map} from 'rxjs';
import {environment} from '../../../environments/environment';
import {ApiResponse} from '../models/api-response.model';
import {
  CurriculumLesson,
  CreateLessonRequest,
  UpdateLessonRequest,
  ReorderLessonsRequest,
  ClassCurriculumFile
} from '../models/curriculum.model';

@Injectable({
  providedIn: 'root'
})
export class CurriculumService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/curriculum`;
  private readonly classCurriculumFileUrl = (classId: number) => `${environment.apiUrl}/teacher/classes/${classId}/curriculum-file`;

  getClassCurriculumFile(classId: number): Observable<ApiResponse<ClassCurriculumFile | null>> {
    return this.http.get<ApiResponse<ClassCurriculumFile | null>>(this.classCurriculumFileUrl(classId));
  }

  uploadClassCurriculumFile(classId: number, file: File): Observable<ApiResponse<ClassCurriculumFile>> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<ApiResponse<ClassCurriculumFile>>(this.classCurriculumFileUrl(classId), body);
  }

  deleteClassCurriculumFile(classId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(this.classCurriculumFileUrl(classId));
  }

  private toFrontendLesson(raw: any): CurriculumLesson {
    return {
      id: raw.id,
      courseClassId: raw.courseId,
      lessonNumber: raw.sessionOrder,
      title: raw.lessonTitle,
      sessionObjective: raw.targetSkills,
      documentUrls: raw.materialsUrl ? [raw.materialsUrl] : [],
      status: 'PUBLISHED',
      orderIndex: raw.sessionOrder,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt
    };
  }

  getCurriculum(classId: number): Observable<ApiResponse<CurriculumLesson[]>> {
    return this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/courses/${classId}`).pipe(
      map(response => ({...response, data: (response.data || []).map(item => this.toFrontendLesson(item))}))
    );
  }

  uploadMaterial(classId: number, file: File): Observable<ApiResponse<string>> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<ApiResponse<string>>(`${environment.apiUrl}/teacher/classes/${classId}/materials/upload`, body);
  }

  getLesson(classId: number, lessonId: number): Observable<ApiResponse<CurriculumLesson>> {
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/lessons/${lessonId}`).pipe(
      map(response => ({...response, data: this.toFrontendLesson(response.data)}))
    );
  }

  createLesson(classId: number, request: CreateLessonRequest): Observable<ApiResponse<CurriculumLesson>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/courses/${classId}`, {
      sessionOrder: request.lessonNumber,
      lessonTitle: request.title,
      targetSkills: request.sessionObjective || 'GENERAL',
      lessonContent: [request.grammarFocus, request.vocabularyTopic].filter(Boolean).join('\n'),
      materialsUrl: request.documentUrls?.[0] || null
    }).pipe(map(response => ({...response, data: this.toFrontendLesson(response.data)})));
  }

  updateLesson(classId: number, lessonId: number, request: UpdateLessonRequest): Observable<ApiResponse<CurriculumLesson>> {
    return this.http.put<ApiResponse<any>>(`${this.baseUrl}/lessons/${lessonId}`, {
      sessionOrder: request.lessonNumber || 1,
      lessonTitle: request.title,
      targetSkills: request.sessionObjective || 'GENERAL',
      lessonContent: [request.grammarFocus, request.vocabularyTopic].filter(Boolean).join('\n'),
      materialsUrl: request.documentUrls?.[0] || null
    }).pipe(map(response => ({...response, data: this.toFrontendLesson(response.data)})));
  }

  deleteLesson(classId: number, lessonId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/lessons/${lessonId}`);
  }

  reorderLessons(classId: number, lessonIds: number[]): Observable<ApiResponse<void>> {
    const payload: ReorderLessonsRequest = {lessonIds};
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/courses/${classId}/reorder`, payload);
  }

  downloadMaterialsZip(classId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/courses/${classId}/download-materials`, {
      responseType: 'blob'
    });
  }
}
