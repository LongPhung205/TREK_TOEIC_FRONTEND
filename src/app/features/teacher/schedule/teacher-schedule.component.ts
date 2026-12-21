import {ChangeDetectionStrategy, Component, OnInit, computed, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {TeacherService} from '../../../core/services/teacher.service';
import {ScheduledSession} from '../../../core/models/class-management.model';
import {TranslationService} from '../../../core/services/translation.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {hasSessionStarted} from '../../../core/utils/session-time';
import {AdminPageHeaderComponent} from '../../../shared/components/admin-page-header/admin-page-header.component';
import {AdminPageTemplateComponent} from '../../../shared/components/admin-page-template/admin-page-template.component';

export type TimetableMode = 'BY_SHIFT' | 'BY_CLASS';

export interface ScheduleMatrixRow {
  rowId: string;
  title: string;
  subtitle: string;
  tag?: string;
  totalSessions: number;
  cells: {
    date: string;
    dayOfWeekLabel: string;
    sessions: ScheduledSession[];
  }[];
}

@Component({
  selector: 'app-teacher-schedule',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, AdminPageHeaderComponent, AdminPageTemplateComponent],
  templateUrl: './teacher-schedule.component.html',
  styleUrl: './teacher-schedule.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherScheduleComponent implements OnInit {
  readonly hasSessionStarted = hasSessionStarted;
  private readonly teacherService = inject(TeacherService);
  readonly translationService = inject(TranslationService);

  readonly viewMode = signal<TimetableMode>('BY_SHIFT');
  readonly currentDate = signal<string>(new Date().toISOString().substring(0, 10));
  readonly sessions = signal<ScheduledSession[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  // Detail Modal
  readonly selectedSession = signal<ScheduledSession | null>(null);
  readonly isDetailModalOpen = signal<boolean>(false);

  // Computed Week Range (Monday -> Sunday)
  readonly weekRange = computed(() => {
    const curr = new Date(this.currentDate());
    const day = curr.getDay() === 0 ? 7 : curr.getDay(); // Monday = 1, Sunday = 7
    const monday = new Date(curr);
    monday.setDate(curr.getDate() - (day - 1));

    const weekDates: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      weekDates.push(d.toISOString().substring(0, 10));
    }

    return {
      startDate: weekDates[0],
      endDate: weekDates[6],
      dates: weekDates
    };
  });

  // KPIs
  readonly totalSessionsInWeek = computed(() => this.sessions().length);

  readonly totalClassesInWeek = computed(() => {
    const classIds = new Set(this.sessions().map(s => s.classId));
    return classIds.size;
  });

  readonly todaySessionsCount = computed(() => {
    const today = new Date().toISOString().substring(0, 10);
    return this.sessions().filter(s => s.sessionDate === today).length;
  });

  readonly totalTeachingHours = computed(() => {
    let totalMinutes = 0;
    for (const s of this.sessions()) {
      if (s.startTime && s.endTime) {
        const [sh, sm] = s.startTime.split(':').map(Number);
        const [eh, em] = s.endTime.split(':').map(Number);
        const diff = (eh * 60 + em) - (sh * 60 + sm);
        if (diff > 0) totalMinutes += diff;
      }
    }
    return Math.round((totalMinutes / 60) * 10) / 10;
  });

  readonly todaySessions = computed(() => {
    const today = this.toLocalDateString(new Date());
    return this.sessions().filter((session) => session.sessionDate === today)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  });

  readonly nextSession = computed(() => {
    const now = Date.now();
    return this.sessions()
      .filter((session) => session.status !== 'COMPLETED' && session.status !== 'CANCELLED' &&
        Date.parse(`${session.sessionDate}T${session.startTime.length === 5 ? `${session.startTime}:00` : session.startTime}+07:00`) > now)
      .sort((a, b) => `${a.sessionDate}T${a.startTime}`.localeCompare(`${b.sessionDate}T${b.startTime}`))[0] ?? null;
  });

  readonly classLegend = computed(() => {
    const classes = new Map<string, ScheduledSession>();
    for (const session of this.sessions()) {
      if (!classes.has(session.classCode)) classes.set(session.classCode, session);
    }
    return Array.from(classes.values()).sort((a, b) => a.classCode.localeCompare(b.classCode));
  });

  // Matrix Rows
  readonly matrixRows = computed<ScheduleMatrixRow[]>(() => {
    const dates = this.weekRange().dates;
    const allSessions = this.sessions();
    const mode = this.viewMode();

    if (mode === 'BY_SHIFT') {
      const shifts = [
        {
          id: 'MORNING',
          titleKey: 'teacher.scheduleMorning',
          subtitle: '08:00 - 12:00',
          maxStart: '12:00',
          minStart: '00:00'
        },
        {
          id: 'AFTERNOON',
          titleKey: 'teacher.scheduleAfternoon',
          subtitle: '12:00 - 18:00',
          maxStart: '18:00',
          minStart: '12:00'
        },
        {
          id: 'EVENING',
          titleKey: 'teacher.scheduleEvening',
          subtitle: '18:00 - 21:30',
          maxStart: '23:59',
          minStart: '18:00'
        }
      ];

      return shifts.map(sh => {
        const shiftSessions = allSessions.filter(s => {
          const st = s.startTime || '00:00';
          return st >= sh.minStart && st < sh.maxStart;
        });

        const cells = dates.map((dateStr, idx) => ({
          date: dateStr,
          dayOfWeekLabel: this.translationService.translate(this.dayLabelKey(idx)),
          sessions: shiftSessions.filter(s => s.sessionDate === dateStr)
        }));

        return {
          rowId: sh.id,
          title: this.translationService.translate(sh.titleKey),
          subtitle: sh.subtitle,
          totalSessions: shiftSessions.length,
          cells
        };
      });
    } else {
      // Group by Class
      const classMap = new Map<number, { code: string; name: string; format?: string }>();
      for (const s of allSessions) {
        if (!classMap.has(s.classId)) {
          classMap.set(s.classId, {
            code: s.classCode,
            name: s.className || s.classCode,
            format: s.learningFormat || 'ONLINE'
          });
        }
      }

      if (classMap.size === 0) {
        return [];
      }

      return Array.from(classMap.entries()).map(([classId, info]) => {
        const classSessions = allSessions.filter(s => s.classId === classId);
        const cells = dates.map((dateStr, idx) => ({
          date: dateStr,
          dayOfWeekLabel: this.translationService.translate(this.dayLabelKey(idx)),
          sessions: classSessions.filter(s => s.sessionDate === dateStr)
        }));

        return {
          rowId: String(classId),
          title: info.code,
          subtitle: info.name,
          tag: info.format,
          totalSessions: classSessions.length,
          cells
        };
      });
    }
  });

  ngOnInit(): void {
    this.loadSchedule();
  }

  loadSchedule(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const range = this.weekRange();
    this.teacherService.getTeacherSchedule(range.startDate, range.endDate).subscribe({
      next: (res) => {
        this.sessions.set(res.data || []);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to load teacher schedule:', err);
        this.errorMessage.set('teacher.scheduleLoadError');
        this.isLoading.set(false);
      }
    });
  }

  setMode(mode: TimetableMode): void {
    this.viewMode.set(mode);
  }

  prevWeek(): void {
    const d = new Date(this.currentDate());
    d.setDate(d.getDate() - 7);
    this.currentDate.set(d.toISOString().substring(0, 10));
    this.loadSchedule();
  }

  nextWeek(): void {
    const d = new Date(this.currentDate());
    d.setDate(d.getDate() + 7);
    this.currentDate.set(d.toISOString().substring(0, 10));
    this.loadSchedule();
  }

  resetToToday(): void {
    this.currentDate.set(new Date().toISOString().substring(0, 10));
    this.loadSchedule();
  }

  onDatePick(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.value) {
      this.currentDate.set(input.value);
      this.loadSchedule();
    }
  }

  openSessionDetail(session: ScheduledSession): void {
    this.selectedSession.set(session);
    this.isDetailModalOpen.set(true);
  }

  closeSessionDetail(): void {
    this.isDetailModalOpen.set(false);
    this.selectedSession.set(null);
  }

  isToday(dateStr: string): boolean {
    return dateStr === new Date().toISOString().substring(0, 10);
  }

  formatShortDate(dateStr: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}`;
    }
    return dateStr;
  }

  todayDateString(): string {
    return this.toLocalDateString(new Date());
  }

  dayLabelKey(index: number): string {
    return `teacher.scheduleDay${index + 1}`;
  }

  sessionStatusKey(status: string): string {
    const statusKeys: Record<string, string> = {
      SCHEDULED: 'teacher.scheduleStatusScheduled',
      IN_PROGRESS: 'teacher.scheduleStatusStarted',
      COMPLETED: 'teacher.scheduleStatusCompleted',
      CANCELLED: 'teacher.scheduleStatusCancelled'
    };
    return statusKeys[status] ?? 'teacher.scheduleStatusUnknown';
  }

  learningFormatKey(format?: string): string {
    return format === 'OFFLINE' ? 'teacher.scheduleFormatOffline' : 'teacher.scheduleFormatOnline';
  }

  classColorIndex(classCode: string): number {
    const index = this.classLegend().findIndex((session) => session.classCode === classCode);
    return index < 0 ? 0 : index % 6;
  }

  sessionStateKey(session: ScheduledSession): string {
    if (session.status === 'COMPLETED') return 'teacher.scheduleStatusCompleted';
    if (session.status === 'CANCELLED') return 'teacher.scheduleStatusCancelled';
    return this.hasSessionStarted(session.sessionDate, session.startTime)
      ? 'teacher.scheduleStatusStarted'
      : 'teacher.scheduleStatusUpcoming';
  }

  private toLocalDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
