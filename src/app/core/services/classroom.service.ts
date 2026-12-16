import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { PageResponse } from '../models/page-response.model';
import {
  Campus,
  CampusItem,
  Classroom,
  ClassroomFilter,
  ClassroomStats,
  CreateCampusRequest,
  CreateClassroomRequest,
  RoomType,
  UpdateCampusRequest,
  UpdateClassroomRequest
} from '../models/classroom.model';

@Injectable({
  providedIn: 'root'
})
export class ClassroomService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admin/classrooms`;
  private readonly campusBaseUrl = `${environment.apiUrl}/admin/campuses`;

  // ==========================================
  // CAMPUS MANAGEMENT APIS
  // ==========================================
  getCampuses(keyword?: string, status?: string): Observable<ApiResponse<CampusItem[]>> {
    let params = new HttpParams();
    if (keyword && keyword.trim()) {
      params = params.set('keyword', keyword.trim());
    }
    if (status && status !== 'ALL') {
      params = params.set('status', status);
    }
    return this.http.get<ApiResponse<CampusItem[]>>(this.campusBaseUrl, { params });
  }

  getCampusById(id: number): Observable<ApiResponse<CampusItem>> {
    return this.http.get<ApiResponse<CampusItem>>(`${this.campusBaseUrl}/${id}`);
  }

  createCampus(request: CreateCampusRequest): Observable<ApiResponse<CampusItem>> {
    return this.http.post<ApiResponse<CampusItem>>(this.campusBaseUrl, request);
  }

  uploadCampusImage(file: File): Observable<ApiResponse<string>> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ApiResponse<string>>(`${this.campusBaseUrl}/upload-image`, formData);
  }

  updateCampus(id: number, request: UpdateCampusRequest): Observable<ApiResponse<CampusItem>> {
    return this.http.put<ApiResponse<CampusItem>>(`${this.campusBaseUrl}/${id}`, request);
  }

  deleteCampus(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.campusBaseUrl}/${id}`);
  }

  // ==========================================
  // CLASSROOM MANAGEMENT APIS
  // ==========================================

  getClassrooms(
    filter: ClassroomFilter = {},
    page = 0,
    size = 10,
    sortBy = 'code',
    sortDir = 'ASC'
  ): Observable<ApiResponse<PageResponse<Classroom>>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString())
      .set('sortBy', sortBy)
      .set('sortDir', sortDir);

    if (filter.keyword) {
      params = params.set('keyword', filter.keyword.trim());
    }
    if (filter.campus) {
      params = params.set('campus', filter.campus);
    }
    if (filter.roomType) {
      params = params.set('roomType', filter.roomType);
    }
    if (filter.status) {
      params = params.set('status', filter.status);
    }
    if (filter.minCapacity && filter.minCapacity > 0) {
      params = params.set('minCapacity', filter.minCapacity.toString());
    }

    return this.http.get<ApiResponse<PageResponse<Classroom>>>(this.baseUrl, { params });
  }

  getStats(): Observable<ApiResponse<ClassroomStats>> {
    return this.http.get<ApiResponse<ClassroomStats>>(`${this.baseUrl}/stats`);
  }

  getAvailableClassrooms(
    campus?: Campus,
    roomType?: RoomType,
    minCapacity?: number
  ): Observable<ApiResponse<Classroom[]>> {
    let params = new HttpParams();
    if (campus) params = params.set('campus', campus);
    if (roomType) params = params.set('roomType', roomType);
    if (minCapacity && minCapacity > 0) params = params.set('minCapacity', minCapacity.toString());

    return this.http.get<ApiResponse<Classroom[]>>(`${this.baseUrl}/available`, { params });
  }

  getClassroomById(id: number): Observable<ApiResponse<Classroom>> {
    return this.http.get<ApiResponse<Classroom>>(`${this.baseUrl}/${id}`);
  }

  createClassroom(request: CreateClassroomRequest): Observable<ApiResponse<Classroom>> {
    return this.http.post<ApiResponse<Classroom>>(this.baseUrl, request);
  }

  updateClassroom(id: number, request: UpdateClassroomRequest): Observable<ApiResponse<Classroom>> {
    return this.http.put<ApiResponse<Classroom>>(`${this.baseUrl}/${id}`, request);
  }

  deleteClassroom(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.baseUrl}/${id}`);
  }
}
