import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {forkJoin, of} from 'rxjs';
import {catchError, map} from 'rxjs/operators';
import {AttendanceService} from '../../../../core/services/attendance.service';
import {TeacherService} from '../../../../core/services/teacher.service';
import {ScheduledSession} from '../../../../core/models/class-management.model';
import {TranslationService} from '../../../../core/services/translation.service';
import {
  AttendanceAdjustmentItem,
  AttendanceRecordDetail,
  TeacherAttendanceApiService
} from '../services/teacher-attendance-api.service';
import {AdjustmentModalComponent} from '../modals/adjustment-modal.component';
import {TranslatePipe} from '../../../../core/pipes/translate.pipe';
import {AdminPageHeaderComponent} from '../../../../shared/components/admin-page-header/admin-page-header.component';
import {AdminPageTemplateComponent} from '../../../../shared/components/admin-page-template/admin-page-template.component';

interface CalendarDay {
  date: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  sessions: MarkedClassSession[];
  markedCount: number;
  unmarkedCount: number;
  upcomingCount: number;
  failedCount: number;
}

interface SessionAttendanceLookup {
  session: ScheduledSession;
  recordedStudentCount: number;
  failed: boolean;
}

interface MarkedClassSession {
  session: ScheduledSession;
  recordedStudentCount: number;
  marked: boolean;
  failed: boolean;
  isNotDue: boolean;
}

