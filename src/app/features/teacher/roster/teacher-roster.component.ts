import {ChangeDetectionStrategy, Component, OnInit, inject, signal, computed} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {AttendanceService} from '../../../core/services/attendance.service';
import {TeacherService} from '../../../core/services/teacher.service';
import {LiveRoomService} from '../../../core/services/live-room.service';
import {
  AttendanceSessionData,
  AttendanceAuditEntry,
  AttendanceOverview,
  ClassAttendanceItem,
  AtRiskStudent,
  AttendanceStatus,
  RecordAttendanceSessionRequest
} from '../../../core/models/attendance.model';
import {TeacherClassSummary} from '../../../core/models/teacher.model';
import {ScheduledSession} from '../../../core/models/class-management.model';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {TranslationService} from '../../../core/services/translation.service';
import {UserStateService} from '../../../core/services/user-state.service';
import {ClassHomeworkModalComponent} from '../../admin/classes/modals/class-homework-modal.component';
import {ClassCurriculumModalComponent} from '../../admin/classes/modals/class-curriculum-modal.component';
import {AdminPageHeaderComponent} from '../../../shared/components/admin-page-header/admin-page-header.component';
import {AdminPageTemplateComponent} from '../../../shared/components/admin-page-template/admin-page-template.component';
import {AdminPaginationComponent} from '../../../shared/components/admin-pagination/admin-pagination.component';
import {AdminStatItem, AdminStatsSectionComponent} from '../../../shared/components/admin-stats-section/admin-stats-section.component';

