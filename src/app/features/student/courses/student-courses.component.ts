import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { EnrollmentResponse } from '../../../core/models/enrollment.model';
import { StudentClassDetails } from '../../../core/models/student-class.model';
import { EnrollmentService } from '../../../core/services/enrollment.service';
import { StudentClassService } from '../../../core/services/student-class.service';

type CourseFilter = 'ALL' | 'STUDYING' | 'COMPLETED' | 'NOT_STARTED';

@Component({
  selector: 'app-student-courses', standalone: true, imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './student-courses.component.html', styleUrl: './student-courses.component.scss'
})
export class StudentCoursesComponent {
  private readonly enrollmentApi = inject(EnrollmentService);
  private readonly classApi = inject(StudentClassService);
  readonly enrollments = signal<EnrollmentResponse[]>([]);
  readonly classDetails = signal<Record<number, StudentClassDetails>>({});
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly filter = signal<CourseFilter>('ALL');
  constructor() { this.load(); }
  load(): void {
    this.loading.set(true); this.error.set(false);
    this.enrollmentApi.getMyEnrollments(0, 100).subscribe({
      next: result => {
        const enrollments = result.data?.content ?? []; this.enrollments.set(enrollments);
        const classIds = [...new Set(enrollments.filter(item => item.status === 'PAID').map(item => item.classId))];
        if (!classIds.length) { this.loading.set(false); return; }
        forkJoin(classIds.map(id => this.classApi.getClassDetails(id).pipe(catchError(() => of(null))))).subscribe({
          next: responses => {
            const map: Record<number, StudentClassDetails> = {};
            responses.forEach(response => { const data = response?.data; if (data) map[data.classId] = data; });
            this.classDetails.set(map); this.loading.set(false);
          }, error: () => { this.loading.set(false); this.error.set(true); }
        });
      }, error: () => { this.loading.set(false); this.error.set(true); }
    });
  }
  statusKey(status: string): string { return `student.enrollment.${status}`; }
  details(id: number): StudentClassDetails | undefined { return this.classDetails()[id]; }
  setFilter(filter: CourseFilter): void { this.filter.set(filter); }
  filteredEnrollments(): EnrollmentResponse[] {
    return this.enrollments().filter(item => this.filter() === 'ALL' || this.courseState(item) === this.filter());
  }
  filterCount(filter: CourseFilter): number {
    return filter === 'ALL' ? this.enrollments().length : this.enrollments().filter(item => this.courseState(item) === filter).length;
  }
  courseState(item: EnrollmentResponse): CourseFilter {
    if (item.status !== 'PAID') return 'NOT_STARTED';
    const sessions = this.details(item.classId)?.sessions ?? [];
    if (sessions.length && sessions.every(session => session.session.status === 'COMPLETED')) return 'COMPLETED';
    const start = Date.parse(item.startDate);
    if (!sessions.length && Number.isFinite(start) && start > Date.now()) return 'NOT_STARTED';
    return 'STUDYING';
  }
  progress(item: EnrollmentResponse): number {
    const sessions = this.details(item.classId)?.sessions ?? [];
    if (!sessions.length) return 0;
    return Math.round(sessions.filter(session => session.session.status === 'COMPLETED').length * 100 / sessions.length);
  }
  completedSessionCount(item: EnrollmentResponse): number {
    return (this.details(item.classId)?.sessions ?? []).filter(session => session.session.status === 'COMPLETED').length;
  }
  endDate(item: EnrollmentResponse): string | null {
    const sessions = this.details(item.classId)?.sessions ?? [];
    const dates = sessions.map(session => session.session.sessionDate).filter(Boolean).sort();
    return dates.length ? dates[dates.length - 1] : null;
  }
  stateKey(item: EnrollmentResponse): string {
    const state = this.courseState(item);
    return state === 'STUDYING' ? 'student.courseStateStudying' : state === 'COMPLETED' ? 'student.courseStateCompleted' : 'student.courseStateNotStarted';
  }
  courseArt(item: EnrollmentResponse): string {
    const name = item.courseName.toLowerCase();
    if (name.includes('listen')) return 'headphones';
    if (name.includes('read')) return 'menu_book';
    if (name.includes('test') || name.includes('mock')) return 'fact_check';
    if (name.includes('grammar') || name.includes('vocab')) return 'spellcheck';
    return 'school';
  }
  courseTone(item: EnrollmentResponse): string {
    const name = item.courseName.toLowerCase();
    if (name.includes('listen')) return 'blue';
    if (name.includes('read')) return 'purple';
    if (name.includes('test') || name.includes('mock')) return 'green';
    if (name.includes('grammar') || name.includes('vocab')) return 'orange';
    return 'cyan';
  }
}
