import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  inject,
  signal
} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TranslatePipe} from '../../../../core/pipes/translate.pipe';
import {FormsModule} from '@angular/forms';
import {ClassManagementService} from '../../../../core/services/class-management.service';
import {
  AvailableClassroom,
  AvailableTeacher,
  ScheduledSession
} from '../../../../core/models/class-management.model';
import {Campus} from '../../../../core/models/classroom.model';
import {TranslationService} from '../../../../core/services/translation.service';

@Component({
  selector: 'app-session-coordination-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: './session-coordination-modal.component.html',
  styleUrl: './session-coordination-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SessionCoordinationModalComponent implements OnChanges {
  private readonly classService = inject(ClassManagementService);
  private readonly translationService = inject(TranslationService);

  @Input() session: ScheduledSession | null = null;
  @Input() isOpen = false;

  @Output() closed = new EventEmitter<void>();
  @Output() sessionUpdated = new EventEmitter<ScheduledSession>();

  readonly activeTab = signal<'SUBSTITUTE' | 'RESCHEDULE' | 'CANCEL'>('SUBSTITUTE');

  // Teachers for substitute
  readonly availableTeachers = signal<AvailableTeacher[]>([]);
  readonly isLoadingTeachers = signal<boolean>(false);

  // Classrooms for reschedule
  readonly availableRooms = signal<AvailableClassroom[]>([]);
  readonly isLoadingRooms = signal<boolean>(false);

  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  // Substitute form
  substituteTeacherId: number | null = null;
  substituteReason = '';

  // Reschedule form
  newDate = '';
  newStartTime = '';
  newEndTime = '';
  newClassroomId: number | null = null;
  newTeacherId: number | null = null;
  rescheduleReason = '';
  campusFilter: Campus | 'ALL' = 'ALL';

  // Cancel form
  cancelReason = '';

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['isOpen'] && this.isOpen) || (changes['session'] && this.session && this.isOpen)) {
      this.initForm();
    }
  }

  initForm(): void {
    if (!this.session) return;

    this.activeTab.set('SUBSTITUTE');
    this.errorMessage.set(null);

    // Default reschedule values from session
    this.newDate = this.session.sessionDate || '';
    this.newStartTime = this.session.startTime ? this.session.startTime.substring(0, 5) : '18:00';
    this.newEndTime = this.session.endTime ? this.session.endTime.substring(0, 5) : '20:00';
    this.newClassroomId = this.session.classroomId || null;
    this.newTeacherId = this.session.teacherId || null;
    this.rescheduleReason = '';

    this.substituteTeacherId = null;
    this.substituteReason = '';
    this.cancelReason = '';

    this.loadAvailableTeachers();
  }

  setTab(tab: 'SUBSTITUTE' | 'RESCHEDULE' | 'CANCEL'): void {
    this.activeTab.set(tab);
    this.errorMessage.set(null);

    if (tab === 'SUBSTITUTE') {
      this.loadAvailableTeachers();
    } else if (tab === 'RESCHEDULE') {
      this.loadAvailableRooms();
    }
  }

  loadAvailableTeachers(): void {
    if (!this.session) return;
    this.isLoadingTeachers.set(true);

    this.classService.getAvailableTeachers(this.session.id).subscribe({
      next: res => {
        if (res.data) {
          this.availableTeachers.set(res.data);
          if (res.data.length > 0 && !this.substituteTeacherId) {
            this.substituteTeacherId = res.data[0].id;
          }
        }
        this.isLoadingTeachers.set(false);
      },
      error: err => {
        console.error('Failed to load available teachers:', err);
        this.isLoadingTeachers.set(false);
      }
    });
  }

  loadAvailableRooms(): void {
    if (!this.newDate || !this.newStartTime || !this.newEndTime) return;
    this.isLoadingRooms.set(true);

    const campusParam = this.campusFilter !== 'ALL' ? this.campusFilter : undefined;
    const start = this.newStartTime.length === 5 ? `${this.newStartTime}:00` : this.newStartTime;
    const end = this.newEndTime.length === 5 ? `${this.newEndTime}:00` : this.newEndTime;

    this.classService.getAvailableClassrooms({
      campus: campusParam,
      date: this.newDate,
      startTime: start,
      endTime: end
    }).subscribe({
      next: res => {
        if (res.data) {
          this.availableRooms.set(res.data);
        }
        this.isLoadingRooms.set(false);
      },
      error: err => {
        console.error('Failed to load available rooms:', err);
        this.isLoadingRooms.set(false);
      }
    });
  }

  submitSubstitute(): void {
    if (!this.session || !this.substituteTeacherId) {
      this.errorMessage.set(this.translationService.translate('admin.sessionCoordination.substituteRequired'));
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.classService.assignSubstitute(this.session.id, {
      substituteTeacherId: this.substituteTeacherId,
      reason: this.substituteReason
    }).subscribe({
      next: res => {
        this.isSubmitting.set(false);
        if (res.data) {
          this.sessionUpdated.emit(res.data);
        }
        this.close();
      },
      error: err => {
        console.error('Failed to assign substitute:', err);
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.sessionCoordination.substituteError'));
        this.isSubmitting.set(false);
      }
    });
  }

  submitReschedule(): void {
    if (!this.session || !this.newDate || !this.newStartTime || !this.newEndTime) {
      this.errorMessage.set(this.translationService.translate('admin.sessionCoordination.fieldsRequired'));
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const start = this.newStartTime.length === 5 ? `${this.newStartTime}:00` : this.newStartTime;
    const end = this.newEndTime.length === 5 ? `${this.newEndTime}:00` : this.newEndTime;

    this.classService.rescheduleSession(this.session.id, {
      newDate: this.newDate,
      newStartTime: start,
      newEndTime: end,
      newClassroomId: this.newClassroomId || undefined,
      newTeacherId: this.newTeacherId || undefined,
      reason: this.rescheduleReason
    }).subscribe({
      next: res => {
        this.isSubmitting.set(false);
        if (res.data) {
          this.sessionUpdated.emit(res.data);
        }
        this.close();
      },
      error: err => {
        console.error('Failed to reschedule session:', err);
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.sessionCoordination.rescheduleError'));
        this.isSubmitting.set(false);
      }
    });
  }

  submitCancel(): void {
    if (!this.session) return;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.classService.cancelSession(this.session.id, {
      reason: this.cancelReason
    }).subscribe({
      next: res => {
        this.isSubmitting.set(false);
        if (res.data) {
          this.sessionUpdated.emit(res.data);
        }
        this.close();
      },
      error: err => {
        console.error('Failed to cancel session:', err);
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.sessionCoordination.cancelError'));
        this.isSubmitting.set(false);
      }
    });
  }

  setCampusFilter(campus: Campus | 'ALL'): void {
    this.campusFilter = campus;
    this.loadAvailableRooms();
  }

  setQuickSubstituteReason(reason: string): void {
    this.substituteReason = this.translationService.translate('admin.sessionCoordination.' + reason);
  }

  setQuickRescheduleReason(reason: string): void {
    this.rescheduleReason = this.translationService.translate('admin.sessionCoordination.' + reason);
  }

  setQuickCancelReason(reason: string): void {
    this.cancelReason = this.translationService.translate('admin.sessionCoordination.' + reason);
  }

  getSelectedSubstituteTeacher(): AvailableTeacher | undefined {
    return this.availableTeachers().find(t => t.id === Number(this.substituteTeacherId));
  }

  getSelectedRoom(): AvailableClassroom | undefined {
    return this.availableRooms().find(r => r.id === Number(this.newClassroomId));
  }

  getCurrentRoomOption(): { id: number; code: string } | null {
    const classroomId = this.session?.classroomId;
    if (classroomId == null || this.availableRooms().some(room => room.id === classroomId)) {
      return null;
    }

    return {
      id: classroomId,
      code: this.session?.classroomCode || `#${classroomId}`
    };
  }

  close(): void {
    this.closed.emit();
  }
}
