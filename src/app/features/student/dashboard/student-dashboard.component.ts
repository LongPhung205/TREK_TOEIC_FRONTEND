import { ChangeDetectionStrategy, Component, inject, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { StudentDashboardService } from '../../../core/services/student-dashboard.service';
import { StudentDashboard } from '../../../core/models/student-dashboard.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { EnrollmentService } from '../../../core/services/enrollment.service';
import { StudentClassService } from '../../../core/services/student-class.service';
import { StudentClassSession } from '../../../core/models/student-class.model';

@Component({
  selector: 'app-student-dashboard', standalone: true, imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './student-dashboard.component.html', styleUrl: './student-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentDashboardComponent implements OnDestroy {
  readonly Math = Math;
  private readonly dashboardService = inject(StudentDashboardService);
  private readonly enrollmentService = inject(EnrollmentService);
  private readonly studentClassService = inject(StudentClassService);
  readonly data = signal<StudentDashboard | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly activeClassSessions = signal<StudentClassSession[]>([]);
  readonly showClassAlerts = signal(false);
  private classAlertTimer?: ReturnType<typeof setInterval>;
  constructor() {
    this.load();
    this.loadActiveClassSessions();
    this.classAlertTimer = setInterval(() => this.loadActiveClassSessions(), 60_000);
  }
  ngOnDestroy(): void {
    if (this.classAlertTimer) clearInterval(this.classAlertTimer);
  }
  load(): void {
    this.loading.set(true); this.error.set(false);
    this.dashboardService.getDashboard().subscribe({
      next: response => { this.data.set(response.data); this.loading.set(false); },
      error: () => { this.error.set(true); this.loading.set(false); }
    });
  }
  get targetGap(): number | null {
    const d = this.data();
    return d?.targetScore != null && d.currentScore != null ? Math.max(0, d.targetScore - d.currentScore) : null;
  }
  get scoreProgress(): number {
    const d = this.data();
    if (d?.currentScore == null) return 0;
    return Math.max(0, Math.min(100, Math.round(100 * d.currentScore / (d.targetScore || 990))));
  }
  formatMinutes(minutes: number): string {
    const hours = Math.floor(minutes / 60), rest = minutes % 60;
    return hours ? `${hours}${rest ? `:${rest.toString().padStart(2, '0')}` : ''}h` : `${rest}m`;
  }

  planDayFromTaskTitle(title: string | null | undefined): string | null {
    return title?.match(/^Kế hoạch học tập\s*[·-]\s*Ngày\s*(\d+)$/i)?.[1] ?? null;
  }

  toggleClassAlerts(): void { this.showClassAlerts.update(open => !open); }

  private loadActiveClassSessions(): void {
    this.enrollmentService.getMyEnrollments(0, 100).subscribe({
      next: response => {
        const classIds = [...new Set((response.data?.content ?? [])
          .filter(enrollment => enrollment.status === 'PAID' && enrollment.learningFormat === 'ONLINE')
          .map(enrollment => enrollment.classId))];
        if (!classIds.length) {
          this.activeClassSessions.set([]);
          return;
        }

        forkJoin(classIds.map(classId => this.studentClassService.getClassDetails(classId).pipe(catchError(() => of(null)))))
          .subscribe(results => {
            const now = new Date();
            const sessions = results.flatMap(result => result?.data?.sessions ?? [])
              .filter(entry => entry.session.status !== 'CANCELLED' && entry.session.status !== 'COMPLETED'
                && this.isWithinSessionTime(entry.session.sessionDate, entry.session.startTime, entry.session.endTime, now))
              .sort((a, b) => a.session.startTime.localeCompare(b.session.startTime));
            this.activeClassSessions.set(sessions);
          });
      },
      error: () => this.activeClassSessions.set([])
    });
  }

  private isWithinSessionTime(date: string, startTime: string, endTime: string, now: Date): boolean {
    const [year, month, day] = date.split('-').map(Number);
    const [startHour, startMinute] = startTime.split(':').map(Number);
    const [endHour, endMinute] = endTime.split(':').map(Number);
    const start = new Date(year, month - 1, day, startHour, startMinute).getTime();
    const end = new Date(year, month - 1, day, endHour, endMinute).getTime();
    return now.getTime() >= start && now.getTime() < end;
  }
}
