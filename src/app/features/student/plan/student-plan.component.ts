import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
  private readonly route = inject(ActivatedRoute);
  readonly plans = signal<RemediationPlanResponse[]>([]);
  readonly selectedPlanId = signal<number | null>(null);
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
  readonly durationDialogOpen = signal(false);
  readonly sessionDurationMinutes = signal(60);
  readonly pendingSession = signal<{ plan: RemediationPlanResponse; day: RemediationPlanDay } | null>(null);
  readonly durationOptions = [15, 20, 30, 45, 60, 90, 120, 150, 180, 240];

  constructor() { this.load(); this.loadDashboard(); this.loadBaseline(); }
  private loadBaseline(): void {
    this.plansApi.getBaseline().subscribe({ next: response => {
      const value = response.data;
      const requested = Number(this.route.snapshot.queryParamMap.get('baselineAttemptId'));
      if (requested) this.baseline.set({ attemptId: requested, testTitle: this.baseline()?.testTitle ?? value?.testTitle ?? '' });
      else if (!this.baseline() && value) this.baseline.set(value);
    }, error: () => undefined });
  }
  private loadDashboard(): void {
    this.dashboardApi.getDashboard().subscribe({
      next: response => {
        const data = response.data ?? null;
        this.dashboard.set(data);
        const baselineId = Number(this.route.snapshot.queryParamMap.get('baselineAttemptId'));
        if (baselineId) this.baseline.set({ attemptId: baselineId, testTitle: data?.latestFullTestTitle || '' });
        if (!this.activePlan()) this.baseline.set(data?.latestFullTestAttemptId ? {
          attemptId: data.latestFullTestAttemptId,
          testTitle: data.latestFullTestTitle || ''
        } : null);
      },
      error: () => { this.dashboard.set(null); this.loadBaseline(); }
    });
  }
  load(): void {
    this.loading.set(true); this.error.set(false);
    this.plansApi.getMyPlans().subscribe({
      next: response => {
        this.plans.set(response.data ?? []);
        if (!response.data?.some(plan => plan.id === this.selectedPlanId() && plan.status === 'ACTIVE')) this.selectedPlanId.set(response.data?.find(plan => plan.status === 'ACTIVE')?.id ?? null);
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
  activePlans(): RemediationPlanResponse[] { return this.plans().filter(plan => plan.status === 'ACTIVE'); }
  activePlan(): RemediationPlanResponse | null {
    return this.activePlans().find(plan => plan.id === this.selectedPlanId()) ?? this.activePlans()[0] ?? null;
  }
  selectPlan(event: Event): void { this.selectedPlanId.set(Number((event.target as HTMLSelectElement).value)); }
  dayTitle(day: RemediationPlanDay): string {
    if (day.status !== 'PLANNED') return this.focusLabelKey(day.focusLabel);
    return day.dayType === 'FULL_TEST' ? 'Full Test bu\u1ed5i ' + day.dayNumber : 'Bu\u1ed5i h\u1ecdc ' + day.dayNumber;
  }
  focusLabelKey(label: string | null | undefined): string {
    return label === '\u00d4n t\u1eadp t\u1ed5ng h\u1ee3p' ? 'student.mixedReview' : (label ?? '');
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
  nextInProgressDay(plan: RemediationPlanResponse): RemediationPlanDay | null {
    const day = this.nextDay(plan);
    return day?.status === 'IN_PROGRESS' && day.attemptId ? day : null;
  }
  selectDays(event: Event): void { this.targetDays.set(Number((event.target as HTMLSelectElement).value)); }
  createPlan(): void {
    const baseline = this.baseline();
    if (!baseline || this.creating()) return;
    this.creating.set(true);
    this.plansApi.createPlan(baseline.attemptId, this.targetDays()).subscribe({
      next: response => {
        this.creating.set(false);
        if (response.data?.id) this.selectedPlanId.set(response.data.id);
        this.dialogOpen.set(false);
        this.load();
      },
      error: () => { this.creating.set(false); this.error.set(true); }
    });
  }
  startOrResume(plan: RemediationPlanResponse, day: RemediationPlanDay): void {
    if (day.status === 'IN_PROGRESS' && day.attemptId) {
      this.router.navigate(['/exam/take', day.attemptId], { queryParams: { planId: plan.id, day: day.dayNumber } });
      return;
    }
    if (this.startingDay() !== null) return;
    this.pendingSession.set({ plan, day });
    this.sessionDurationMinutes.set(day.dayType === 'FULL_TEST' ? 120 : 60);
    this.durationDialogOpen.set(true);
  }
  chooseSessionDuration(event: Event): void {
    this.sessionDurationMinutes.set(Number((event.target as HTMLSelectElement).value));
  }
  estimatedQuestionCount(): number {
    return Math.max(5, Math.min(120, Math.floor(this.sessionDurationMinutes() * 2 / 3 * 60 / 90)));
  }
  submitSession(): void {
    const pending = this.pendingSession();
    if (!pending || this.startingDay() !== null) return;
    this.startingDay.set(pending.day.dayNumber);
    this.plansApi.startDay(pending.plan.id, pending.day.dayNumber, this.sessionDurationMinutes()).subscribe({
      next: response => {
        this.startingDay.set(null);
        this.durationDialogOpen.set(false);
        const id = response.data?.attempt?.attemptId;
        if (id) this.router.navigate(['/exam/take', id], { queryParams: { planId: pending.plan.id, day: pending.day.dayNumber } });
        else this.error.set(true);
      },
      error: (err: { error?: { code?: number } }) => {
        this.startingDay.set(null);
        this.durationDialogOpen.set(false);
        if (err.error?.code === 1163) {
          this.plansApi.getPlan(pending.plan.id).subscribe({
            next: response => {
              if (response.data) this.plans.update(plans => plans.map(item => item.id === response.data!.id ? response.data! : item));
            },
            error: () => this.error.set(true)
          });
          return;
        }
        this.error.set(true);
      }
    });
  }
}
