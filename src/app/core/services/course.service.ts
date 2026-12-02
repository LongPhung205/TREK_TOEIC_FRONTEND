import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { PageResponse } from '../models/page-response.model';
import {
  CourseCategory,
  CourseClass,
  CourseDetail,
  CourseFilter,
  CourseSummary,
  CreateClassRequest,
  CreateCourseRequest,
  TeacherSummary,
  UpdateClassRequest,
  UpdateCourseRequest
} from '../models/course.model';

@Injectable({
  providedIn: 'root'
})
export class CourseService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/courses`;

  getCategories(): Observable<ApiResponse<CourseCategory[]>> {
    return this.http.get<ApiResponse<CourseCategory[]>>(`${this.baseUrl}/categories`);
  }

  getActiveTeachers(): Observable<ApiResponse<TeacherSummary[]>> {
    return this.http.get<ApiResponse<TeacherSummary[]>>(`${environment.apiUrl}/admin/courses/teachers`);
  }

  getCourses(filter: CourseFilter = {}): Observable<ApiResponse<PageResponse<CourseSummary>>> {
    let params = new HttpParams();

    if (filter.keyword) {
      params = params.set('keyword', filter.keyword.trim());
    }
    if (filter.courseId != null) {
      params = params.set('courseId', filter.courseId.toString());
    }
    if (filter.upcomingOnly != null) {
      params = params.set('upcomingOnly', String(filter.upcomingOnly));
    }
    if (filter.targetScore != null) {
      params = params.set('targetScore', filter.targetScore.toString());
    }
    if (filter.categoryId != null) {
      params = params.set('categoryId', filter.categoryId.toString());
    }
    if (filter.learningFormat) {
      params = params.set('learningFormat', filter.learningFormat);
    }
    if (filter.page != null) {
      params = params.set('page', filter.page.toString());
    }
    if (filter.size != null) {
      params = params.set('size', filter.size.toString());
    }
    if (filter.sortBy) {
      params = params.set('sortBy', filter.sortBy);
    }
    if (filter.sortDir) {
      params = params.set('sortDir', filter.sortDir);
    }

    return this.http.get<ApiResponse<PageResponse<CourseSummary>>>(this.baseUrl, { params });
  }

  getCourseDetail(id: number): Observable<ApiResponse<CourseDetail>> {
    return this.http.get<ApiResponse<CourseDetail>>(`${this.baseUrl}/${id}`);
  }

  getCourseClasses(id: number): Observable<ApiResponse<CourseClass[]>> {
    return this.http.get<ApiResponse<CourseClass[]>>(`${this.baseUrl}/${id}/classes`);
  }

  getClassDetail(classId: number): Observable<ApiResponse<CourseClass>> {
    return this.http.get<ApiResponse<CourseClass>>(`${this.baseUrl}/classes/${classId}`);
  }

  createCourse(payload: CreateCourseRequest): Observable<ApiResponse<CourseDetail>> {
    return this.http.post<ApiResponse<CourseDetail>>(`${environment.apiUrl}/admin/courses`, payload);
  }

  uploadBanner(file: File): Observable<ApiResponse<string>> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ApiResponse<string>>(`${environment.apiUrl}/admin/courses/upload-banner`, formData);
  }

  updateCourse(id: number, payload: UpdateCourseRequest): Observable<ApiResponse<CourseDetail>> {
    return this.http.put<ApiResponse<CourseDetail>>(`${environment.apiUrl}/admin/courses/${id}`, payload);
  }

  deleteCourse(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${environment.apiUrl}/admin/courses/${id}`);
  }

  createClass(courseId: number, payload: CreateClassRequest): Observable<ApiResponse<CourseClass>> {
    return this.http.post<ApiResponse<CourseClass>>(`${environment.apiUrl}/admin/courses/${courseId}/classes`, payload);
  }

  updateClass(classId: number, payload: UpdateClassRequest): Observable<ApiResponse<CourseClass>> {
    return this.http.put<ApiResponse<CourseClass>>(`${environment.apiUrl}/admin/courses/classes/${classId}`, payload);
  }

  updateClassStatus(classId: number, status: 'OPEN' | 'FULL' | 'CANCELLED'): Observable<ApiResponse<CourseClass>> {
    return this.http.patch<ApiResponse<CourseClass>>(
      `${environment.apiUrl}/admin/courses/classes/${classId}/status`,
      null,
      { params: new HttpParams().set('status', status) }
    );
  }

  deleteClass(classId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${environment.apiUrl}/admin/courses/classes/${classId}`);
  }
}

