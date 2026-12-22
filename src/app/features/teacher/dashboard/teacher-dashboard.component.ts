import {ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {RouterLink} from '@angular/router';
import {forkJoin, of} from 'rxjs';
import {catchError} from 'rxjs/operators';
import {TeacherService} from '../../../core/services/teacher.service';
import {AttendanceService} from '../../../core/services/attendance.service';
import {TeacherDashboardOverview} from '../../../core/models/teacher.model';
import {AtRiskStudent} from '../../../core/models/attendance.model';
import {UserStateService} from '../../../core/services/user-state.service';
import {TranslationService} from '../../../core/services/translation.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {ScheduledSession} from '../../../core/models/class-management.model';
import {AdminStatItem, AdminStatsSectionComponent} from '../../../shared/components/admin-stats-section/admin-stats-section.component';
import {AdminPageHeaderComponent} from '../../../shared/components/admin-page-header/admin-page-header.component';
import {AdminPageTemplateComponent} from '../../../shared/components/admin-page-template/admin-page-template.component';

@Component({
  selector: 'app-teacher-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe, AdminStatsSectionComponent, AdminPageHeaderComponent, AdminPageTemplateComponent],
  templateUrl: './teacher-dashboard.component.html',
  styleUrl: './teacher-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherDashboardComponent implements OnInit, OnDestroy {
  private readonly teacherService = inject(TeacherService);
  private readonly attendanceService = inject(AttendanceService);
  readonly userState = inject(UserStateService);
  readonly translationService = inject(TranslationService);

  readonly overview = signal<TeacherDashboardOverview | null>(null);
  readonly dashboardSummaryItems = computed<AdminStatItem[]>(() => {
    const data = this.overview();
    if (!data) return [];
    const items: AdminStatItem[] = [
      {labelKey: 'teacher.kpiActiveClasses', value: data.kpi.activeClassesCount, icon: 'classes', tone: 'primary'},
      {labelKey: 'teacher.kpiTotalStudents', value: data.kpi.totalStudentsCount, icon: 'learners', tone: 'success'},
      {labelKey: 'teacher.kpiCompletionRate', value: data.kpi.completedSessionsCount, icon: 'book', tone: 'info'},
      {labelKey: 'teacher.kpiWeeklySessions', value: data.kpi.weeklySessionsCount, icon: 'calendar', tone: 'warning'}
    ];
    return items;
  });
  readonly atRiskStudents = signal<AtRiskStudent[]>([]);
  readonly showAtRiskStudents = signal(false);
  readonly isLoading = signal<boolean>(true);
  readonly loadError = signal<string | null>(null);
  readonly showClassAlerts = signal(false);
  private readonly readAlertIds = signal<ReadonlySet<string>>(new Set());
  private readonly clockTick = signal(Date.now());
  readonly activeTeachingSessions = computed(() => {
    this.clockTick();
    const now = new Date();
    return (this.overview()?.todaySessions ?? []).filter(session => this.isSessionInProgress(session, now));
  });
  readonly unreadClassAlertCount = computed(() =>
    this.activeTeachingSessions().filter(session => !this.isClassAlertRead(session)).length
  );
  readonly unreadAtRiskCount = computed(() =>
    this.atRiskStudents().filter(student => !this.isAtRiskAlertRead(student)).length
  );
  private classAlertTimer?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    this.loadReadAlerts();
    this.loadOverview();
    this.classAlertTimer = setInterval(() => this.clockTick.set(Date.now()), 30_000);
  }

  ngOnDestroy(): void {
    if (this.classAlertTimer) clearInterval(this.classAlertTimer);
  }

  toggleClassAlerts(): void {
    this.showClassAlerts.update(open => !open);
  }

  toggleAtRiskStudents(): void {
    this.showAtRiskStudents.update(open => !open);
  }

  isClassAlertRead(session: ScheduledSession): boolean {
    return this.readAlertIds().has(`class:${session.id}`);
  }

  isAtRiskAlertRead(student: AtRiskStudent): boolean {
    return this.readAlertIds().has(this.atRiskAlertId(student));
  }

  markClassAlertRead(session: ScheduledSession): void {
    this.markAlertRead(`class:${session.id}`);
  }

  markAtRiskAlertRead(student: AtRiskStudent): void {
    this.markAlertRead(this.atRiskAlertId(student));
  }

  private atRiskAlertId(student: AtRiskStudent): string {
    return `risk:${student.courseClassId}:${student.studentId}:${student.riskLevel}:${student.consecutiveAbsences}`;
  }

  private alertStorageKey(): string | null {
    const accountId = this.userState.currentUser()?.id;
    return accountId == null ? null : `trek_teacher_read_alerts_${accountId}`;
  }

  private loadReadAlerts(): void {
    const key = this.alertStorageKey();
    if (!key) return;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(saved)) {
        this.readAlertIds.set(new Set(saved.filter((id): id is string => typeof id === 'string')));
      }
    } catch {
      this.readAlertIds.set(new Set());
    }
  }

  private markAlertRead(id: string): void {
    if (this.readAlertIds().has(id)) return;
    const updated = new Set(this.readAlertIds());
    updated.add(id);
    this.readAlertIds.set(updated);
    const key = this.alertStorageKey();
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify([...updated]));
    } catch {
      // The badge still updates when browser storage is unavailable.
    }
  }

  classStatusKey(status: string): string {
    const statusKeys: Record<string, string> = {
      OPEN: 'teacher.classStatusOpen',
      IN_PROGRESS: 'teacher.classStatusInProgress',
      FULL: 'teacher.classStatusFull',
      CLOSED: 'teacher.classStatusClosed'
    };
    return statusKeys[status] ?? 'teacher.classStatusUnknown';
  }

  private isSessionInProgress(session: ScheduledSession, now: Date): boolean {
    if (session.status === 'COMPLETED' || session.status === 'CANCELLED') return false;
    const [year, month, day] = session.sessionDate.split('-').map(Number);
    const [startHour, startMinute] = session.startTime.split(':').map(Number);
    const [endHour, endMinute] = session.endTime.split(':').map(Number);
    const start = new Date(year, month - 1, day, startHour, startMinute).getTime();
    const end = new Date(year, month - 1, day, endHour, endMinute).getTime();
    return now.getTime() >= start && now.getTime() < end;
  }

  loadOverview(): void {
    this.isLoading.set(true);
    this.loadError.set(null);

    this.teacherService.getDashboardOverview().subscribe({
      next: (res) => {
        this.overview.set(res.data);
        this.isLoading.set(false);
        if (res.data?.assignedClasses && res.data.assignedClasses.length > 0) {
          this.loadAtRiskStudents(res.data.assignedClasses.map((c) => c.classId));
        } else {
          this.atRiskStudents.set([]);
        }
      },
      error: (err) => {
        const msg = err.error?.message || 'Không thể tải dữ liệu tổng quan giảng viên';
        this.loadError.set(msg);
        this.isLoading.set(false);
      }
    });
  }

  private loadAtRiskStudents(classIds: number[]): void {
    const calls = classIds.map((cid) =>
      this.attendanceService.getAtRiskStudents(cid).pipe(
        catchError(() => of({data: []}))
      )
    );

    forkJoin(calls).subscribe({
      next: (results) => {
        const aggregated: AtRiskStudent[] = [];
        results.forEach((res) => {
          if (res.data) {
            const actualRiskStudents = res.data.filter((st) => st.riskLevel && st.riskLevel !== 'SAFE');
            aggregated.push(...actualRiskStudents);
          }
        });
        this.atRiskStudents.set(aggregated);
      }
    });
  }
}
