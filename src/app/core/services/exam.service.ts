import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  AddTestQuestionsRequest,
  CreateGroupedQuestionRequest,
  CreatePassageRequest,
  CreatePassageWithQuestionsRequest,
  CreateRandomTestRequest,
  CreateSingleQuestionRequest,
  CreateTestSeriesRequest,
  CreateToeicTestRequest,
  DifficultyLevel,
  ExamStats,
  MediaUploadResponse,
  Question,
  QuestionImportBatchResponse,
  QuestionPassage,
  RandomTestGenerateRequest,
  RejectTestRequest,
  ReorderTestQuestionsRequest,
  TestSeries,
  TestStatus,
  TestType,
  ToeicTest,
  ToeicTestDetail,
  ToeicTestDetailResponse,
  UpdateQuestionRequest,
  UpdateTestSeriesRequest,
  UpdateToeicTestRequest
} from '../models/exam.model';

export interface SpringPageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  empty?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class ExamService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admin/questions`;

  // ==========================================
  // 1. TOEIC TESTS MANAGEMENT
  // ==========================================

  getTests(
    status?: TestStatus | 'ALL',
    testType?: TestType | 'ALL',
    series?: string,
    keyword?: string,
    page: number = 0,
    size: number = 20
  ): Observable<ApiResponse<SpringPageResponse<ToeicTest>>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());

    if (status && status !== 'ALL') {
      params = params.set('status', status);
    }
    if (testType && testType !== 'ALL') {
      params = params.set('testType', testType);
    }
    if (series && series.trim()) {
      params = params.set('series', series.trim());
    }
    if (keyword && keyword.trim()) {
      params = params.set('keyword', keyword.trim());
    }

    return this.http.get<ApiResponse<SpringPageResponse<ToeicTest>>>(`${this.baseUrl}/tests`, { params });
  }

  getTestById(id: number): Observable<ApiResponse<ToeicTest>> {
    return this.http.get<ApiResponse<ToeicTest>>(`${this.baseUrl}/tests/${id}`);
  }

  getTestDetail(id: number): Observable<ApiResponse<ToeicTestDetail>> {
    return this.http.get<ApiResponse<ToeicTestDetail>>(`${this.baseUrl}/tests/${id}/detail`);
  }

  createTest(request: CreateToeicTestRequest): Observable<ApiResponse<ToeicTest>> {
    return this.http.post<ApiResponse<ToeicTest>>(`${this.baseUrl}/tests`, request);
  }

  updateTest(id: number, request: UpdateToeicTestRequest): Observable<ApiResponse<ToeicTest>> {
    return this.http.put<ApiResponse<ToeicTest>>(`${this.baseUrl}/tests/${id}`, request);
  }

  createAndGenerateRandomTest(request: CreateRandomTestRequest): Observable<ApiResponse<ToeicTestDetail>> {
    return this.http.post<ApiResponse<ToeicTestDetail>>(`${this.baseUrl}/tests/generate-random`, request);
  }

  generateRandomTest(testId: number, request?: RandomTestGenerateRequest): Observable<ApiResponse<ToeicTestDetail>> {
    return this.http.post<ApiResponse<ToeicTestDetail>>(`${this.baseUrl}/tests/${testId}/generate-random`, request || {});
  }

  addQuestionsToTest(testId: number, request: AddTestQuestionsRequest): Observable<ApiResponse<ToeicTestDetail>> {
    return this.http.post<ApiResponse<ToeicTestDetail>>(`${this.baseUrl}/tests/${testId}/questions`, request);
  }

  removeQuestionFromTest(testId: number, questionId: number): Observable<ApiResponse<ToeicTestDetail>> {
    return this.http.delete<ApiResponse<ToeicTestDetail>>(`${this.baseUrl}/tests/${testId}/questions/${questionId}`);
  }

  reorderTestQuestions(testId: number, request: ReorderTestQuestionsRequest): Observable<ApiResponse<ToeicTestDetail>> {
    return this.http.put<ApiResponse<ToeicTestDetail>>(`${this.baseUrl}/tests/${testId}/questions/reorder`, request);
  }

  addSingleQuestionToTest(testId: number, request: CreateSingleQuestionRequest): Observable<ApiResponse<ToeicTestDetail>> {
    return this.http.post<ApiResponse<ToeicTestDetail>>(`${this.baseUrl}/tests/${testId}/questions/single`, request);
  }

  addGroupedQuestionsToTest(testId: number, request: CreatePassageWithQuestionsRequest): Observable<ApiResponse<ToeicTestDetail>> {
    return this.http.post<ApiResponse<ToeicTestDetail>>(`${this.baseUrl}/tests/${testId}/questions/grouped`, request);
  }

  importExcelToTest(testId: number, file: File): Observable<ApiResponse<QuestionImportBatchResponse>> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ApiResponse<QuestionImportBatchResponse>>(`${this.baseUrl}/tests/${testId}/import-excel`, formData);
  }

  downloadExcelTemplate(): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/tests/excel-template`, {
      responseType: 'blob'
    });
  }

  deleteTest(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/tests/${id}`);
  }

  // ==========================================
  // 2. APPROVAL & PUBLISHING WORKFLOW
  // ==========================================

  submitReview(id: number): Observable<ApiResponse<ToeicTest>> {
    return this.http.post<ApiResponse<ToeicTest>>(`${this.baseUrl}/tests/${id}/submit-review`, {});
  }

  approveTest(id: number): Observable<ApiResponse<ToeicTest>> {
    return this.http.post<ApiResponse<ToeicTest>>(`${this.baseUrl}/tests/${id}/approve`, {});
  }

  rejectTest(id: number, request: RejectTestRequest): Observable<ApiResponse<ToeicTest>> {
    return this.http.post<ApiResponse<ToeicTest>>(`${this.baseUrl}/tests/${id}/reject`, request);
  }

  publishTest(id: number): Observable<ApiResponse<ToeicTest>> {
    return this.http.post<ApiResponse<ToeicTest>>(`${this.baseUrl}/tests/${id}/publish`, {});
  }

  archiveTest(id: number): Observable<ApiResponse<ToeicTest>> {
    return this.http.post<ApiResponse<ToeicTest>>(`${this.baseUrl}/tests/${id}/archive`, {});
  }

  unarchiveTest(id: number): Observable<ApiResponse<ToeicTest>> {
    return this.http.post<ApiResponse<ToeicTest>>(`${this.baseUrl}/tests/${id}/unarchive`, {});
  }

  getExamPaperPreview(id: number): Observable<ApiResponse<ToeicTestDetail>> {
    return this.http.get<ApiResponse<ToeicTestDetail>>(`${this.baseUrl}/tests/${id}/preview-paper`);
  }

  // ==========================================
  // 3. QUESTIONS MANAGEMENT
  // ==========================================

  filterQuestions(
    partNumber?: number | 'ALL',
    difficulty?: DifficultyLevel | 'ALL',
    topicTag?: string,
    series?: string,
    keyword?: string,
    page: number = 0,
    size: number = 20
  ): Observable<ApiResponse<SpringPageResponse<Question>>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());

    if (partNumber && partNumber !== 'ALL') {
      params = params.set('partNumber', partNumber.toString());
    }
    if (difficulty && difficulty !== 'ALL') {
      params = params.set('difficulty', difficulty);
    }
    if (topicTag && topicTag.trim()) {
      params = params.set('topicTag', topicTag.trim());
    }
    if (series && series.trim()) {
      params = params.set('series', series.trim());
    }
    if (keyword && keyword.trim()) {
      params = params.set('keyword', keyword.trim());
    }

    return this.http.get<ApiResponse<SpringPageResponse<Question>>>(this.baseUrl, { params });
  }

  getQuestionById(id: number): Observable<ApiResponse<Question>> {
    return this.http.get<ApiResponse<Question>>(`${this.baseUrl}/${id}`);
  }

  createSingleQuestion(request: CreateSingleQuestionRequest): Observable<ApiResponse<Question>> {
    return this.http.post<ApiResponse<Question>>(`${this.baseUrl}/single`, request);
  }

  createGroupedQuestion(passageId: number, request: CreateGroupedQuestionRequest): Observable<ApiResponse<Question>> {
    return this.http.post<ApiResponse<Question>>(`${this.baseUrl}/passage/${passageId}`, request);
  }

  updateQuestion(id: number, request: UpdateQuestionRequest): Observable<ApiResponse<Question>> {
    return this.http.put<ApiResponse<Question>>(`${this.baseUrl}/${id}`, request);
  }

  deleteQuestion(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/${id}`);
  }

  getQuestionsByPassage(passageId: number): Observable<ApiResponse<Question[]>> {
    return this.http.get<ApiResponse<Question[]>>(`${this.baseUrl}/passage/${passageId}`);
  }

  // ==========================================
  // 4. PASSAGES MANAGEMENT
  // ==========================================

  filterPassages(
    partNumber?: number | 'ALL',
    keyword?: string,
    page: number = 0,
    size: number = 20
  ): Observable<ApiResponse<SpringPageResponse<QuestionPassage>>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());

    if (partNumber && partNumber !== 'ALL') {
      params = params.set('partNumber', partNumber.toString());
    }
    if (keyword && keyword.trim()) {
      params = params.set('keyword', keyword.trim());
    }

    return this.http.get<ApiResponse<SpringPageResponse<QuestionPassage>>>(`${this.baseUrl}/passages`, { params });
  }

  getPassageById(id: number): Observable<ApiResponse<QuestionPassage>> {
    return this.http.get<ApiResponse<QuestionPassage>>(`${this.baseUrl}/passages/${id}`);
  }

  createPassage(request: CreatePassageRequest): Observable<ApiResponse<QuestionPassage>> {
    return this.http.post<ApiResponse<QuestionPassage>>(`${this.baseUrl}/passages`, request);
  }

  deletePassage(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/passages/${id}`);
  }

  // ==========================================
  // 5. MEDIA & BULK IMPORT
  // ==========================================

  uploadMedia(file: File, type: 'image' | 'audio'): Observable<ApiResponse<MediaUploadResponse>> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ApiResponse<MediaUploadResponse>>(
      `${this.baseUrl}/media/upload?type=${type}`,
      formData
    );
  }

  importQuestionsFromJson(
    file: File,
    series: string = 'ETS',
    testNumber: number = 1,
    title?: string,
    skipExisting: boolean = true,
    createTest: boolean = true
  ): Observable<ApiResponse<QuestionImportBatchResponse>> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('series', series);
    formData.append('testNumber', testNumber.toString());
    if (title && title.trim()) {
      formData.append('title', title.trim());
    }
    formData.append('skipExisting', skipExisting.toString());
    formData.append('createTest', createTest.toString());

    return this.http.post<ApiResponse<QuestionImportBatchResponse>>(
      `${this.baseUrl}/import/json`,
      formData
    );
  }

  getStats(): Observable<ApiResponse<ExamStats>> {
    return this.http.get<ApiResponse<ExamStats>>(`${this.baseUrl}/stats`);
  }

  // ==========================================
  // 6. TEST SERIES (BỘ ĐỀ THI)
  // ==========================================

  getAllSeries(): Observable<ApiResponse<TestSeries[]>> {
    return this.http.get<ApiResponse<TestSeries[]>>(`${this.baseUrl}/series`);
  }

  getSeriesById(id: number): Observable<ApiResponse<TestSeries>> {
    return this.http.get<ApiResponse<TestSeries>>(`${this.baseUrl}/series/${id}`);
  }

  createSeries(request: CreateTestSeriesRequest): Observable<ApiResponse<TestSeries>> {
    return this.http.post<ApiResponse<TestSeries>>(`${this.baseUrl}/series`, request);
  }

  updateSeries(id: number, request: UpdateTestSeriesRequest): Observable<ApiResponse<TestSeries>> {
    return this.http.put<ApiResponse<TestSeries>>(`${this.baseUrl}/series/${id}`, request);
  }

  updateSeriesImage(id: number, imageUrl: string): Observable<ApiResponse<TestSeries>> {
    return this.http.put<ApiResponse<TestSeries>>(`${this.baseUrl}/series/${id}/image`, { imageUrl });
  }

  uploadSeriesCover(id: number, file: File): Observable<ApiResponse<TestSeries>> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ApiResponse<TestSeries>>(`${this.baseUrl}/series/${id}/upload-cover`, formData);
  }

  deleteSeries(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/series/${id}`);
  }
}
