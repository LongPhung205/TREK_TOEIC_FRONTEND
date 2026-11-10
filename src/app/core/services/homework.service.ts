import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  HomeworkAssignment,
  CreateHomeworkRequest,
  UpdateHomeworkRequest,
  HomeworkSubmission,
  GradeSubmissionRequest,
  StudentAnalytics,
  StudentEvaluation,
  CreateEvaluationRequest
} from '../models/homework.model';

@Injectable({
  providedIn: 'root'
})
export class HomeworkService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/teacher/classes`;

  getAssignments(classId: number): Observable<ApiResponse<HomeworkAssignment[]>> {
    return this.http.get<ApiResponse<HomeworkAssignment[]>>(`${this.baseUrl}/${classId}/homework`);
  }

  getAssignment(classId: number, homeworkId: number): Observable<ApiResponse<HomeworkAssignment>> {
    return this.http.get<ApiResponse<HomeworkAssignment>>(`${this.baseUrl}/${classId}/homework/${homeworkId}`);
  }

  createAssignment(classId: number, request: CreateHomeworkRequest): Observable<ApiResponse<HomeworkAssignment>> {
    return this.http.post<ApiResponse<HomeworkAssignment>>(`${this.baseUrl}/${classId}/homework`, request);
  }

  updateAssignment(classId: number, homeworkId: number, request: UpdateHomeworkRequest): Observable<ApiResponse<HomeworkAssignment>> {
    return this.http.put<ApiResponse<HomeworkAssignment>>(`${this.baseUrl}/${classId}/homework/${homeworkId}`, request);
  }

  deleteAssignment(classId: number, homeworkId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/${classId}/homework/${homeworkId}`);
  }

  getSubmissions(classId: number, homeworkId: number): Observable<ApiResponse<HomeworkSubmission[]>> {
    return this.http.get<ApiResponse<HomeworkSubmission[]>>(`${this.baseUrl}/${classId}/homework/${homeworkId}/submissions`);
  }

  gradeSubmission(classId: number, submissionId: number, request: GradeSubmissionRequest): Observable<ApiResponse<HomeworkSubmission>> {
    return this.http.post<ApiResponse<HomeworkSubmission>>(`${this.baseUrl}/${classId}/homework/submissions/${submissionId}/grade`, request);
  }

  getStudentAnalytics(classId: number, studentId: number): Observable<ApiResponse<StudentAnalytics>> {
    return this.http.get<ApiResponse<StudentAnalytics>>(`${this.baseUrl}/${classId}/analytics/students/${studentId}`);
  }

  createStudentEvaluation(classId: number, studentId: number, request: CreateEvaluationRequest): Observable<ApiResponse<StudentEvaluation>> {
    return this.http.post<ApiResponse<StudentEvaluation>>(`${this.baseUrl}/${classId}/analytics/students/${studentId}/evaluations`, request);
  }
}
