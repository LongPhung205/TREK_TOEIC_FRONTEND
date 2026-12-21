import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { StudentClassDetails, StudentClassSession } from '../../../core/models/student-class.model';
import { EnrollmentService } from '../../../core/services/enrollment.service';
import { StudentClassService } from '../../../core/services/student-class.service';
import { TranslationService } from '../../../core/services/translation.service';

type StudySlot = 'morning' | 'afternoon' | 'evening';

@Component({
  selector: 'app-student-classes', standalone: true, imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './student-classes.component.html', styleUrl: './student-classes.component.scss'
})
export class StudentClassesComponent implements OnDestroy {
  private readonly enrollmentApi = inject(EnrollmentService);
  private readonly classesApi = inject(StudentClassService);
  private readonly i18n = inject(TranslationService);
  readonly classes = signal<StudentClassDetails[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly selectedClassId = signal<number | null>(null);
  readonly weekOffset = signal(0);
  private readonly clockTick = signal(Date.now());
  private readonly clockTimer: ReturnType<typeof setInterval>;
  readonly slots: StudySlot[] = ['morning', 'afternoon', 'evening'];
  readonly selectedClass = computed(() => this.classes().find(item => item.classId === this.selectedClassId()) ?? this.classes()[0] ?? null);
  readonly classSessions = computed(() => (this.selectedClass()?.sessions ?? []).filter(item => item.session.status !== 'CANCELLED'));
  readonly totalSessions = computed(() => this.classSessions().length);
  readonly attendedSessions = computed(() => this.classSessions().filter(item => this.isAttended(item)).length);
  readonly absentSessions = computed(() => this.classSessions().filter(item => this.isAbsent(item)).length);
  readonly completedSessions = computed(() => this.classSessions().filter(item => this.isFinished(item)).length);
  readonly missedSessions = computed(() => this.classSessions().filter(item => this.isFinished(item) && !this.isAttended(item) && !this.isAbsent(item)).length);
  readonly pendingSessions = computed(() => this.classSessions().filter(item => !this.isFinished(item) && !this.isAttended(item) && !this.isAbsent(item)).length);
  readonly attendancePercent = computed(() => this.completedSessions() ? Math.round(this.attendedSessions() * 100 / this.completedSessions()) : 0);
  get upcomingTeacherName(): string {
    const first = this.upcomingSessions()[0];
    return first?.session.teacherName || this.i18n.translate('student.waitingTeacher');
  }

  constructor() {
    this.load();
    this.clockTimer = setInterval(() => this.clockTick.set(Date.now()), 30_000);
  }

  ngOnDestroy(): void { clearInterval(this.clockTimer); }

  load(): void {
    this.loading.set(true); this.error.set(false);
    this.enrollmentApi.getMyEnrollments(0, 100).subscribe({
      next: response => {
        const paid = [...new Map((response.data?.content ?? []).filter(item => item.status === 'PAID' && item.learningFormat === 'ONLINE').map(item => [item.classId, item])).values()];
        if (!paid.length) { this.classes.set([]); this.selectedClassId.set(null); this.loading.set(false); return; }
        forkJoin(paid.map(item => this.classesApi.getClassDetails(item.classId))).subscribe({
          next: details => {
            const classes = details.map(result => result.data).filter((item): item is StudentClassDetails => !!item);
            this.classes.set(classes);
            this.selectedClassId.set(classes.find(item => item.classId === this.selectedClassId())?.classId ?? classes[0]?.classId ?? null);
            this.loading.set(false);
          },
          error: () => { this.loading.set(false); this.error.set(true); }
        });
      },
      error: () => { this.loading.set(false); this.error.set(true); }
    });
  }

  selectClass(value: string): void { this.selectedClassId.set(Number(value)); }
  moveWeek(amount: number): void { this.weekOffset.update(value => value + amount); }
  resetWeek(): void { this.weekOffset.set(0); }

  weekDays(): { date: Date; key: string; weekday: string; dateLabel: string; isToday: boolean }[] {
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const day = monday.getDay();
    monday.setDate(monday.getDate() + (day === 0 ? -6 : 1 - day) + this.weekOffset() * 7);
    const locale = this.i18n.currentLang() === 'vi' ? 'vi-VN' : 'en-US';
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
      return {
        date,
        key: this.toDateKey(date),
        weekday: new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date),
        dateLabel: new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' }).format(date),
        isToday: this.toDateKey(date) === this.toDateKey(now)
      };
    });
  }

  weekRange(): string {
    const days = this.weekDays();
    const locale = this.i18n.currentLang() === 'vi' ? 'vi-VN' : 'en-US';
    const fmt = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
    return `${fmt.format(days[0].date)} – ${fmt.format(days[6].date)}`;
  }

  formatMonth(value: string): string {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    const locale = this.i18n.currentLang() === 'vi' ? 'vi-VN' : 'en-US';
    return new Intl.DateTimeFormat(locale, { month: 'short' }).format(date);
  }

  sessionsForCell(dateKey: string, slot: StudySlot): StudentClassSession[] {
    return this.classSessions().filter(entry => entry.session.sessionDate === dateKey && this.sessionSlot(entry) === slot);
  }

  sessionSlot(entry: StudentClassSession): StudySlot {
    const hour = Number(entry.session.startTime.split(':')[0]);
    return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  }

  statusKey(entry: StudentClassSession): string {
    if (this.joinable(entry)) return 'student.roomOpen';
    if (this.isAttended(entry)) return 'student.classStatus.attended';
    if (this.isAbsent(entry)) return 'student.classStatus.absent';
    if (this.isFinished(entry)) return 'student.classStatus.missed';
    return 'student.classStatus.scheduled';
  }

  statusClass(entry: StudentClassSession): string {
    if (this.joinable(entry)) return 'open';
    if (this.isAttended(entry)) return 'attended';
    if (this.isAbsent(entry)) return 'absent';
    if (this.isFinished(entry)) return 'missed';
    return 'scheduled';
  }

  upcomingSessions(): StudentClassSession[] {
    const today = this.toDateKey(new Date());
    return this.classSessions().filter(item => item.session.sessionDate >= today && item.session.status !== 'COMPLETED')
      .sort((a, b) => `${a.session.sessionDate} ${a.session.startTime}`.localeCompare(`${b.session.sessionDate} ${b.session.startTime}`)).slice(0, 4);
  }

  pastSessions(): StudentClassSession[] {
    return this.classSessions().filter(item => this.isFinished(item))
      .sort((a, b) => `${b.session.sessionDate} ${b.session.startTime}`.localeCompare(`${a.session.sessionDate} ${a.session.startTime}`)).slice(0, 4);
  }

  joinable(entry: StudentClassSession): boolean {
    return entry.roomOpen && entry.session.status !== 'CANCELLED' && entry.session.status !== 'COMPLETED';
  }

  canEnterLobby(entry: StudentClassSession): boolean {
    return entry.session.status === 'SCHEDULED';
  }

  attendanceLabel(status?: string | null): string { return status ? `student.attendance.${status}` : 'student.attendancePending'; }
  trackClass(_: number, item: StudentClassDetails): number { return item.classId; }
  trackSession(_: number, item: StudentClassSession): number { return item.session.id; }

  isAttended(entry: StudentClassSession): boolean {
    return ['PRESENT', 'LATE', 'LEFT_EARLY'].includes(entry.attendanceStatus ?? '');
  }
  isAbsent(entry: StudentClassSession): boolean {
    return ['ABSENT_UNEXCUSED', 'ABSENT_EXCUSED'].includes(entry.attendanceStatus ?? '');
  }
  isFinished(entry: StudentClassSession): boolean {
    this.clockTick();
    if (entry.session.status === 'COMPLETED') return true;
    const [year, month, day] = entry.session.sessionDate.split('-').map(Number);
    const [hour, minute] = entry.session.endTime.split(':').map(Number);
    const endTime = new Date(year, month - 1, day, hour, minute);
    return endTime.getTime() <= Date.now();
  }
  private toDateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
