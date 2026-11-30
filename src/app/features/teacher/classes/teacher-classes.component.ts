import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TeacherService } from '../../../core/services/teacher.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { TeacherClassSummary } from '../../../core/models/teacher.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-teacher-classes',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <div class="teacher-classes-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">{{ 'teacher.classesTitle' | translate }}</h1>
          <p class="page-sub">{{ 'teacher.classesSubtitle' | translate }}</p>
        </div>
        <a [routerLink]="isAdmin() ? '/admin/classes' : '/teacher'" class="btn-back">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          <span>{{ (isAdmin() ? 'admin.menuClasses' : 'teacher.dashboard') | translate }}</span>
        </a>
      </div>

      @if (isLoading()) {
        <div class="loading-state">
          <div class="spinner"></div>
          <p>{{ 'common.loading' | translate }}</p>
        </div>
      } @else {
        <div class="classes-grid">
          @for (c of classes(); track c.classId) {
            <div class="class-card">
              @if (c.bannerUrl) {
                <div class="class-card-banner">
                  <img [src]="c.bannerUrl" [alt]="c.className" />
                </div>
              }
              <div class="card-head">
                <span class="badge score">TOEIC {{ c.targetScore }}+</span>
                <span class="badge format">{{ c.learningFormat }}</span>
                <span class="badge status" [class.open]="c.status === 'OPEN'">{{ c.status }}</span>
              </div>
              <h3 class="class-name">{{ c.className }}</h3>
              <p class="class-code">{{ c.classCode }}</p>

              <div class="progress-section">
                <div class="progress-labels">
                  <span>{{ 'teacher.capacity' | translate }}: {{ c.currentStudents }}/{{ c.maxStudents }}</span>
                  <span>{{ c.capacityRatePercent }}%</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" [style.width.%]="c.capacityRatePercent"></div>
                </div>
              </div>

              <div class="progress-section">
                <div class="progress-labels">
                  <span>{{ 'teacher.progress' | translate }}: {{ c.completedSessions }}/{{ c.totalSessions }} {{ 'teacher.session' | translate }}</span>
                  <span>{{ c.progressPercent }}%</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill syllabus" [style.width.%]="c.progressPercent"></div>
                </div>
              </div>

              <div class="meta-list">
                <div class="meta-item">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                  <span>{{ c.scheduleText }}</span>
                </div>
                <div class="meta-item">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                  <span>{{ c.roomOrLink || 'Trực tuyến LiveKit' }}</span>
                </div>
              </div>

              <div class="card-shortcuts">
                <a [routerLink]="isAdmin() ? ['/admin/classes', c.classId, 'curriculum'] : ['/teacher/classes', c.classId, 'curriculum']" class="btn-sub-link curriculum">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
                  <span>{{ 'teacher.curriculum.title' | translate }}</span>
                </a>
                <a [routerLink]="isAdmin() ? ['/admin/classes', c.classId, 'roster'] : ['/teacher/classes', c.classId, 'roster']" class="btn-sub-link roster">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg>
                  <span>{{ 'teacher.viewStudents' | translate }}</span>
                </a>
                <a [routerLink]="isAdmin() ? ['/admin/classes', c.classId, 'homework'] : ['/teacher/classes', c.classId, 'homework']" class="btn-sub-link homework">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
                  <span>{{ 'teacher.curriculum.homeworkBtn' | translate }}</span>
                </a>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .teacher-classes-page { max-width: 1400px; margin: 0 auto; display: flex; flex-direction: column; gap: 1.5rem; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; }
    .page-title { font-size: 1.5rem; font-weight: 800; color: #0f172a; margin: 0; }
    .page-sub { font-size: 0.875rem; color: #64748b; margin: 0.25rem 0 0; }
    .btn-back { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.45rem 0.9rem; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 0.375rem; color: #334155; font-size: 0.85rem; font-weight: 600; text-decoration: none; svg { width: 16px; height: 16px; } &:hover { background: #f8fafc; } }
    .loading-state { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 4rem; color: #64748b; .spinner { width: 40px; height: 40px; border: 3px solid #e2e8f0; border-top-color: #059669; border-radius: 50%; animation: spin 0.8s linear infinite; } }
    @keyframes spin { to { transform: rotate(360deg); } }
    .classes-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem; @media (max-width: 1024px) { grid-template-columns: repeat(2, 1fr); } @media (max-width: 640px) { grid-template-columns: 1fr; } }
    .class-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.875rem; padding: 1.5rem; display: flex; flex-direction: column; gap: 0.85rem; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04); overflow: hidden; position: relative; }
    .class-card-banner { margin: -1.5rem -1.5rem 0.5rem -1.5rem; height: 130px; overflow: hidden; img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.3s ease; } &:hover img { transform: scale(1.05); } }
    .card-head { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; .badge { font-size: 0.7rem; font-weight: 700; padding: 0.2rem 0.5rem; border-radius: 0.25rem; &.score { background: #eff6ff; color: #1d4ed8; } &.format { background: #f1f5f9; color: #475569; } &.status { margin-left: auto; border-radius: 9999px; background: #f1f5f9; color: #475569; &.open { background: #ecfdf5; color: #059669; } } } }
    .class-name { font-size: 1.1rem; font-weight: 700; color: #0f172a; margin: 0; }
    .class-code { font-size: 0.8rem; font-weight: 600; color: #94a3b8; margin: -0.25rem 0 0; }
    .progress-section { display: flex; flex-direction: column; gap: 0.25rem; .progress-labels { display: flex; justify-content: space-between; font-size: 0.8rem; color: #64748b; } .bar-track { height: 6px; background: #f1f5f9; border-radius: 9999px; overflow: hidden; .bar-fill { height: 100%; background: #3b82f6; border-radius: 9999px; &.syllabus { background: #10b981; } } } }
    .meta-list { display: flex; flex-direction: column; gap: 0.35rem; padding-top: 0.5rem; border-top: 1px solid #f1f5f9; .meta-item { display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem; color: #64748b; svg { width: 14px; height: 14px; color: #94a3b8; } } }
    .card-shortcuts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.45rem; padding-top: 0.75rem; border-top: 1px solid #f1f5f9; }
    .btn-sub-link { display: inline-flex; align-items: center; justify-content: center; gap: 0.3rem; padding: 0.4rem 0.5rem; font-size: 0.72rem; font-weight: 700; border-radius: 0.375rem; text-decoration: none; text-align: center; svg { width: 13px; height: 13px; flex-shrink: 0; } }
    .btn-sub-link.curriculum { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; &:hover { background: #dbeafe; } }
    .btn-sub-link.roster { background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; &:hover { background: #dcfce7; } }
    .btn-sub-link.homework { background: #fff7ed; color: #c2410c; border: 1px solid #fed7aa; &:hover { background: #ffedd5; } }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherClassesComponent implements OnInit {
  private readonly teacherService = inject(TeacherService);
  private readonly userState = inject(UserStateService);
  readonly isAdmin = computed(() => this.userState.currentUser()?.role === 'ADMIN');
  readonly classes = signal<TeacherClassSummary[]>([]);
  readonly isLoading = signal<boolean>(true);

  ngOnInit(): void {
    this.teacherService.getTeacherClasses().subscribe({
      next: (res) => {
        this.classes.set(res.data);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });
  }
}