@Component({
  selector: 'app-teacher-history',
  standalone: true,
  imports: [CommonModule, TranslatePipe, AdjustmentModalComponent, AdminPageHeaderComponent, AdminPageTemplateComponent],
  templateUrl: './teacher-history.component.html',
  styleUrls: ['./teacher-history.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherHistoryComponent {
  private readonly teacherService = inject(TeacherService);
  private readonly attendanceService = inject(AttendanceService);
  private readonly apiService = inject(TeacherAttendanceApiService);
  private readonly translationService = inject(TranslationService);

  readonly selectedYear = signal(new Date().getFullYear());
  readonly selectedMonth = signal(new Date().getMonth() + 1);
  readonly selectedDate = signal(this.toDateKey(new Date()));
  readonly isLoading = signal(true);
  readonly hasLoadError = signal(false);
  readonly hasLookupWarnings = signal(false);
  readonly activeTab = signal<'calendar' | 'records' | 'adjustments'>('calendar');
  readonly classSessions = signal<MarkedClassSession[]>([]);
  readonly records = signal<AttendanceRecordDetail[]>([]);
  readonly adjustments = signal<AttendanceAdjustmentItem[]>([]);
  readonly isRecordsLoading = signal(true);
  readonly selectedRecordForAdjustment = signal<AttendanceRecordDetail | null>(null);

  private requestVersion = 0;

  readonly calendarDays = computed<CalendarDay[]>(() => {
    const year = this.selectedYear();
    const month = this.selectedMonth();
    const sessionsByDate = new Map<string, MarkedClassSession[]>();
    for (const marked of this.classSessions()) {
      const sessions = sessionsByDate.get(marked.session.sessionDate) ?? [];
      sessions.push(marked);
      sessionsByDate.set(marked.session.sessionDate, sessions);
    }

    const firstDay = new Date(year, month - 1, 1);
    const mondayOffset = (firstDay.getDay() + 6) % 7;
    const gridStart = new Date(year, month - 1, 1 - mondayOffset);
    const dayCount = Math.ceil((mondayOffset + new Date(year, month, 0).getDate()) / 7) * 7;
    const today = this.toDateKey(new Date());

    return Array.from({length: dayCount}, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      const dateKey = this.toDateKey(date);
      return {
        date: dateKey,
        dayNumber: date.getDate(),
        isCurrentMonth: date.getMonth() + 1 === month,
        isToday: dateKey === today,
        sessions: sessionsByDate.get(dateKey) ?? [],
        markedCount: (sessionsByDate.get(dateKey) ?? []).filter(session => session.marked).length,
        unmarkedCount: (sessionsByDate.get(dateKey) ?? []).filter(session => !session.marked && !session.failed && !session.isNotDue).length,
        upcomingCount: (sessionsByDate.get(dateKey) ?? []).filter(session => session.isNotDue).length,
        failedCount: (sessionsByDate.get(dateKey) ?? []).filter(session => session.failed).length
      };
    });
  });

  readonly selectedDaySessions = computed(() =>
    this.classSessions()
      .filter(marked => marked.session.sessionDate === this.selectedDate())
      .sort((a, b) => a.session.startTime.localeCompare(b.session.startTime))
  );

  readonly monthTitle = computed(() => new Intl.DateTimeFormat(
    this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN',
    {month: 'long', year: 'numeric'}
  ).format(new Date(this.selectedYear(), this.selectedMonth() - 1, 1)));

  constructor() {
    this.loadMonth();
    this.loadShiftHistory();
    this.loadAdjustments();
  }

  loadMonth(): void {
    const requestVersion = ++this.requestVersion;
    this.isLoading.set(true);
    this.hasLoadError.set(false);
    this.hasLookupWarnings.set(false);

    const year = this.selectedYear();
    const month = this.selectedMonth();
    const startDate = this.toDateKey(new Date(year, month - 1, 1));
    const endDate = this.toDateKey(new Date(year, month, 0));

    this.teacherService.getTeacherSchedule(startDate, endDate).subscribe({
      next: response => {
        if (requestVersion !== this.requestVersion) return;
        const sessions = response.data ?? [];
        if (!sessions.length) {
          this.classSessions.set([]);
          this.isLoading.set(false);
          return;
        }

        forkJoin(sessions.map(session => this.attendanceService
          .getSessionAttendance(session.classId, session.sessionNumber)
          .pipe(
            map(result => ({
              session,
              recordedStudentCount: result.data?.attendances?.filter(item => item.id != null || item.markedAt != null).length ?? 0,
              failed: false
            })),
            catchError(() => of({session, recordedStudentCount: 0, failed: true}))
          )))
          .subscribe(results => {
            if (requestVersion !== this.requestVersion) return;
            const lookups = results as SessionAttendanceLookup[];
            this.classSessions.set(lookups.map(result => ({
              session: result.session,
              recordedStudentCount: result.recordedStudentCount,
              marked: result.recordedStudentCount > 0,
              failed: result.failed,
              isNotDue: this.isAttendanceNotDue(result.session)
            })));
            this.hasLookupWarnings.set(lookups.some(result => result.failed));
            this.isLoading.set(false);
          });
      },
      error: () => {
        if (requestVersion !== this.requestVersion) return;
        this.classSessions.set([]);
        this.hasLoadError.set(true);
        this.isLoading.set(false);
      }
    });
  }

  loadAdjustments(): void {
    this.apiService.getMyAdjustments().subscribe({
      next: response => this.adjustments.set(response.data ?? []),
      error: () => this.adjustments.set([])
    });
  }

  loadShiftHistory(): void {
    this.isRecordsLoading.set(true);
    this.apiService.getHistory(this.selectedYear(), this.selectedMonth()).subscribe({
      next: response => {
        this.records.set(response.data ?? []);
        this.isRecordsLoading.set(false);
      },
      error: () => {
        this.records.set([]);
        this.isRecordsLoading.set(false);
      }
    });
  }

  previousMonth(): void {
    const date = new Date(this.selectedYear(), this.selectedMonth() - 2, 1);
    this.setMonth(date);
  }

  nextMonth(): void {
    const date = new Date(this.selectedYear(), this.selectedMonth(), 1);
    this.setMonth(date);
  }

  goToCurrentMonth(): void {
    const today = new Date();
    this.selectedDate.set(this.toDateKey(today));
    this.setMonth(today);
  }

  selectDay(day: CalendarDay): void {
    this.selectedDate.set(day.date);
    if (!day.isCurrentMonth) {
      const [year, month] = day.date.split('-').map(Number);
      this.setMonth(new Date(year, month - 1, 1));
    }
  }

  openAdjustmentModal(record: AttendanceRecordDetail): void {
    this.selectedRecordForAdjustment.set(record);
  }

  closeAdjustmentModal(): void {
    this.selectedRecordForAdjustment.set(null);
  }

  onAdjustmentSubmitted(): void {
    this.selectedRecordForAdjustment.set(null);
    this.loadShiftHistory();
    this.loadAdjustments();
  }

  attendanceStatusKey(status: string): string {
    const keys: Record<string, string> = {
      VALID: 'teacher.attendanceHistory.shiftStatusValid',
      LATE: 'teacher.attendanceHistory.shiftStatusLate',
      EARLY_DEPARTURE: 'teacher.attendanceHistory.shiftStatusEarly',
      MISSED_CHECKOUT: 'teacher.attendanceHistory.shiftStatusMissedCheckout',
      INVALID: 'teacher.attendanceHistory.shiftStatusInvalid',
      PENDING: 'teacher.attendanceHistory.shiftStatusPending'
    };
    return keys[status] ?? 'teacher.attendanceHistory.shiftStatusUnknown';
  }

  getAdjustmentTypeKey(type: string): string {
    const keys: Record<string, string> = {
      FORGOT_CHECK_IN: 'teacher.attendanceHistory.adjustmentForgotCheckIn',
      FORGOT_CHECK_OUT: 'teacher.attendanceHistory.adjustmentForgotCheckOut',
      TECHNICAL_ERROR: 'teacher.attendanceHistory.adjustmentTechnicalError',
      LOCATION_MISMATCH: 'teacher.attendanceHistory.adjustmentLocationMismatch'
    };
    return keys[type] ?? 'teacher.attendanceHistory.adjustmentOther';
  }

  getApprovalStatusKey(status: string): string {
    const keys: Record<string, string> = {
      PENDING: 'teacher.attendanceHistory.approvalPending',
      APPROVED: 'teacher.attendanceHistory.approvalApproved',
      REJECTED: 'teacher.attendanceHistory.approvalRejected'
    };
    return keys[status] ?? 'teacher.attendanceHistory.approvalUnknown';
  }

  private setMonth(date: Date): void {
    this.selectedYear.set(date.getFullYear());
    this.selectedMonth.set(date.getMonth() + 1);
    if (this.selectedDate().slice(0, 7) !== this.toDateKey(date).slice(0, 7)) {
      this.selectedDate.set(this.toDateKey(new Date(date.getFullYear(), date.getMonth(), 1)));
    }
    this.loadMonth();
    this.loadShiftHistory();
  }

  private toDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private isAttendanceNotDue(session: ScheduledSession): boolean {
    const sessionStart = new Date(`${session.sessionDate}T${session.startTime}`);
    return !Number.isNaN(sessionStart.getTime()) && sessionStart.getTime() > Date.now();
  }

}
