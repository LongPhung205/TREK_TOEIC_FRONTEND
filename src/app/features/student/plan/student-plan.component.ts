import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { RemediationPlanResponse, RemediationPlanDay } from '../../../core/models/remediation-plan.model';
import { RemediationPlanService } from '../../../core/services/remediation-plan.service';
import { StudentDashboardService } from '../../../core/services/student-dashboard.service';
import { StudentDashboard } from '../../../core/models/student-dashboard.model';

@Component({
  selector: 'app-student-plan', standalone: true, imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './student-plan.component.html', styleUrl: './student-plan.component.scss'
})
export class StudentPlanComponent {
  readonly Math = Math;
  private readonly plansApi = inject(RemediationPlanService);
  private readonly dashboardApi = inject(StudentDashboardService);
  private readonly router = inject(Router);
  readonly plans = signal<RemediationPlanResponse[]>([]);
  readonly completedPlans = computed(() => this.plans().filter(plan => plan.status === 'COMPLETED'));
  readonly baseline = signal<{ attemptId: number; testTitle: string } | null>(null);
  readonly dashboard = signal<StudentDashboard | null>(null);
  readonly selectedWeek = signal(1);
  readonly targetDays = signal(30);
  readonly loading = signal(true);
  readonly creating = signal(false);
  readonly startingDay = signal<number | null>(null);
  readonly error = signal(false);
  readonly dialogOpen = signal(false);

  constructor() { this.load(); this.loadDashboard(); }
  private loadDashboard(): void {
    this.dashboardApi.getDashboard().subscribe({
      next: response => {
        const data = response.data ?? null;
        this.dashboard.set(data);
        if (!this.activePlan()) this.baseline.set(data?.latestFullTestAttemptId ? {
          attemptId: data.latestFullTestAttemptId,
          testTitle: data.latestFullTestTitle || ''
        } : null);
      },
      error: () => this.dashboard.set(null)
    });
  }
  load(): void {
    this.loading.set(true); this.error.set(false);
    this.plansApi.getMyPlans().subscribe({
      next: response => {
        this.plans.set(response.data ?? []);
        this.loading.set(false);
        if (!response.data?.some(plan => plan.status === 'ACTIVE') && !this.dashboard()) this.loadLatestFullTest();
      },
      error: () => { this.loading.set(false); this.error.set(true); }
    });
  }
  private loadLatestFullTest(): void {
    this.dashboardApi.getDashboard().subscribe({
      next: response => {
        const data = response.data;
        this.baseline.set(data?.latestFullTestAttemptId ? {
          attemptId: data.latestFullTestAttemptId,
          testTitle: data.latestFullTestTitle || ''
        } : null);
      },
      error: () => this.baseline.set(null)
    });
  }
  activePlan(): RemediationPlanResponse | null { return this.plans().find(plan => plan.status === 'ACTIVE') ?? null; }
  focusLabelKey(label: string | null | undefined): string {
    return label === 'Ôn tập tổng hợp' ? 'student.mixedReview' : (label ?? '');
  }
  completedCount(plan: RemediationPlanResponse): number { return plan.days.filter(day => day.status === 'COMPLETED').length; }
  weeks(plan: RemediationPlanResponse): number[] { return Array.from({ length: Math.max(1, Math.ceil(plan.days.length / 7)) }, (_, index) => index + 1); }
  weekDays(plan: RemediationPlanResponse): RemediationPlanDay[] { return plan.days.slice((this.selectedWeek() - 1) * 7, this.selectedWeek() * 7); }
  planProgress(plan: RemediationPlanResponse): number { return plan.days.length ? Math.round(this.completedCount(plan) * 100 / plan.days.length) : 0; }
  dayProgress(day: RemediationPlanDay): number { return day.status === 'COMPLETED' ? 100 : day.status === 'IN_PROGRESS' ? Math.max(8, day.accuracyPercentage || 0) : 0; }
  stageStatus(plan: RemediationPlanResponse, week: number): string {
    const days = plan.days.slice((week - 1) * 7, week * 7);
    if (days.length && days.every(day => day.status === 'COMPLETED')) return 'learningPlan.status.COMPLETED';
    if (days.some(day => day.status === 'IN_PROGRESS')) return 'learningPlan.status.IN_PROGRESS';
    return 'learningPlan.status.PLANNED';
  }
  skillBars(plan: RemediationPlanResponse): { label: string; value: number }[] {
    const parts = new Map<number, number>();
    for (const group of plan.baselineWrongGroups ?? []) parts.set(group.partNumber, Math.max(0, 100 - group.wrongRate));
    return Array.from(parts, ([part, value]) => ({ label: `Part ${part}`, value: Math.round(value) })).sort((a, b) => Number(a.label.slice(5)) - Number(b.label.slice(5)));
  }
  setWeek(week: number): void { this.selectedWeek.set(week); }
  nextDay(plan: RemediationPlanResponse): RemediationPlanDay | null { return plan.days.find(day => day.status !== 'COMPLETED') ?? null; }
  selectDays(event: Event): void { this.targetDays.set(Number((event.target as HTMLSelectElement).value)); }
  createPlan(): void {
    const attempt = this.baseline();
    if (!attempt || this.creating()) return;
    this.creating.set(true);
    this.plansApi.createPlan(attempt.attemptId, this.targetDays()).subscribe({
      next: () => { this.creating.set(false); this.dialogOpen.set(false); this.load(); },
      error: () => { this.creating.set(false); this.error.set(true); }
    });
  }
  startOrResume(plan: RemediationPlanResponse, day: RemediationPlanDay): void {
    if (day.status === 'IN_PROGRESS' && day.attemptId) {
      this.router.navigate(['/exam/take', day.attemptId], { queryParams: { planId: plan.id, day: day.dayNumber } }); return;
    }
    if (this.startingDay() !== null) return;
    this.startingDay.set(day.dayNumber);
    this.plansApi.startDay(plan.id, day.dayNumber).subscribe({
      next: response => { this.startingDay.set(null); const id = response.data?.attempt?.attemptId; if (id) this.router.navigate(['/exam/take', id], { queryParams: { planId: plan.id, day: day.dayNumber } }); else this.error.set(true); },
      error: () => { this.startingDay.set(null); this.error.set(true); }
    });
  }
}
