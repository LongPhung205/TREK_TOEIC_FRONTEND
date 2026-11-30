import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { RemediationPlanDay, RemediationPlanResponse } from '../../../core/models/remediation-plan.model';
import { RemediationPlanService } from '../../../core/services/remediation-plan.service';

@Component({
  selector: 'app-remediation-plan',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslatePipe],
  templateUrl: './remediation-plan.component.html',
  styleUrl: './remediation-plan.component.scss'
})
export class RemediationPlanComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly plans = inject(RemediationPlanService);
  readonly planId = Number(this.route.snapshot.paramMap.get('planId'));
  readonly plan = signal<RemediationPlanResponse | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly startingDay = signal<number | null>(null);
  readonly startError = signal(false);

  ngOnInit(): void {
    if (!Number.isInteger(this.planId) || this.planId < 1) {
      this.error.set(true);
      this.loading.set(false);
      return;
    }
    this.loadPlan();
  }

  loadPlan(): void {
    this.loading.set(true);
    this.error.set(false);
    this.plans.getPlan(this.planId).subscribe({
      next: response => {
        this.plan.set(response.data ?? null);
        this.loading.set(false);
        if (!response.data) this.error.set(true);
      },
      error: () => {
        this.loading.set(false);
        this.error.set(true);
      }
    });
  }

  nextDay(plan: RemediationPlanResponse): RemediationPlanDay | null {
    return plan.days.find(day => day.status !== 'COMPLETED') ?? null;
  }

  completedDaysCount(plan: RemediationPlanResponse): number {
    return plan.days.filter(day => day.status === 'COMPLETED').length;
  }

  startOrResume(day: RemediationPlanDay): void {
    if (this.startingDay() !== null) return;
    this.startError.set(false);
    if (day.status === 'IN_PROGRESS' && day.attemptId) {
      this.router.navigate(['/exam/take', day.attemptId], { queryParams: { planId: this.planId, day: day.dayNumber } });
      return;
    }
    this.startingDay.set(day.dayNumber);
    this.plans.startDay(this.planId, day.dayNumber).subscribe({
      next: response => {
        this.startingDay.set(null);
        const attemptId = response.data?.attempt?.attemptId;
        if (attemptId) {
          this.router.navigate(['/exam/take', attemptId], { queryParams: { planId: this.planId, day: day.dayNumber } });
        } else {
          this.startError.set(true);
        }
      },
      error: () => {
        this.startingDay.set(null);
        this.startError.set(true);
      }
    });
  }
}
