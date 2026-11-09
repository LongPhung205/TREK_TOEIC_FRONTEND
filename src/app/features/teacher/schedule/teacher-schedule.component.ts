import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TeacherService } from '../../../core/services/teacher.service';
import { ScheduledSession } from '../../../core/models/class-management.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-teacher-schedule',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <div class="teacher-schedule-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">{{ 'teacher.weekScheduleTitle' | translate }}</h1>
          <p class="page-sub">{{ 'teacher.weekScheduleSubtitle' | translate }}</p>
        </div>
        <div class="header-actions">
          <button type="button" class="btn btn-nav" (click)="navigateWeek(-1)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"></polyline></svg>
            <span>{{ 'teacher.prevWeek' | translate }}</span>
          </button>
          <button type="button" class="btn btn-today" (click)="goToCurrentWeek()">
            <span>{{ 'teacher.thisWeek' | translate }}</span>
          </button>
          <button type="button" class="btn btn-nav" (click)="navigateWeek(1)">
            <span>{{ 'teacher.nextWeek' | translate }}</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </button>
        </div>
      </div>

      <div class="week-info">
        <span class="range-text">{{ currentStart() }} — {{ currentEnd() }}</span>
      </div>

      @if (isLoading()) {
        <div class="loading-state">
          <div class="spinner"></div>
          <p>{{ 'common.loading' | translate }}</p>
        </div>
      } @else if (sessions().length === 0) {
        <div class="empty-schedule">
          <p>Không có ca học nào trong tuần này.</p>
        </div>
      } @else {
        <div class="sessions-grid">
          @for (s of sessions(); track s.id) {
            <div class="schedule-item-card" [class.sub]="s.isSubstitute">
              <div class="item-head">
                <span class="item-date">{{ s.sessionDate }}</span>
                <span class="item-time">{{ s.startTime.substring(0, 5) }} - {{ s.endTime.substring(0, 5) }}</span>
              </div>
              <div class="item-body">
                <span class="item-class">{{ s.classCode }}</span>
                <span class="item-num">{{ 'teacher.session' | translate }} {{ s.sessionNumber }}</span>
                <span class="item-loc">{{ s.classroomCode || s.classroomCampus || 'Online LiveKit' }}</span>
              </div>
              <div class="item-foot">
                <span class="badge" [class.substitute]="s.isSubstitute">{{ s.isSubstitute ? ('teacher.substituteSession' | translate) : ('teacher.regularSession' | translate) }}</span>
                <span class="status-badge">{{ s.status }}</span>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .teacher-schedule-page { max-width: 1400px; margin: 0 auto; display: flex; flex-direction: column; gap: 1.5rem; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; }
    .page-title { font-size: 1.5rem; font-weight: 800; color: #0f172a; margin: 0; }
    .page-sub { font-size: 0.875rem; color: #64748b; margin: 0.25rem 0 0; }
    .header-actions { display: flex; gap: 0.5rem; }
    .btn { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.45rem 0.85rem; border-radius: 0.375rem; font-size: 0.85rem; font-weight: 600; cursor: pointer; border: 1px solid #cbd5e1; background: #ffffff; color: #334155; svg { width: 15px; height: 15px; } &:hover { background: #f8fafc; } &.btn-today { background: #ecfdf5; border-color: #a7f3d0; color: #059669; } }
    .week-info { background: #ffffff; border: 1px solid #e2e8f0; padding: 0.75rem 1.25rem; border-radius: 0.5rem; font-size: 0.95rem; font-weight: 700; color: #0f172a; text-align: center; }
    .loading-state { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 4rem; color: #64748b; .spinner { width: 40px; height: 40px; border: 3px solid #e2e8f0; border-top-color: #059669; border-radius: 50%; animation: spin 0.8s linear infinite; } }
    @keyframes spin { to { transform: rotate(360deg); } }
    .empty-schedule { background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 0.75rem; padding: 3rem; text-align: center; color: #64748b; }
    .sessions-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.25rem; @media (max-width: 1024px) { grid-template-columns: repeat(2, 1fr); } @media (max-width: 640px) { grid-template-columns: 1fr; } }
    .schedule-item-card { background: #ffffff; border: 1px solid #e2e8f0; border-left: 4px solid #059669; border-radius: 0.75rem; padding: 1.25rem; display: flex; flex-direction: column; gap: 0.75rem; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04); &.sub { border-left-color: #f59e0b; } }
    .item-head { display: flex; justify-content: space-between; font-size: 0.8rem; font-weight: 700; color: #0f172a; border-bottom: 1px solid #f1f5f9; padding-bottom: 0.5rem; .item-time { color: #059669; } }
    .item-body { display: flex; flex-direction: column; gap: 0.25rem; .item-class { font-size: 1rem; font-weight: 700; color: #0f172a; } .item-num { font-size: 0.8rem; color: #059669; font-weight: 600; } .item-loc { font-size: 0.8rem; color: #64748b; } }
    .item-foot { display: flex; justify-content: space-between; align-items: center; padding-top: 0.5rem; border-top: 1px solid #f1f5f9; .badge { font-size: 0.7rem; font-weight: 600; background: #ecfdf5; color: #059669; padding: 0.15rem 0.45rem; border-radius: 0.25rem; &.substitute { background: #fef3c7; color: #d97706; } } .status-badge { font-size: 0.7rem; color: #64748b; font-weight: 600; } }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherScheduleComponent implements OnInit {
  private readonly teacherService = inject(TeacherService);
  readonly sessions = signal<ScheduledSession[]>([]);
  readonly isLoading = signal<boolean>(true);

  private offsetWeeks = 0;
  readonly currentStart = signal<string>('');
  readonly currentEnd = signal<string>('');

  ngOnInit(): void {
    this.calculateWeek();
    this.loadSchedule();
  }

  navigateWeek(delta: number): void {
    this.offsetWeeks += delta;
    this.calculateWeek();
    this.loadSchedule();
  }

  goToCurrentWeek(): void {
    this.offsetWeeks = 0;
    this.calculateWeek();
    this.loadSchedule();
  }

  private calculateWeek(): void {
    const now = new Date();
    const day = now.getDay() === 0 ? 7 : now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (day - 1) + this.offsetWeeks * 7);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    this.currentStart.set(monday.toISOString().split('T')[0]);
    this.currentEnd.set(sunday.toISOString().split('T')[0]);
  }

  private loadSchedule(): void {
    this.isLoading.set(true);
    this.teacherService.getTeacherSchedule(this.currentStart(), this.currentEnd()).subscribe({
      next: (res) => {
        this.sessions.set(res.data);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });
  }
}
