import {Injectable, inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable, map} from 'rxjs';
import {environment} from '../../../environments/environment';
import {ApiResponse} from '../models/api-response.model';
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
  private readonly baseUrl = `${environment.apiUrl}/teacher/homework`;

  private toFrontendAssignment(raw: any): HomeworkAssignment {
    return {
      id: raw.id,
      courseClassId: raw.classId,
      lessonNumber: raw.sessionOrder || 1,
      title: raw.title,
      description: '',
      assignmentType: raw.assignmentType,
      deadline: raw.dueDate,
      maxScore: raw.maxScore,
      status: raw.status,
      resourceUrls: raw.instructions || '',
      testId: raw.testId || undefined,
      testParts: raw.testParts || [],
      questionIds: raw.questionIds || [],
      attachments: (raw.attachments || []).map((attachment: any) => ({
        ...attachment,
        url: typeof attachment.url === 'string' && attachment.url.startsWith('/api/v1/')
          ? `${environment.apiUrl}${attachment.url.substring('/api/v1'.length)}`
          : attachment.url
      })),
      totalSubmissions: raw.totalSubmissions || 0,
      gradedSubmissions: raw.totalGraded || 0,
      createdAt: raw.createdAt
    };
  }

  private toBackendRequest(classId: number, request: CreateHomeworkRequest | UpdateHomeworkRequest): any {
    const dueDate = request.deadline || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 19);
    return {
      classId,
      sessionOrder: 'lessonNumber' in request ? request.lessonNumber : undefined,
      title: request.title,
      assignmentType: 'TOEIC_PRACTICE',
      dueDate,
      allowLateSubmission: true,
      maxScore: request.maxScore || 100,
      instructions: request.resourceUrls || request.description || '',
      testId: request.testParts?.[0]?.testId || request.testId || undefined,
      testParts: request.testParts || [],
      questionIds: request.questionIds,
      attachments: request.attachments
    };
  }

  getAssignments(classId: number): Observable<ApiResponse<HomeworkAssignment[]>> {
    return this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/classes/${classId}`).pipe(
      map(response => ({...response, data: (response.data || []).map(item => this.toFrontendAssignment(item))}))
    );
  }

  uploadMaterial(classId: number, file: File, privateFile = false): Observable<ApiResponse<string>> {
    const body = new FormData();
    body.append('file', file, file.name);
    const suffix = privateFile ? '?privateFile=true' : '';
    return this.http.post<ApiResponse<string>>(`${environment.apiUrl}/teacher/classes/${classId}/materials/upload${suffix}`, body);
  }

  getAssignment(classId: number, homeworkId: number): Observable<ApiResponse<HomeworkAssignment>> {
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/${homeworkId}`).pipe(
      map(response => ({...response, data: this.toFrontendAssignment(response.data)}))
    );
  }

  createAssignment(classId: number, request: CreateHomeworkRequest): Observable<ApiResponse<HomeworkAssignment>> {
    return this.http.post<ApiResponse<any>>(this.baseUrl, this.toBackendRequest(classId, request)).pipe(
      map(response => ({...response, data: this.toFrontendAssignment(response.data)}))
    );
  }

  updateAssignment(classId: number, homeworkId: number, request: UpdateHomeworkRequest): Observable<ApiResponse<HomeworkAssignment>> {
    return this.http.put<ApiResponse<any>>(`${this.baseUrl}/${homeworkId}`, this.toBackendRequest(classId, request)).pipe(
      map(response => ({...response, data: this.toFrontendAssignment(response.data)}))
    );
  }

  deleteAssignment(classId: number, homeworkId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/${homeworkId}`);
  }

  getSubmissions(classId: number, homeworkId: number): Observable<ApiResponse<HomeworkSubmission[]>> {
    return this.http.get<ApiResponse<HomeworkSubmission[]>>(`${this.baseUrl}/${homeworkId}/submissions`);
  }

  gradeSubmission(classId: number, submissionId: number, request: GradeSubmissionRequest): Observable<ApiResponse<HomeworkSubmission>> {
    return this.http.post<ApiResponse<HomeworkSubmission>>(`${this.baseUrl}/submissions/${submissionId}/grade`, request);
  }

  getStudentAnalytics(classId: number, studentId: number): Observable<ApiResponse<StudentAnalytics>> {
    return this.http.get<ApiResponse<StudentAnalytics>>(`${environment.apiUrl}/teacher/classes/${classId}/analytics/students/${studentId}`);
  }

  createStudentEvaluation(classId: number, studentId: number, request: CreateEvaluationRequest): Observable<ApiResponse<StudentEvaluation>> {
    return this.http.post<ApiResponse<StudentEvaluation>>(`${environment.apiUrl}/teacher/classes/${classId}/analytics/students/${studentId}/evaluations`, request);
  }
}