@Component({
  selector: 'app-teacher-roster',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, ClassHomeworkModalComponent, ClassCurriculumModalComponent,
    AdminPageHeaderComponent, AdminPageTemplateComponent, AdminPaginationComponent, AdminStatsSectionComponent],
  templateUrl: './teacher-roster.component.html',
  styleUrl: './teacher-roster.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherRosterComponent implements OnInit {
  readonly activeClassTab = 'roster';
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly attendanceService = inject(AttendanceService);
  private readonly teacherService = inject(TeacherService);
  private readonly liveRoomService = inject(LiveRoomService);
  private readonly translationService = inject(TranslationService);
  private readonly userState = inject(UserStateService);

  readonly isAdmin = computed(() => this.userState.userRole() === 'ADMIN');

  readonly classId = signal<number>(0);
  readonly currentClass = signal<TeacherClassSummary | null>(null);
  readonly selectedSession = signal<number>(1);
  readonly sessionData = signal<AttendanceSessionData | null>(null);
  readonly attendanceList = signal<ClassAttendanceItem[]>([]);
  readonly atRiskMap = signal<Map<number, AtRiskStudent>>(new Map());
  readonly classSessions = signal<Map<number, ScheduledSession>>(new Map());
  readonly currentSessionInfo = signal<ScheduledSession | null>(null);

  readonly isLoading = signal<boolean>(true);
  readonly isSaving = signal<boolean>(false);
  readonly isExporting = signal<boolean>(false);
  readonly isOpeningRoom = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly toastMessage = signal<string | null>(null);

  // Filters
  readonly searchQuery = signal<string>('');
  readonly riskFilter = signal<string>('ALL');

  // Warning Modal KH-M04
  readonly isWarningModalOpen = signal<boolean>(false);
  readonly targetStudent = signal<AtRiskStudent | null>(null);
  readonly warningMsg = signal<string>('');
  readonly isSendingWarning = signal<boolean>(false);

  readonly availableSessions = Array.from({length: 24}, (_, i) => i + 1);
  private hasInitializedSession = false;
  readonly isAttendanceModalOpen = signal(false);
  readonly attendanceActionMessage = signal<string | null>(null);
  readonly isHomeworkModalOpen = signal(false);
  readonly isCurriculumModalOpen = signal(false);
  readonly attendanceModalTab = signal<'session' | 'overview' | 'history'>('session');
  readonly attendanceAuditHistory = signal<AttendanceAuditEntry[]>([]);
  readonly markedSessionNumbers = signal<Set<number>>(new Set());
  readonly attendanceOverview = signal<AttendanceOverview | null>(null);
  readonly isAttendanceOverviewLoading = signal(false);
  readonly attendanceOverviewError = signal(false);
  readonly attendanceChartTicks = [0, 25, 50, 75, 100];
  readonly isAuditHistoryLoading = signal(false);
  readonly auditHistoryError = signal(false);
  readonly adminPage = signal(1);
  readonly selectedAttendanceStudents = signal<Set<number>>(new Set<number>());
  readonly allPagedStudentsSelected = computed(() => this.adminPagedStudents().length > 0 &&
    this.adminPagedStudents().every(item => this.selectedAttendanceStudents().has(item.studentId)));
  readonly somePagedStudentsSelected = computed(() => !this.allPagedStudentsSelected() &&
    this.adminPagedStudents().some(item => this.selectedAttendanceStudents().has(item.studentId)));

  toggleAttendanceStudent(studentId: number, checked: boolean): void {
    const selected = new Set(this.selectedAttendanceStudents());
    if (checked) selected.add(studentId);
    else selected.delete(studentId);
    this.selectedAttendanceStudents.set(selected);
  }

  toggleAllPagedStudents(checked: boolean): void {
    const selected = new Set(this.selectedAttendanceStudents());
    for (const item of this.adminPagedStudents()) {
      if (checked) selected.add(item.studentId);
      else selected.delete(item.studentId);
    }
    this.selectedAttendanceStudents.set(selected);
  }
  readonly adminPageSize = 6;
  readonly adminPagedStudents = computed(() => {
    const start = (this.adminPage() - 1) * this.adminPageSize;
    return this.filteredAttendances().slice(start, start + this.adminPageSize);
  });
  readonly adminPageCount = computed(() => Math.max(1, Math.ceil(this.filteredAttendances().length / this.adminPageSize)));
  readonly availableSeats = computed(() => {
    const capacity = this.currentClass()?.maxStudents;
    if (capacity == null) return null;
    const enrolled = this.currentClass()?.currentStudents ?? this.sessionData()?.totalStudents ?? 0;
    return Math.max(0, capacity - enrolled);
  });
  readonly rosterSummaryItems = computed<AdminStatItem[]>(() => [
    { labelKey: 'teacher.roster.totalStudents', value: `${this.currentClass()?.currentStudents ?? this.sessionData()?.totalStudents ?? 0} / ${this.currentClass()?.maxStudents ?? '-'}`, icon: 'learners', tone: 'primary', compact: true },
    { labelKey: 'teacher.roster.adminClassStatus', value: this.translationService.translate('teacher.roster.adminInProgress'), icon: 'check', tone: 'success', compact: true },
    { labelKey: 'teacher.roster.adminSessions', value: `${this.currentClass()?.completedSessions ?? 0} / ${this.currentClass()?.totalSessions || 24}`, icon: 'book', tone: 'info', compact: true },
    { labelKey: 'teacher.roster.adminAvailableSeats', value: this.availableSeats() ?? '-', icon: 'room', tone: 'warning' }
  ]);
  readonly attendanceChartBars = computed(() => {
    const sessions = this.attendanceOverview()?.sessions ?? [];
    const width = 800;
    const left = 42;
    const right = 12;
    const top = 18;
    const chartHeight = 220;
    const slotWidth = (width - left - right) / Math.max(sessions.length, 1);
    const barWidth = Math.min(22, Math.max(4, slotWidth * 0.62));
    return sessions.map((session, index) => {
      const rate = Math.max(0, Math.min(100, session.attendanceRatePercent || 0));
      const height = session.attendanceMarked ? chartHeight * rate / 100 : 2;
      return {
        ...session,
        x: left + index * slotWidth + (slotWidth - barWidth) / 2,
        y: top + chartHeight - height,
        width: barWidth,
        height,
        labelX: left + index * slotWidth + slotWidth / 2
      };
    });
  });

  readonly isCurrentSessionCompleted = computed(() => {
    return this.currentSessionInfo()?.status === 'COMPLETED';
  });

  readonly filteredAttendances = computed(() => {
    const list = this.attendanceList();
    const query = this.searchQuery().toLowerCase().trim();
    const risk = this.riskFilter();
    const riskMap = this.atRiskMap();

    return list.filter((item) => {
      const matchQuery =
        !query ||
        item.studentName.toLowerCase().includes(query) ||
        item.studentEmail.toLowerCase().includes(query) ||
        `hv${item.studentId}`.includes(query);

      const riskInfo = riskMap.get(item.studentId);
      const isRisk = riskInfo && riskInfo.riskLevel !== 'SAFE';

      let matchRisk = true;
      if (risk === 'RISK_ONLY') {
        matchRisk = !!isRisk;
      } else if (risk === 'SAFE_ONLY') {
        matchRisk = !isRisk;
      }

      return matchQuery && matchRisk;
    });
  });

  readonly summaryStats = computed(() => {
    const list = this.attendanceList();
    const present = list.filter((a) => a.status === 'PRESENT').length;
    const absent = list.filter((a) => a.status === 'ABSENT').length;
    const excused = list.filter((a) => a.status === 'EXCUSED').length;
    const late = list.filter((a) => a.status === 'LATE').length;
    const total = list.length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

    return {total, present, absent, excused, late, rate};
  });

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = parseInt(idParam, 10);
      this.classId.set(id);
      const attendanceSession = Number(this.route.snapshot.queryParamMap.get('attendanceSession'));
      if (Number.isInteger(attendanceSession) && attendanceSession > 0 && attendanceSession <= this.availableSessions.length) {
        this.selectedSession.set(attendanceSession);
        this.hasInitializedSession = true;
        this.openAttendanceModal();
        this.loadSessionAttendance(id, attendanceSession);
      }
      this.loadClassInfo(id);
      this.loadClassSessions(id);
      this.loadAtRiskStudents(id);
      this.loadMarkedAttendanceSessions(id);
    }
  }

  loadClassSessions(classId: number): void {
    this.liveRoomService.getClassSessions(classId).subscribe({
      next: (res) => {
        const map = new Map<number, ScheduledSession>();
        (res.data || []).forEach((s) => {
          if (s.sessionNumber) {
            map.set(s.sessionNumber, s);
          }
        });
        this.classSessions.set(map);
        if (!this.hasInitializedSession) {
          const initialSession = this.findUpcomingSession(map) ?? this.findMostRecentSession(map) ?? 1;
          this.selectedSession.set(initialSession);
          this.hasInitializedSession = true;
          this.loadSessionAttendance(classId, initialSession);
        }
        this.updateCurrentSessionInfo(this.selectedSession());
      },
      error: () => {
        if (!this.hasInitializedSession) {
          this.hasInitializedSession = true;
          this.loadSessionAttendance(classId, this.selectedSession());
        }
      }
    });
  }

  private findUpcomingSession(sessions: Map<number, ScheduledSession>): number | null {
    const now = new Date();
    const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const localTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const upcoming = [...sessions.values()]
      .filter((session) => {
        if (session.status === 'COMPLETED' || session.status === 'CANCELLED') return false;
        const sessionDate = session.sessionDate?.slice(0, 10);
        const sessionEnd = session.endTime?.slice(0, 5) || '23:59';
        return !!sessionDate && (sessionDate > localDate || (sessionDate === localDate && sessionEnd >= localTime));
      })
      .sort((a, b) => {
        const aSchedule = `${a.sessionDate?.slice(0, 10)}T${a.startTime || '00:00'}`;
        const bSchedule = `${b.sessionDate?.slice(0, 10)}T${b.startTime || '00:00'}`;
        return aSchedule.localeCompare(bSchedule);
      });
    return upcoming[0]?.sessionNumber ?? null;
  }

  private findMostRecentSession(sessions: Map<number, ScheduledSession>): number | null {
    return [...sessions.values()]
      .filter((session) => session.status !== 'CANCELLED')
      .sort((a, b) => {
        const aSchedule = `${a.sessionDate?.slice(0, 10)}T${a.startTime || '00:00'}`;
        const bSchedule = `${b.sessionDate?.slice(0, 10)}T${b.startTime || '00:00'}`;
        return bSchedule.localeCompare(aSchedule);
      })[0]?.sessionNumber ?? null;
  }

  private loadMarkedAttendanceSessions(classId: number): void {
    this.attendanceService.getMarkedAttendanceSessions(classId).subscribe({
      next: (response) => this.markedSessionNumbers.set(new Set(response.data ?? [])),
      error: () => this.markedSessionNumbers.set(new Set())
    });
  }

  updateCurrentSessionInfo(sessionNumber: number): void {
    const s = this.classSessions().get(sessionNumber) || null;
    this.currentSessionInfo.set(s);
  }

  loadClassInfo(classId: number): void {
    this.teacherService.getTeacherClasses().subscribe({
      next: (res) => {
        const found = res.data?.find((c) => c.classId === classId);
        if (found) {
          this.currentClass.set(found);
        }
      },
      error: () => {
      }
    });
  }

  loadAtRiskStudents(classId: number): void {
    this.attendanceService.getAtRiskStudents(classId).subscribe({
      next: (res) => {
        const map = new Map<number, AtRiskStudent>();
        (res.data || []).forEach((st) => map.set(st.studentId, st));
        this.atRiskMap.set(map);
      },
      error: () => {
      }
    });
  }

  loadSessionAttendance(classId: number, sessionNumber: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.attendanceService.getSessionAttendance(classId, sessionNumber).subscribe({
      next: (res) => {
        this.sessionData.set(res.data);
        const cloned = (res.data?.attendances || []).map((item) => ({...item}));
        this.attendanceList.set(cloned);
        this.selectedAttendanceStudents.set(new Set<number>());
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err.error?.message || 'Không thể tải danh sách điểm danh buổi này');
        this.isLoading.set(false);
      }
    });
  }

  changeSession(sessionNum: number): void {
    this.selectedSession.set(sessionNum);
    this.updateCurrentSessionInfo(sessionNum);
    this.loadSessionAttendance(this.classId(), sessionNum);
    if (this.attendanceModalTab() === 'history') {
      this.loadAttendanceAuditHistory();
    }
  }

  setAttendanceModalTab(tab: 'session' | 'overview' | 'history'): void {
    this.attendanceModalTab.set(tab);
    if (tab === 'history') {
      this.loadAttendanceAuditHistory();
    } else if (tab === 'overview') {
      this.loadAttendanceOverview();
    }
  }

  loadAttendanceOverview(): void {
    this.isAttendanceOverviewLoading.set(true);
    this.attendanceOverviewError.set(false);
    this.attendanceService.getAttendanceOverview(this.classId()).subscribe({
      next: (response) => {
        this.attendanceOverview.set(response.data ?? null);
        this.isAttendanceOverviewLoading.set(false);
      },
      error: () => {
        this.attendanceOverviewError.set(true);
        this.isAttendanceOverviewLoading.set(false);
      }
    });
  }

  loadAttendanceAuditHistory(): void {
    this.isAuditHistoryLoading.set(true);
    this.auditHistoryError.set(false);
    this.attendanceService.getAttendanceAuditHistory(this.classId(), this.selectedSession()).subscribe({
      next: (response) => {
        this.attendanceAuditHistory.set(response.data ?? []);
        this.isAuditHistoryLoading.set(false);
      },
      error: () => {
        this.attendanceAuditHistory.set([]);
        this.auditHistoryError.set(true);
        this.isAuditHistoryLoading.set(false);
      }
    });
  }

  attendanceStatusTranslationKey(status: string | null): string {
    switch (status) {
      case 'PRESENT':
        return 'teacher.roster.statusPresent';
      case 'ABSENT':
      case 'ABSENT_UNEXCUSED':
        return 'teacher.roster.statusAbsent';
      case 'EXCUSED':
      case 'ABSENT_EXCUSED':
        return 'teacher.roster.statusExcused';
      case 'LATE':
      case 'LEFT_EARLY':
        return 'teacher.roster.statusLate';
      default:
        return 'teacher.roster.adminNoPreviousValue';
    }
  }

  openAttendanceModal(): void {
    this.attendanceModalTab.set('session');
    this.attendanceActionMessage.set(null);
    this.isAttendanceModalOpen.set(true);
  }

  openHomeworkModal(): void {
    this.isHomeworkModalOpen.set(true);
  }

  openCurriculumModal(): void {
    this.isCurriculumModalOpen.set(true);
  }

  closeHomeworkModal(): void {
    this.isHomeworkModalOpen.set(false);
  }

  closeCurriculumModal(): void {
    this.isCurriculumModalOpen.set(false);
  }

  closeAttendanceModal(): void {
    this.isAttendanceModalOpen.set(false);
    this.attendanceActionMessage.set(null);
  }

  changeAdminPage(page: number): void {
    this.adminPage.set(Math.min(Math.max(1, page), this.adminPageCount()));
  }

  adminPageEnd(): number {
    return Math.min(this.adminPage() * this.adminPageSize, this.filteredAttendances().length);
  }

  openLiveClassroom(): void {
    const classId = this.classId();
    const sessionNumber = this.selectedSession();
    this.isOpeningRoom.set(true);

    const cached = this.classSessions().get(sessionNumber);
    if (cached) {
      this.launchSession(cached);
      return;
    }

    this.liveRoomService.getSessionByNumber(classId, sessionNumber).subscribe({
      next: (res) => {
        if (res.data) {
          this.launchSession(res.data);
        } else {
          this.fallbackActiveSession(classId);
        }
      },
      error: () => {
        this.fallbackActiveSession(classId);
      }
    });
  }

  private launchSession(session: ScheduledSession): void {
    if (session.status === 'COMPLETED') {
      this.liveRoomService.reopenSession(session.id).subscribe({
        next: () => {
          this.isOpeningRoom.set(false);
          this.showToast(this.translationService.translate('teacher.roster.reopenSuccess', {session: session.sessionNumber}));
          this.loadClassSessions(this.classId());
          this.router.navigate(['/live/sessions', session.id, 'lobby']);
        },
        error: (err) => {
          this.isOpeningRoom.set(false);
          this.showToast(err.error?.message || this.translationService.translate('teacher.roster.reopenError'));
        }
      });
    } else {
      this.isOpeningRoom.set(false);
      this.router.navigate(['/live/sessions', session.id, 'lobby']);
    }
  }

  private fallbackActiveSession(classId: number): void {
    this.liveRoomService.getActiveSessionForClass(classId).subscribe({
      next: (res) => {
        this.isOpeningRoom.set(false);
        if (res.data?.id) {
          this.router.navigate(['/live/sessions', res.data.id, 'lobby']);
        } else {
          this.showToast(this.translationService.translate('teacher.roster.noLiveRoom'));
        }
      },
      error: (err) => {
        this.isOpeningRoom.set(false);
        this.showToast(err.error?.message || this.translationService.translate('teacher.roster.openError'));
      }
    });
  }

  setStudentStatus(studentId: number, status: AttendanceStatus): void {
    const updated = this.attendanceList().map((item) => {
      if (item.studentId === studentId) {
        return {...item, status};
      }
      return item;
    });
    this.attendanceList.set(updated);
  }

  updateStudentNote(studentId: number, note: string): void {
    const updated = this.attendanceList().map((item) => {
      if (item.studentId === studentId) {
        return {...item, note};
      }
      return item;
    });
    this.attendanceList.set(updated);
  }

  markAllPresent(): void {
    if (this.attendanceList().length === 0) {
      this.attendanceActionMessage.set('teacher.roster.markAllPresentEmpty');
      return;
    }
    const selected = this.selectedAttendanceStudents();
    const updated = this.attendanceList().map((item) =>
      selected.size === 0 || selected.has(item.studentId)
        ? {...item, status: 'PRESENT' as AttendanceStatus}
        : item);
    this.attendanceList.set(updated);
    this.selectedAttendanceStudents.set(new Set<number>());
    this.attendanceActionMessage.set('teacher.roster.markAllPresentSuccess');
  }

  saveAttendance(): void {
    this.isSaving.set(true);
    const classId = this.classId();
    const sessionNumber = this.selectedSession();

    const request: RecordAttendanceSessionRequest = {
      sessionNumber,
      attendances: this.attendanceList().map((item) => ({
        studentId: item.studentId,
        status: item.status,
        note: item.note
      }))
    };

    this.attendanceService.recordAttendance(classId, request).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.showToast(`Đã lưu điểm danh Buổi ${sessionNumber} thành công`);
        this.loadAtRiskStudents(classId);
        this.loadSessionAttendance(classId, sessionNumber);
        this.loadMarkedAttendanceSessions(classId);
        if (this.isAttendanceModalOpen() && this.attendanceModalTab() === 'history') {
          this.loadAttendanceAuditHistory();
        }
      },
      error: (err) => {
        this.isSaving.set(false);
        this.showToast(err.error?.message || 'Lỗi khi lưu điểm danh');
      }
    });
  }

  openWarningModal(student: AtRiskStudent): void {
    this.targetStudent.set(student);
    this.warningMsg.set(
      `Chào ${student.studentName}, trung tâm nhận thấy bạn đã vắng ${student.consecutiveAbsences} buổi liên tiếp trong lớp ${student.className}. Vui lòng sắp xếp tham gia các ca học bù để đảm bảo tiến độ TOEIC nhé!`
    );
    this.isWarningModalOpen.set(true);
  }

  closeWarningModal(): void {
    this.isWarningModalOpen.set(false);
    this.targetStudent.set(null);
  }

  sendWarning(): void {
    const st = this.targetStudent();
    if (!st) return;

    this.isSendingWarning.set(true);
    this.attendanceService
      .sendWarningAlert(this.classId(), st.studentId, {message: this.warningMsg()})
      .subscribe({
        next: () => {
          this.isSendingWarning.set(false);
          this.closeWarningModal();
          this.showToast(`Đã gửi cảnh báo nhắc nhở tới học viên ${st.studentName}`);
          this.loadAtRiskStudents(this.classId());
        },
        error: (err) => {
          this.isSendingWarning.set(false);
          this.showToast(err.error?.message || 'Không thể gửi cảnh báo');
        }
      });
  }

  exportExcel(): void {
    this.isExporting.set(true);
    const classId = this.classId();

    this.attendanceService.exportAttendanceExcel(classId).subscribe({
      next: (blob) => {
        this.isExporting.set(false);
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const code = this.currentClass()?.classCode || `CLASS_${classId}`;
        a.download = `BangDiemDanh_${code}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.showToast('Xuất danh sách điểm danh thành công');
      },
      error: () => {
        this.isExporting.set(false);
        this.showToast('Không thể xuất file điểm danh');
      }
    });
  }

  private showToast(msg: string): void {
    this.toastMessage.set(msg);
    setTimeout(() => {
      this.toastMessage.set(null);
    }, 3500);
  }
}
