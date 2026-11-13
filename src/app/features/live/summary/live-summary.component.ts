import {
  Component,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { LiveRoomService } from '../../../core/services/live-room.service';
import {
  LiveParticipantAuditItem,
  LiveSessionSummary,
  UpdateLiveAttendanceRequest
} from '../../../core/models/live-room.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-live-summary',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, TranslatePipe],
  templateUrl: './live-summary.component.html',
  styleUrls: ['./live-summary.component.scss']
})
export class LiveSummaryComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly liveRoomService = inject(LiveRoomService);
  readonly translationService = inject(TranslationService);
  readonly userState = inject(UserStateService);
  private readonly authService = inject(AuthService);

  readonly sessionId = signal<number>(0);
  readonly summary = signal<LiveSessionSummary | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly isExporting = signal<boolean>(false);
  readonly isReopening = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly isLogoutConfirmOpen = signal<boolean>(false);
  readonly isMobileSidebarOpen = signal<boolean>(false);

  readonly searchQuery = signal<string>('');
  readonly statusFilter = signal<string>('ALL');

  readonly attendanceStatuses = [
    { value: 'PRESENT', labelKey: 'live.summary.statusPresent' },
    { value: 'LATE', labelKey: 'live.summary.statusLate' },
    { value: 'LEFT_EARLY', labelKey: 'live.summary.statusLeftEarly' },
    { value: 'ABSENT', labelKey: 'live.summary.statusAbsent' }
  ];

  readonly filteredParticipants = computed(() => {
    const sum = this.summary();
    if (!sum || !sum.participants) return [];

    const query = this.searchQuery().trim().toLowerCase();
    const filter = this.statusFilter();

    return sum.participants.filter((p) => {
      const matchQuery =
        !query ||
        p.fullName.toLowerCase().includes(query) ||
        p.email.toLowerCase().includes(query) ||
        String(p.userId).includes(query);

      const matchStatus =
        filter === 'ALL' ||
        p.attendanceStatus.toUpperCase() === filter ||
        (filter === 'ABSENT' && p.attendanceStatus.toUpperCase().startsWith('ABSENT'));

      return matchQuery && matchStatus;
    });
  });

  ngOnInit(): void {
    const sId = Number(this.route.snapshot.paramMap.get('sessionId'));
    if (!sId) {
      this.errorMessage.set(this.translationService.translate('live.summary.invalidSession'));
      this.isLoading.set(false);
      return;
    }

    this.sessionId.set(sId);
    this.loadSummary(sId);
  }

  loadSummary(sId: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.liveRoomService.getSessionSummary(sId).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        this.summary.set(res.data);
      },
      error: (err) => {
        this.isLoading.set(false);
        const msg = err.error?.message || this.translationService.translate('live.summary.loadError');
        this.errorMessage.set(msg);
      }
    });
  }

  onStatusChange(participant: LiveParticipantAuditItem, newStatus: string): void {
    if (participant.attendanceStatus === newStatus) return;

    const sId = this.sessionId();
    const req: UpdateLiveAttendanceRequest = {
      participantId: participant.id,
      status: newStatus,
      note: participant.note
    };

    this.liveRoomService.updateParticipantAttendance(sId, req).subscribe({
      next: (res) => {
        // Update local item
        participant.attendanceStatus = res.data.attendanceStatus;
        this.recalculateMetrics();
      },
      error: (err) => {
        console.error('Failed to update participant attendance', err);
        alert(this.translationService.translate('live.summary.updateAttendanceFailed', { error: err.error?.message || 'Error' }));
      }
    });
  }

  onNoteBlur(participant: LiveParticipantAuditItem, noteValue: string): void {
    if (participant.note === noteValue) return;

    const sId = this.sessionId();
    participant.note = noteValue;

    const req: UpdateLiveAttendanceRequest = {
      participantId: participant.id,
      status: participant.attendanceStatus,
      note: noteValue
    };

    this.liveRoomService.updateParticipantAttendance(sId, req).subscribe({
      error: (err) => console.warn('Failed to save note', err)
    });
  }

  private recalculateMetrics(): void {
    const sum = this.summary();
    if (!sum || !sum.participants) return;

    let present = 0;
    let late = 0;
    let leftEarly = 0;
    let absent = 0;

    for (const p of sum.participants) {
      switch (p.attendanceStatus.toUpperCase()) {
        case 'PRESENT':
          present++;
          break;
        case 'LATE':
          late++;
          break;
        case 'LEFT_EARLY':
          leftEarly++;
          break;
        default:
          absent++;
          break;
      }
    }

    const total = sum.participants.length;
    const rate = total > 0 ? Math.round(((present + late + leftEarly) / total) * 1000) / 10 : 0;

    this.summary.update((prev) =>
      prev
        ? {
            ...prev,
            presentCount: present,
            lateCount: late,
            leftEarlyCount: leftEarly,
            absentCount: absent,
            attendanceRate: rate
          }
        : null
    );
  }

  exportExcel(): void {
    const sId = this.sessionId();
    const sum = this.summary();
    if (!sId) return;

    this.isExporting.set(true);
    this.liveRoomService.exportAttendanceSummary(sId).subscribe({
      next: (blob) => {
        this.isExporting.set(false);
        const fileName = `BaoCaoDiemDanh_Buoi${sum?.sessionNumber || sId}_${sum?.classCode || 'Class'}.xlsx`;
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: (err) => {
        this.isExporting.set(false);
        console.error('Export failed', err);
        alert(this.translationService.translate('live.summary.exportFailed'));
      }
    });
  }

  reopenAndJoinClassroom(): void {
    const sId = this.sessionId();
    if (!sId) return;

    this.isReopening.set(true);
    this.liveRoomService.reopenSession(sId).subscribe({
      next: () => {
        this.isReopening.set(false);
        this.router.navigate(['/live/sessions', sId, 'lobby']);
      },
      error: (err) => {
        this.isReopening.set(false);
        const msg = err.error?.message || this.translationService.translate('live.summary.reopenFailed');
        alert(msg);
      }
    });
  }

  backToClass(): void {
    const cId = this.summary()?.classId;
    if (cId) {
      if (this.userState.userRole() === 'ADMIN') {
        this.router.navigate(['/admin/classes', cId, 'roster']);
      } else {
        this.router.navigate(['/teacher/classes', cId, 'roster']);
      }
    } else {
      this.router.navigate([this.userState.userRole() === 'ADMIN' ? '/admin/classes' : '/home']);
    }
  }

  formatDuration(seconds: number): string {
    if (!seconds || seconds <= 0) return this.translationService.translate('live.summary.zeroMinutes');
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}p ${secs}s`;
  }

  toggleMobileSidebar(): void {
    this.isMobileSidebarOpen.update((v) => !v);
  }

  closeMobileSidebar(): void {
    this.isMobileSidebarOpen.set(false);
  }

  toggleLang(): void {
    const nextLang = this.translationService.currentLang() === 'vi' ? 'en' : 'vi';
    this.translationService.setLanguage(nextLang);
  }

  openLogoutConfirm(): void {
    this.isLogoutConfirmOpen.set(true);
  }

  closeLogoutConfirm(): void {
    this.isLogoutConfirmOpen.set(false);
  }

  confirmLogout(): void {
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/auth/login']),
      error: () => this.router.navigate(['/auth/login'])
    });
  }
}
