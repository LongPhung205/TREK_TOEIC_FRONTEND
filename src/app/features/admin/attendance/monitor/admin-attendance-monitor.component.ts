import {ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {CommonModule} from '@angular/common';
import {TranslatePipe} from '../../../../core/pipes/translate.pipe';
import {FormsModule} from '@angular/forms';
import {
  AdminAttendanceApiService,
  CalendarShift,
  CalendarTeacher,
  CampusItem
} from '../services/admin-attendance-api.service';
import {
  AttendanceAdjustmentItem,
  AttendanceRecordDetail
} from '../../../teacher/attendance/services/teacher-attendance-api.service';
import {ReviewAdjustmentModalComponent} from '../modals/review-adjustment-modal.component';
import {TranslationService} from '../../../../core/services/translation.service';
import {ActivatedRoute, Router} from '@angular/router';
import {interval} from 'rxjs';

import { AdminPageHeaderComponent } from '../../../../shared/components/admin-page-header/admin-page-header.component';
import { AdminPageTemplateComponent } from '../../../../shared/components/admin-page-template/admin-page-template.component';
import { AdminPaginationComponent } from '../../../../shared/components/admin-pagination/admin-pagination.component';
import { AdminStatItem, AdminStatsSectionComponent } from '../../../../shared/components/admin-stats-section/admin-stats-section.component';

@Component({
  selector: 'app-admin-attendance-monitor',
  standalone: true,
  imports: [AdminPageHeaderComponent, AdminPageTemplateComponent, AdminPaginationComponent, AdminStatsSectionComponent, CommonModule, FormsModule, ReviewAdjustmentModalComponent, TranslatePipe],
  templateUrl: './admin-attendance-monitor.component.html',
  styleUrls: ['./admin-attendance-monitor.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminAttendanceMonitorComponent implements OnInit {

  private readonly apiService = inject(AdminAttendanceApiService);
  private readonly translationService = inject(TranslationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly activeTab = signal<'records' | 'adjustments'>('records');
  readonly isLoading = signal<boolean>(false);
  readonly isExporting = signal<boolean>(false);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Campuses
  readonly campuses = signal<CampusItem[]>([]);

  // Filter models
  selectedCampusId: number | null = null;
  selectedStatus = '';
  fromDate = '';
  toDate = '';
  readonly calendarMode = signal<'day' | 'week' | 'month'>('week');
  readonly now = signal(new Date());
  readonly calendarShifts = signal<CalendarShift[]>([]);
  readonly periodOverview = computed(() => {
    const now = this.now().getTime();
    const shifts = this.calendarShifts();
    const hasPasskeyIssue = (shift: CalendarShift) => !!shift.attendanceRecord?.checkInTime && !shift.attendanceRecord.checkInUserVerified;
    const onTime = shifts.filter(shift => shift.attendanceRecord?.attendanceStatus === 'VALID' && !hasPasskeyIssue(shift)).length;
    const late = shifts.filter(shift => shift.attendanceRecord?.attendanceStatus === 'LATE' && !hasPasskeyIssue(shift)).length;
    const missing = shifts.filter(shift => !shift.attendanceRecord && new Date(shift.scheduledStartTime).getTime() <= now).length;
    const passkeyIssue = shifts.filter(hasPasskeyIssue).length;
    const other = shifts.filter(shift => !!shift.attendanceRecord && !['VALID', 'LATE'].includes(shift.attendanceRecord.attendanceStatus) && !hasPasskeyIssue(shift)).length;
    const due = onTime + late + missing + passkeyIssue + other;
    return {onTime, late, missing, passkeyIssue, other, due, rate: due ? Math.round(onTime / due * 1000) / 10 : 0};
  });
  readonly periodDonut = computed(() => {
    const stats = this.periodOverview();
    if (!stats.due) return 'conic-gradient(#e2e8f0 0 100%)';
    const onTime = stats.onTime / stats.due * 100;
    const late = onTime + stats.late / stats.due * 100;
    const missing = late + stats.missing / stats.due * 100;
    const passkey = missing + stats.passkeyIssue / stats.due * 100;
    return `conic-gradient(#0bcd78 0 ${onTime}%, #ffb02e ${onTime}% ${late}%, #ff4e67 ${late}% ${missing}%, #327cff ${missing}% ${passkey}%, #94a3b8 ${passkey}% 100%)`;
  });
  readonly recentVerifications = computed(() => this.calendarShifts()
    .filter(shift => !!shift.attendanceRecord?.checkInTime)
    .sort((left, right) => new Date(right.attendanceRecord!.checkInTime!).getTime() - new Date(left.attendanceRecord!.checkInTime!).getTime())
    .slice(0, 4));
  readonly periodAlerts = computed(() => {
    const now = this.now().getTime();
    return this.calendarShifts()
      .filter(shift => (!shift.attendanceRecord && new Date(shift.scheduledEndTime).getTime() < now)
        || (!!shift.attendanceRecord?.checkInTime && !shift.attendanceRecord.checkInUserVerified))
      .sort((left, right) => new Date(right.scheduledStartTime).getTime() - new Date(left.scheduledStartTime).getTime());
  });
  readonly showAllPeriodAlerts = signal(false);
  readonly calendarTeachers = signal<CalendarTeacher[]>([]);
  readonly teacherAvatars = computed(() => new Map(this.calendarTeachers().map(teacher => [teacher.teacherId, teacher.avatarUrl])));
  readonly failedTeacherAvatars = signal<Set<number>>(new Set());
  searchTerm = '';

  teacherAvatarUrl(teacherId: number): string | null {
    if (this.failedTeacherAvatars().has(teacherId)) return null;
    return this.teacherAvatars().get(teacherId)?.trim() || null;
  }

  onTeacherAvatarError(teacherId: number): void {
    this.failedTeacherAvatars.update(failed => new Set(failed).add(teacherId));
  }

  // Records Page
  readonly records = signal<AttendanceRecordDetail[]>([]);
  readonly summaryItems = computed<AdminStatItem[]>(() => [
    { labelKey: 'admin.attendanceMonitor.recordCount', value: this.records().length, icon: 'learners', tone: 'primary' },
    { labelKey: 'admin.attendanceMonitor.completed', value: this.completedCount, icon: 'check', tone: 'success' },
    { labelKey: 'admin.attendanceMonitor.inProgress', value: this.inProgressCount, icon: 'clock', tone: 'info' },
    { labelKey: 'admin.attendanceMonitor.notMarked', value: this.unmarkedCount, icon: 'warning', tone: 'warning' },
    { labelKey: 'admin.attendanceMonitor.fullyVerified', value: this.fullyVerifiedCount, icon: 'shield', tone: 'primary' },
    { labelKey: 'admin.attendanceMonitor.alerts', value: this.alertCount, icon: 'bell', tone: 'success' }
  ]);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(20);

  // Adjustments Page
  readonly adjustments = signal<AttendanceAdjustmentItem[]>([]);
  readonly adjStatusFilter = signal<string>('PENDING');
  readonly adjTotalElements = signal<number>(0);
  readonly adjCurrentPage = signal<number>(0);

  // Selected adjustment for modal
  readonly selectedAdjustmentForReview = signal<AttendanceAdjustmentItem | null>(null);
  readonly selectedRecord = signal<AttendanceRecordDetail | null>(null);

  ngOnInit(): void {
    interval(30_000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.now.set(new Date()));
    this.activeTab.set(this.route.snapshot.queryParamMap.get('view') === 'history' ? 'adjustments' : 'records');
    const today = new Date();
    this.fromDate = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
    this.loadCampuses();
    this.apiService.getCalendarTeachers().subscribe({
      next: response => this.calendarTeachers.set(response.data || []),
      error: () => this.calendarTeachers.set([])
    });
    this.loadRecords();
    this.loadAdjustments();
  }

  selectTab(tab: 'records' | 'adjustments'): void {
    this.activeTab.set(tab);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {view: tab === 'adjustments' ? 'history' : null},
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }

  loadCampuses(): void {
    this.apiService.getAllCampuses().subscribe({
      next: (res) => this.campuses.set(res.data || []),
      error: () => {
      }
    });
  }

  loadRecords(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const [fromTimeIso, toTimeIso] = this.calendarRange();
    this.apiService.getCalendarShifts(fromTimeIso, toTimeIso, this.selectedCampusId).subscribe({
      next: response => this.calendarShifts.set(response.data || []),
      error: () => this.calendarShifts.set([])
    });

    this.apiService.getAttendanceRecords({
      campusId: this.selectedCampusId || undefined,
      status: this.selectedStatus || undefined,
      fromTime: fromTimeIso,
      toTime: toTimeIso,
      page: this.currentPage(),
      size: this.pageSize()
    }).subscribe({
      next: (res) => {
        if (res.data) {
          this.records.set(res.data.content || []);
          this.totalElements.set(res.data.totalElements);
          this.totalPages.set(res.data.totalPages);
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.attendanceMonitor.loadError'));
        this.isLoading.set(false);
      }
    });
  }

  loadAdjustments(): void {
    const statusVal = this.adjStatusFilter() === 'ALL' ? null : this.adjStatusFilter();
    this.apiService.getAdjustments(statusVal, this.adjCurrentPage(), 20).subscribe({
      next: (res) => {
        if (res.data) {
          this.adjustments.set(res.data.content || []);
          this.adjTotalElements.set(res.data.totalElements);
        }
      },
      error: () => {
      }
    });
  }

  onFilterSubmit(): void {
    this.currentPage.set(0);
    this.loadRecords();
  }

  setCalendarMode(mode: 'day' | 'week' | 'month'): void {
    this.calendarMode.set(mode);
    this.onFilterSubmit();
  }

  calendarRange(mode: 'day' | 'week' | 'month' = this.calendarMode()): [string, string] {
    const anchor = this.fromDate ? new Date(`${this.fromDate}T12:00:00`) : new Date();
    const start = new Date(anchor);
    const end = new Date(anchor);
    if (mode === 'week') {
      start.setDate(start.getDate() - (start.getDay() + 6) % 7);
      end.setTime(start.getTime());
      end.setDate(end.getDate() + 6);
    } else if (mode === 'month') {
      start.setDate(1);
      end.setFullYear(start.getFullYear(), start.getMonth() + 1, 0);
    }
    const dateKey = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    return [`${dateKey(start)}T00:00:00`, `${dateKey(end)}T23:59:59`];
  }

  get calendarDays(): Date[] {
    const [from, to] = this.calendarRange();
    const first = new Date(from);
    const last = new Date(to);
    const days: Date[] = [];
    for (const date = new Date(first); date <= last; date.setDate(date.getDate() + 1)) days.push(new Date(date));
    return days;
  }

  get calendarTeacherRows(): { teacherId: number; teacherName: string; shifts: CalendarShift[] }[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    const grouped = new Map<number, { teacherId: number; teacherName: string; shifts: CalendarShift[] }>();
    for (const teacher of this.calendarTeachers()) {
      if (query && ![teacher.teacherName, String(teacher.teacherId)].some(value => value.toLocaleLowerCase().includes(query))) continue;
      grouped.set(teacher.teacherId, {teacherId: teacher.teacherId, teacherName: teacher.teacherName, shifts: []});
    }
    for (const shift of this.calendarShifts()) {
      if (this.selectedStatus && shift.attendanceRecord?.attendanceStatus !== this.selectedStatus) continue;
      if (query && ![shift.teacherName, shift.shiftCode, shift.campusName, String(shift.teacherId)].some(value => value?.toLocaleLowerCase().includes(query))) continue;
      const row = grouped.get(shift.teacherId) ?? {teacherId: shift.teacherId, teacherName: shift.teacherName, shifts: []};
      row.shifts.push(shift);
      grouped.set(shift.teacherId, row);
    }
    return [...grouped.values()];
  }

  shiftsOnDay(shifts: CalendarShift[], day: Date): CalendarShift[] {
    return shifts.filter(shift => new Date(shift.scheduledStartTime).toDateString() === day.toDateString());
  }

  isToday(day: Date): boolean {
    return day.toDateString() === this.now().toDateString();
  }

  isFutureDay(day: Date): boolean {
    const today = this.now();
    return new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()
      > new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  }

  isUpcomingShift(shift: CalendarShift): boolean {
    return new Date(shift.scheduledStartTime).getTime() > this.now().getTime();
  }

  shiftTone(shift: CalendarShift): 'success' | 'late' | 'missing' | 'upcoming' | 'other' {
    if (!shift.attendanceRecord) return this.isUpcomingShift(shift) ? 'upcoming' : 'missing';
    if (shift.attendanceRecord.attendanceStatus === 'VALID') return 'success';
    if (shift.attendanceRecord.attendanceStatus === 'LATE') return 'late';
    return 'other';
  }

  shiftStatusIcon(shift: CalendarShift): string {
    switch (this.shiftTone(shift)) {
      case 'success': return 'check_circle';
      case 'late': return 'schedule';
      case 'missing': return 'error';
      case 'upcoming': return 'schedule';
      default: return 'info';
    }
  }

  teacherStatusCount(shifts: CalendarShift[], status: 'VALID' | 'LATE'): number {
    return shifts.filter(shift => shift.attendanceRecord?.attendanceStatus === status).length;
  }

  teacherAbsentCount(shifts: CalendarShift[]): number {
    return shifts.filter(shift => !shift.attendanceRecord && !this.isUpcomingShift(shift)).length;
  }

  isPasskeyAlert(shift: CalendarShift): boolean {
    return !!shift.attendanceRecord?.checkInTime && !shift.attendanceRecord.checkInUserVerified;
  }

  weekdayLabelKey(day: Date): string {
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    return `admin.timetable.${days[day.getDay()]}`;
  }

  periodStatsTitleKey(): string {
    return `admin.attendanceMonitor.periodStats_${this.calendarMode()}`;
  }

  periodAlertsTitleKey(): string {
    return `admin.attendanceMonitor.periodAlerts_${this.calendarMode()}`;
  }

  get visibleRecords(): AttendanceRecordDetail[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    if (!query) return this.records();
    return this.records().filter((record) =>
      [record.teacherName, record.shiftCode, record.campusName, String(record.teacherId)]
        .some((value) => value?.toLocaleLowerCase().includes(query))
    );
  }

  get weeklyTeacherRows(): { teacherId: number; teacherName: string; records: AttendanceRecordDetail[] }[] {
    const grouped = new Map<number, { teacherId: number; teacherName: string; records: AttendanceRecordDetail[] }>();
    for (const record of this.visibleRecords) {
      const row = grouped.get(record.teacherId) ?? {teacherId: record.teacherId, teacherName: record.teacherName, records: []};
      row.records.push(record);
      grouped.set(record.teacherId, row);
    }
    return [...grouped.values()];
  }

  weekDates(): Date[] {
    const anchor = this.fromDate ? new Date(`${this.fromDate}T12:00:00`) : new Date();
    const mondayOffset = (anchor.getDay() + 6) % 7;
    const monday = new Date(anchor);
    monday.setDate(anchor.getDate() - mondayOffset);
    return Array.from({length: 7}, (_, index) => {
      const day = new Date(monday);
      day.setDate(monday.getDate() + index);
      return day;
    });
  }

  recordsOnDay(records: AttendanceRecordDetail[], day: Date): AttendanceRecordDetail[] {
    return records.filter(record => {
      const stamp = record.checkInTime || record.checkOutTime;
      return !!stamp && new Date(stamp).toDateString() === day.toDateString();
    });
  }

  get completedCount(): number {
    return this.records().filter((record) => Boolean(record.checkInTime && record.checkOutTime)).length;
  }

  get inProgressCount(): number {
    return this.records().filter((record) => Boolean(record.checkInTime && !record.checkOutTime)).length;
  }

  get unmarkedCount(): number {
    return this.records().filter((record) => !record.checkInTime).length;
  }

  get fullyVerifiedCount(): number {
    return this.records().filter((record) => record.checkInUserVerified && record.gpsStatus === 'IN_RANGE' && record.networkStatus === 'MATCHED').length;
  }

  get alertCount(): number {
    return this.records().filter((record) => ['INVALID', 'MISSED_CHECKOUT', 'EARLY_DEPARTURE'].includes(record.attendanceStatus)).length;
  }

  setStatusFilter(status: string): void {
    this.selectedStatus = status;
    this.onFilterSubmit();
  }

  refreshRecords(): void {
    this.loadRecords();
  }

  openRecord(record: AttendanceRecordDetail): void {
    this.selectedRecord.set(record);
  }

  onResetFilter(): void {
    this.selectedCampusId = null;
    this.selectedStatus = '';
    this.fromDate = '';
    this.toDate = '';
    this.currentPage.set(0);
    this.loadRecords();
  }

  changePage(delta: number): void {
    const next = this.currentPage() + delta;
    if (next >= 0 && next < this.totalPages()) {
      this.currentPage.set(next);
      this.loadRecords();
    }
  }

  onAdjFilterChange(status: string): void {
    this.adjStatusFilter.set(status);
    this.adjCurrentPage.set(0);
    this.loadAdjustments();
  }

  openReviewModal(adjustment: AttendanceAdjustmentItem): void {
    this.selectedAdjustmentForReview.set(adjustment);
  }

  closeReviewModal(): void {
    this.selectedAdjustmentForReview.set(null);
  }

  onAdjustmentResolved(): void {
    this.selectedAdjustmentForReview.set(null);
    this.successMessage.set(this.translationService.translate('admin.attendanceMonitor.adjustmentResolved'));
    this.loadAdjustments();
    this.loadRecords();
    setTimeout(() => this.successMessage.set(null), 5000);
  }

  exportExcel(): void {
    this.isExporting.set(true);
    const [fromTimeIso, toTimeIso] = this.calendarRange('month');

    this.apiService.exportAttendanceExcel(this.selectedCampusId, fromTimeIso, toTimeIso, this.selectedStatus || null).subscribe({
      next: (blob) => {
        this.isExporting.set(false);
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const reportMonth = (this.fromDate || new Date().toISOString().slice(0, 10)).slice(0, 7);
        a.download = `attendance_report_${reportMonth}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.successMessage.set(this.translationService.translate('admin.attendanceMonitor.exportSuccess'));
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: () => {
        this.isExporting.set(false);
        this.errorMessage.set(this.translationService.translate('admin.attendanceMonitor.exportError'));
      }
    });
  }

  getAttendanceStatusLabel(status: string): string {
    switch (status) {
      case 'VALID':
        return this.translationService.translate('admin.attendanceMonitor.valid');
      case 'LATE':
        return this.translationService.translate('admin.attendanceMonitor.late');
      case 'EARLY_DEPARTURE':
        return this.translationService.translate('admin.attendanceMonitor.early');
      case 'MISSED_CHECKOUT':
        return this.translationService.translate('admin.attendanceMonitor.missedCheckout');
      case 'INVALID':
        return this.translationService.translate('admin.attendanceMonitor.invalid');
      case 'PENDING':
        return this.translationService.translate('admin.attendanceMonitor.processing');
      default:
        return status;
    }
  }
}
