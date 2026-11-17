import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AttendanceService } from '../../../core/services/attendance.service';
import { TeacherService } from '../../../core/services/teacher.service';
import { ClassManagementService } from '../../../core/services/class-management.service';
import { LiveRoomService } from '../../../core/services/live-room.service';
import {
  AttendanceSessionData,
  ClassAttendanceItem,
  AtRiskStudent,
  AttendanceStatus,
  RecordAttendanceSessionRequest
} from '../../../core/models/attendance.model';
import { TeacherClassSummary } from '../../../core/models/teacher.model';
import { ScheduledSession } from '../../../core/models/class-management.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { UserStateService } from '../../../core/services/user-state.service';

@Component({
  selector: 'app-teacher-roster',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './teacher-roster.component.html',
  styleUrl: './teacher-roster.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherRosterComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly attendanceService = inject(AttendanceService);
  private readonly teacherService = inject(TeacherService);
  private readonly classService = inject(ClassManagementService);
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

  readonly availableSessions = Array.from({ length: 24 }, (_, i) => i + 1);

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

    return { total, present, absent, excused, late, rate };
  });

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = parseInt(idParam, 10);
      this.classId.set(id);
      this.loadClassInfo(id);
      this.loadClassSessions(id);
      this.loadAtRiskStudents(id);
      this.loadSessionAttendance(id, this.selectedSession());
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
        this.updateCurrentSessionInfo(this.selectedSession());
      },
      error: () => {}
    });
  }

  updateCurrentSessionInfo(sessionNumber: number): void {
    const s = this.classSessions().get(sessionNumber) || null;
    this.currentSessionInfo.set(s);
  }

  loadClassInfo(classId: number): void {
    if (this.isAdmin()) {
      this.classService.getClassDetail(classId).subscribe({
        next: (res) => {
          if (res.code === 1000 && res.data) {
            const d = res.data;
            const total = d.totalSessions || 24;
            const completed = d.completedSessions || 0;
            const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
            const capacity = d.maxStudents > 0 ? Math.round((d.currentStudents / d.maxStudents) * 100) : 0;
            this.currentClass.set({
              classId: d.id,
              classCode: d.classCode,
              className: d.className,
              courseTitle: d.courseName,
              targetScore: 650,
              learningFormat: d.learningFormat,
              classroomName: d.roomOrLink,
              roomOrLink: d.roomOrLink,
              bannerUrl: d.bannerUrl,
              teacherId: d.teacherId,
              teacherName: d.teacherName,
              currentStudents: d.currentStudents,
              maxStudents: d.maxStudents,
              capacityRatePercent: d.occupancyRate || capacity,
              completedSessions: completed,
              totalSessions: total,
              progressPercent: progress,
              startDate: d.startDate,
              endDate: d.endDate,
              status: d.status,
              scheduleText: d.scheduleText
            });
          } else {
            this.fallbackTeacherClassInfo(classId);
          }
        },
        error: () => this.fallbackTeacherClassInfo(classId)
      });
    } else {
      this.fallbackTeacherClassInfo(classId);
    }
  }

  private fallbackTeacherClassInfo(classId: number): void {
    this.teacherService.getTeacherClasses().subscribe({
      next: (res) => {
        const found = res.data?.find((c) => c.classId === classId);
        if (found) {
          this.currentClass.set(found);
        }
      },
      error: () => {}
    });
  }

  loadAtRiskStudents(classId: number): void {
    this.attendanceService.getAtRiskStudents(classId).subscribe({
      next: (res) => {
        const map = new Map<number, AtRiskStudent>();
        (res.data || []).forEach((st) => map.set(st.studentId, st));
        this.atRiskMap.set(map);
      },
      error: () => {}
    });
  }

  loadSessionAttendance(classId: number, sessionNumber: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.attendanceService.getSessionAttendance(classId, sessionNumber).subscribe({
      next: (res) => {
        this.sessionData.set(res.data);
        const cloned = (res.data?.attendances || []).map((item) => ({ ...item }));
        this.attendanceList.set(cloned);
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
          this.showToast(this.translationService.translate('teacher.roster.reopenSuccess', { session: session.sessionNumber }));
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
        return { ...item, status };
      }
      return item;
    });
    this.attendanceList.set(updated);
  }

  updateStudentNote(studentId: number, note: string): void {
    const updated = this.attendanceList().map((item) => {
      if (item.studentId === studentId) {
        return { ...item, note };
      }
      return item;
    });
    this.attendanceList.set(updated);
  }

  markAllPresent(): void {
    const updated = this.attendanceList().map((item) => ({
      ...item,
      status: 'PRESENT' as AttendanceStatus
    }));
    this.attendanceList.set(updated);
    this.showToast('Đã đánh dấu tất cả học viên Có mặt');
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
      next: (res) => {
        this.isSaving.set(false);
        this.showToast(`Đã lưu điểm danh Buổi ${sessionNumber} thành công`);
        this.loadAtRiskStudents(classId);
        this.loadSessionAttendance(classId, sessionNumber);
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
      .sendWarningAlert(this.classId(), st.studentId, { message: this.warningMsg() })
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
