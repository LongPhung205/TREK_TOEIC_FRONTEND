import {ChangeDetectionStrategy, Component, OnInit, computed, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {TimetableService} from '../../../core/services/timetable.service';
import {Campus} from '../../../core/models/classroom.model';
import {
  TimetableGridResponse,
  TimetableSession
} from '../../../core/models/timetable.model';
import {TranslationService} from '../../../core/services/translation.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {SessionCoordinationModalComponent} from '../classes/modals/session-coordination-modal.component';
import {ScheduledSession} from '../../../core/models/class-management.model';
import {hasSessionStarted} from '../../../core/utils/session-time';
import {AdminPageTemplateComponent} from '../../../shared/components/admin-page-template/admin-page-template.component';
import {AdminStatItem, AdminStatsSectionComponent} from '../../../shared/components/admin-stats-section/admin-stats-section.component';

import {AdminPageHeaderComponent} from '../../../shared/components/admin-page-header/admin-page-header.component';
@Component({
  selector: 'app-admin-timetable',
  standalone: true,
  imports: [AdminPageHeaderComponent, CommonModule, FormsModule, RouterLink, TranslatePipe, SessionCoordinationModalComponent, AdminPageTemplateComponent, AdminStatsSectionComponent],
  templateUrl: './admin-timetable.component.html',
  styleUrl: './admin-timetable.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminTimetableComponent implements OnInit {
  readonly hasSessionStarted = hasSessionStarted;
  private readonly timetableService = inject(TimetableService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly translationService = inject(TranslationService);

  readonly selectedCampus = signal<Campus | 'ALL'>('ALL');
  readonly currentDate = signal<string>(new Date().toISOString().substring(0, 10));
  readonly filterKeyword = signal<string>('');
  readonly gridData = signal<TimetableGridResponse | null>(null);
  readonly summaryItems = computed<AdminStatItem[]>(() => {
    const grid = this.gridData();
    return [
      { labelKey: 'admin.timetable.totalSessions', value: grid?.totalSessionsInWeek || 0, icon: 'calendar', tone: 'primary', unitKey: 'teacher.scheduleSessionUnit' },
      { labelKey: 'admin.timetable.roomsInService', value: grid?.totalRooms || 0, icon: 'room', tone: 'success', unitKey: 'admin.classroomManagement.roomUnit' },
      { labelKey: 'admin.timetable.averageUtilization', value: grid?.averageUtilizationRate || 0, icon: 'utilization', tone: 'warning', suffix: '%' },
      { labelKey: 'admin.timetable.dateRange', value: `${this.formatShortDate(grid?.weekStartDate || '')} - ${this.formatShortDate(grid?.weekEndDate || '')}`, icon: 'clock', tone: 'info', compact: true }
    ];
  });
  readonly isLoading = signal<boolean>(true);
  readonly isExporting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  // Session detail modal
  readonly selectedSession = signal<TimetableSession | null>(null);
  readonly isSessionModalOpen = signal<boolean>(false);

  readonly campusOptions: { label: string; value: Campus | 'ALL' }[] = [
    {label: 'admin.timetable.allCampuses', value: 'ALL'},
    {label: 'admin.timetable.campusCG', value: 'CAU_GIAY'},
    {label: 'admin.timetable.campusBK', value: 'BACH_KHOA'}
  ];

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      let needsReload = false;
      if (params['date'] && params['date'] !== this.currentDate()) {
        this.currentDate.set(params['date']);
        needsReload = true;
      }
      if (params['campus']) {
        const c = params['campus'];
        if ((c === 'ALL' || c === 'CAU_GIAY' || c === 'BACH_KHOA') && c !== this.selectedCampus()) {
          this.selectedCampus.set(c);
          needsReload = true;
        }
      }
      if (params['classCode']) {
        this.filterKeyword.set(params['classCode']);
      }
      this.loadTimetable();
    });
  }

  loadTimetable(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.timetableService.getWeeklyTimetable(this.selectedCampus(), this.currentDate()).subscribe({
      next: res => {
        if (res.data) {
          this.gridData.set(res.data);
        }
        this.isLoading.set(false);
      },
      error: err => {
        console.error('Failed to load timetable:', err);
        this.errorMessage.set(this.translationService.translate('admin.timetable.loadError'));
        this.isLoading.set(false);
      }
    });
  }

  private updateQueryParams(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        date: this.currentDate(),
        campus: this.selectedCampus(),
        classCode: this.filterKeyword() ? this.filterKeyword() : null
      },
      queryParamsHandling: 'merge'
    });
  }

  onCampusChange(campus: Campus | 'ALL'): void {
    this.selectedCampus.set(campus);
    this.updateQueryParams();
    this.loadTimetable();
  }

  onDatePick(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.value) {
      this.currentDate.set(input.value);
      this.updateQueryParams();
      this.loadTimetable();
    }
  }

  onFilterKeywordChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.filterKeyword.set(input.value || '');
    this.updateQueryParams();
  }

  clearFilter(): void {
    this.filterKeyword.set('');
    this.updateQueryParams();
  }

  isHighlighted(session: TimetableSession): boolean {
    const kw = this.filterKeyword().trim().toLowerCase();
    if (!kw) return false;
    return (!!session.classCode && session.classCode.toLowerCase().includes(kw)) ||
      (!!session.teacherName && session.teacherName.toLowerCase().includes(kw));
  }

  prevWeek(): void {
    const d = new Date(this.currentDate());
    d.setDate(d.getDate() - 7);
    this.currentDate.set(d.toISOString().substring(0, 10));
    this.updateQueryParams();
    this.loadTimetable();
  }

  nextWeek(): void {
    const d = new Date(this.currentDate());
    d.setDate(d.getDate() + 7);
    this.currentDate.set(d.toISOString().substring(0, 10));
    this.updateQueryParams();
    this.loadTimetable();
  }

  resetToToday(): void {
    this.currentDate.set(new Date().toISOString().substring(0, 10));
    this.updateQueryParams();
    this.loadTimetable();
  }

  openSessionModal(session: TimetableSession): void {
    this.selectedSession.set(session);
    this.isSessionModalOpen.set(true);
  }

  closeSessionModal(): void {
    this.isSessionModalOpen.set(false);
    this.selectedSession.set(null);
  }

  // Session Coordination (LH-M02)
  readonly isCoordinationModalOpen = signal<boolean>(false);
  readonly selectedSessionForCoordination = signal<ScheduledSession | null>(null);

  openCoordinationFromTimetable(): void {
    const s = this.selectedSession();
    if (!s) return;
    const scheduledSession: ScheduledSession = {
      id: s.sessionId,
      classId: s.classId,
      classCode: s.classCode,
      sessionNumber: s.sessionNumber,
      sessionDate: s.sessionDate,
      startTime: s.startTime,
      endTime: s.endTime,
      classroomId: s.classroomId,
      classroomCode: s.classroomCode,
      classroomCampus: s.campus,
      teacherId: s.teacherId,
      teacherName: s.teacherName,
      isSubstitute: s.isSubstitute,
      sessionType: s.sessionType,
      status: s.status,
      livekitRoomName: s.livekitRoomName
    };
    this.closeSessionModal();
    this.selectedSessionForCoordination.set(scheduledSession);
    this.isCoordinationModalOpen.set(true);
  }

  closeCoordinationModal(): void {
    this.isCoordinationModalOpen.set(false);
    this.selectedSessionForCoordination.set(null);
  }

  onSessionCoordinated(_updated: ScheduledSession): void {
    this.loadTimetable();
  }

  exportExcel(): void {
    if (this.isExporting()) return;

    this.isExporting.set(true);
    this.timetableService.exportWeeklyTimetableExcel(this.selectedCampus(), this.currentDate()).subscribe({
      next: blob => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;

        const start = this.gridData()?.weekStartDate || 'tuan';
        const end = this.gridData()?.weekEndDate || '';
        a.download = `TrekToeic_ThoiKhoaBieu_${start}_${end}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        this.isExporting.set(false);
      },
      error: err => {
        console.error('Failed to export Excel:', err);
        this.errorMessage.set(this.translationService.translate('admin.timetable.exportError'));
        this.isExporting.set(false);
      }
    });
  }

  isToday(dateStr: string): boolean {
    const todayStr = new Date().toISOString().substring(0, 10);
    return dateStr === todayStr;
  }

  formatShortDate(dateStr: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}`;
    }
    return dateStr;
  }

  getCapacityColor(rate: number): string {
    if (rate >= 80) return '#dc2626'; // Red
    if (rate >= 50) return '#d97706'; // Amber
    return '#2563eb';                 // Blue
  }
}
