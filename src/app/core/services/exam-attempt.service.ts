import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { SpringPageResponse } from './exam.service';
import { TestSeries } from '../models/exam.model';
import {
  AttemptProgressResponse,
  AttemptDiagnosticResponse,
  AttemptResultResponse,
  PartStatDto,
  AttemptReviewResponse,
  AttemptStartResponse,
  MyAttemptItem,
  StudentResultsSummary,
  SaveProgressRequest,
  StartPracticeRequest,
  StartTestRequest,
  StudentAnswerDto,
  StudentExamTestItem,
  SubmitAttemptRequest
} from '../models/exam-attempt.model';

@Injectable({
  providedIn: 'root'
})
export class ExamAttemptService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/exam`;

  /**
   * TT01: Lấy danh sách bộ đề thi TOEIC cho học viên.
   */
  getSeriesList(): Observable<ApiResponse<TestSeries[]>> {
    return this.http.get<ApiResponse<TestSeries[]>>(`${this.baseUrl}/series`);
  }

  /**
   * TT01: Lấy danh sách đề thi đã xuất bản cho học viên kèm bộ lọc.
   */
  getAvailableTests(
    series?: string,
    statusFilter = 'ALL',
    keyword?: string,
    page = 0,
    size = 20
  ): Observable<ApiResponse<SpringPageResponse<StudentExamTestItem>>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString())
      .set('statusFilter', statusFilter);

    if (series && series !== 'ALL') {
      params = params.set('series', series.trim());
    }
    if (keyword && keyword.trim()) {
      params = params.set('keyword', keyword.trim());
    }

    return this.http.get<ApiResponse<SpringPageResponse<StudentExamTestItem>>>(`${this.baseUrl}/tests`, { params });
  }

  /**
   * TT01 / TT02: Xem thông tin tổng quan của một đề thi.
   */
  getTestOverview(testId: number): Observable<ApiResponse<StudentExamTestItem>> {
    return this.http.get<ApiResponse<StudentExamTestItem>>(`${this.baseUrl}/tests/${testId}`);
  }

  /**
   * TT02 -> TT03: Bắt đầu hoặc tiếp tục một lượt thi chính thức hoặc luyện theo Part.
   */
  startExamAttempt(testId: number, request?: StartTestRequest): Observable<ApiResponse<AttemptStartResponse>> {
    return this.http.post<ApiResponse<AttemptStartResponse>>(`${this.baseUrl}/tests/${testId}/start`, request || {});
  }

  /**
   * TT04 -> TT03: Bắt đầu lượt luyện lại các câu hỏi làm sai.
   */
  startPracticeAttempt(request: StartPracticeRequest): Observable<ApiResponse<AttemptStartResponse>> {
    return this.http.post<ApiResponse<AttemptStartResponse>>(`${this.baseUrl}/practice/start`, request);
  }

  /**
   * TT03: Khôi phục tiến độ làm bài khi học viên reload trang hoặc mất kết nối.
   */
  resumeAttempt(attemptId: number): Observable<ApiResponse<AttemptProgressResponse>> {
    return this.http.get<ApiResponse<AttemptProgressResponse>>(`${this.baseUrl}/attempts/${attemptId}/resume`);
  }

  /**
   * TT03: Auto-save đáp án tạm vào Redis mỗi 15s hoặc sau thao tác chọn đáp án.
   */
  saveProgress(attemptId: number, answers: StudentAnswerDto[]): Observable<ApiResponse<void>> {
    const payload: SaveProgressRequest = { answers };
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/attempts/${attemptId}/autosave`, payload);
  }

  /**
   * TT03 -> TT04: Nộp bài thi và nhận kết quả tự động chấm điểm.
   */
  submitAttempt(attemptId: number, answers?: StudentAnswerDto[]): Observable<ApiResponse<AttemptResultResponse>> {
    const payload: SubmitAttemptRequest = { answers };
    return this.http.post<ApiResponse<AttemptResultResponse>>(`${this.baseUrl}/attempts/${attemptId}/submit`, payload);
  }

  /**
   * TT04: Lấy bảng điểm chi tiết và thống kê từng Part của một lượt thi.
   */
  getAttemptResult(attemptId: number): Observable<ApiResponse<AttemptResultResponse>> {
    return this.http.get<ApiResponse<AttemptResultResponse>>(`${this.baseUrl}/attempts/${attemptId}/result`);
  }

  getAttemptDiagnostic(attemptId: number): Observable<ApiResponse<AttemptDiagnosticResponse>> {
    return this.http.get<ApiResponse<AttemptDiagnosticResponse>>(`${this.baseUrl}/attempts/${attemptId}/diagnostic`);
  }

  /**
   * TT05: Lấy toàn bộ danh sách câu hỏi kèm đáp án đúng, transcript và giải thích chi tiết.
   */
  getAttemptReview(attemptId: number): Observable<ApiResponse<AttemptReviewResponse>> {
    return this.http.get<ApiResponse<AttemptReviewResponse>>(`${this.baseUrl}/attempts/${attemptId}/review`);
  }

  /**
   * Lấy lịch sử các lượt thi đã nộp của học viên.
   */
  getMyAttempts(page = 0, size = 10, filters: { category?: string; fromDate?: string; toDate?: string; keyword?: string } = {}): Observable<ApiResponse<SpringPageResponse<MyAttemptItem>>> {
    let params = new HttpParams().set('page', page.toString()).set('size', size.toString());
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params = params.set(key, value);
    });
    return this.http.get<ApiResponse<SpringPageResponse<MyAttemptItem>>>(`${this.baseUrl}/my-attempts`, { params });
  }

  getMyResultsSummary(): Observable<ApiResponse<StudentResultsSummary>> {
    return this.http.get<ApiResponse<StudentResultsSummary>>(`${this.baseUrl}/my-attempts/summary`);
  }

  getMyAllAttemptPartStats(): Observable<ApiResponse<PartStatDto[]>> {
    return this.http.get<ApiResponse<PartStatDto[]>>(`${this.baseUrl}/my-attempts/part-stats-average`);
  }
}
