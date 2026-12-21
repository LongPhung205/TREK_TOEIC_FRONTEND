import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { AttemptDiagnosticResponse, AttemptResultResponse, PartStatDto } from '../../../core/models/exam-attempt.model';
import { RemediationPlanService } from '../../../core/services/remediation-plan.service';
import { StudentDashboardService } from '../../../core/services/student-dashboard.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

export interface PartEvaluation {
  tagKey: string;
  cssClass: string;
}

export interface WeaknessInsight {
  partNumber: number;
  partName: string;
  wrongCount: number;
}

@Component({
  selector: 'app-tt04-exam-result',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, TranslatePipe, HeaderComponent, FooterComponent],
  templateUrl: './tt04-exam-result.component.html',
  styleUrls: ['./tt04-exam-result.component.scss']
})
export class Tt04ExamResultComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly examAttemptService = inject(ExamAttemptService);
  private readonly remediationPlanService = inject(RemediationPlanService);
  private readonly studentDashboardService = inject(StudentDashboardService);
  private readonly userState = inject(UserStateService);
  readonly translationService = inject(TranslationService);

  readonly attemptId = Number(this.route.snapshot.paramMap.get('attemptId'));
  readonly loading = signal<boolean>(true);
  readonly result = signal<AttemptResultResponse | null>(null);
  readonly startingPractice = signal<boolean>(false);
  readonly copiedToast = signal<boolean>(false);
  readonly diagnostic = signal<AttemptDiagnosticResponse | null>(null);
  readonly allAttemptPartStats = signal<PartStatDto[]>([]);
  readonly studentTargetScore = signal<number | null>(this.userState.currentUser()?.targetScore ?? null);
  readonly benchmarkPercent = computed(() => {
    const target = this.studentTargetScore();
    return target == null ? 80 : Math.max(0, Math.min(100, Math.round((target / 990) * 100)));
  });
  readonly diagnosticLoading = signal<boolean>(false);
  readonly diagnosticError = signal<boolean>(false);
  readonly expandedDiagnosticPart = signal<number | null>(null);
  readonly diagnosticParts = computed(() => {
    const report = this.diagnostic();
    if (!report) return [];

    return (report.parts || [])
      .filter(part => part.totalQuestions > 0)
      .sort((a, b) => a.partNumber - b.partNumber)
      .map(part => ({
        ...part,
        questionTypes: (report.questionTypeGroups || []).filter(group => group.partNumber === part.partNumber)
      }));
  });
  readonly planFormOpen = signal<boolean>(false);
  readonly targetDays = signal<number>(30);
  readonly creatingPlan = signal<boolean>(false);
  readonly planError = signal<boolean>(false);
  readonly planId = Number(this.route.snapshot.queryParamMap.get('planId')) || null;
  readonly planDay = Number(this.route.snapshot.queryParamMap.get('day')) || null;

  // Computed metrics
  readonly formattedSubmittedTime = computed(() => {
    const res = this.result();
    if (!res?.submittedAt) return '';
    try {
      const d = new Date(res.submittedAt);
      const hours = d.getHours().toString().padStart(2, '0');
      const mins = d.getMinutes().toString().padStart(2, '0');
      const day = d.getDate().toString().padStart(2, '0');
      const month = (d.getMonth() + 1).toString().padStart(2, '0');
      return `${hours}:${mins} • ${day}/${month}/${d.getFullYear()}`;
    } catch {
      return '';
    }
  });

  readonly timeSpentMinutes = computed(() => {
    const secs = this.result()?.timeSpentSeconds || 0;
    return Math.max(1, Math.round(secs / 60));
  });

  readonly cefrInfo = computed(() => {
    const score = this.result()?.totalScore || 0;
    if (score >= 850) {
      return { level: 'C1', key: 'exam.result.cefrC1', rank: 8 };
    }
    if (score >= 785) {
      return { level: 'B2', key: 'exam.result.cefrB2', rank: 15 };
    }
    if (score >= 550) {
      return { level: 'B1', key: 'exam.result.cefrB1', rank: 35 };
    }
    if (score >= 225) {
      return { level: 'A2', key: 'exam.result.cefrA2', rank: 65 };
    }
    return { level: 'A1', key: 'exam.result.cefrA1', rank: 85 };
  });

  readonly listeningAccuracy = computed(() => {
    const res = this.result();
    if (!res) return 0;
    const lParts = (res.partStats || []).filter(p => p.partNumber <= 4 || p.section === 'LISTENING');
    if (lParts.length > 0) {
      const correct = lParts.reduce((acc, p) => acc + p.correctCount, 0);
      const total = lParts.reduce((acc, p) => acc + p.totalQuestions, 0);
      return total > 0 ? Number(((correct / total) * 100).toFixed(1)) : 0;
    }
    return Number(((res.listeningCorrect / Math.max(1, res.totalQuestions / 2)) * 100).toFixed(1));
  });

  readonly readingAccuracy = computed(() => {
    const res = this.result();
    if (!res) return 0;
    const rParts = (res.partStats || []).filter(p => p.partNumber > 4 || p.section === 'READING');
    if (rParts.length > 0) {
      const correct = rParts.reduce((acc, p) => acc + p.correctCount, 0);
      const total = rParts.reduce((acc, p) => acc + p.totalQuestions, 0);
      return total > 0 ? Number(((correct / total) * 100).toFixed(1)) : 0;
    }
    return Number(((res.readingCorrect / Math.max(1, res.totalQuestions / 2)) * 100).toFixed(1));
  });

  readonly avgSpeedPerQuestion = computed(() => {
    const res = this.result();
    if (!res || !res.totalQuestions || !res.timeSpentSeconds) return '36';
    return (res.timeSpentSeconds / res.totalQuestions).toFixed(1);
  });

  readonly avgListeningSpeed = computed(() => {
    const res = this.result();
    if (!res) return '25.0';
    const lTotal = (res.partStats || [])
      .filter(p => p.partNumber <= 4 || p.section === 'LISTENING')
      .reduce((acc, p) => acc + p.totalQuestions, 0) || 100;
    const estSec = (res.timeSpentSeconds || 3600) * 0.42;
    return (estSec / lTotal).toFixed(1);
  });

  readonly avgReadingSpeed = computed(() => {
    const res = this.result();
    if (!res) return '42.0';
    const rTotal = (res.partStats || [])
      .filter(p => p.partNumber > 4 || p.section === 'READING')
      .reduce((acc, p) => acc + p.totalQuestions, 0) || 100;
    const estSec = (res.timeSpentSeconds || 3600) * 0.58;
    return (estSec / rTotal).toFixed(1);
  });

  readonly sortedParts = computed(() => {
    const parts = this.result()?.partStats || [];
    return [...parts].sort((a, b) => a.partNumber - b.partNumber);
  });

  readonly weakestInsights = computed<WeaknessInsight[]>(() => {
    const parts = this.result()?.partStats || [];
    if (!parts.length) return [];
    return [...parts]
      .filter(p => p.accuracyPercentage < 85)
      .sort((a, b) => a.accuracyPercentage - b.accuracyPercentage)
      .slice(0, 3)
      .map(p => ({
        partNumber: p.partNumber,
        partName: this.cleanPartName(p.partName),
        wrongCount: p.wrongCount || (p.totalQuestions - p.correctCount)
      }));
  });

  // Radar chart polygon points calculation
  readonly radarPolygonPoints = computed(() => {
    const parts = this.allAttemptPartStats();
    const accuracyForParts = (partNumbers: number[]) => {
      const selected = parts.filter(part => partNumbers.includes(part.partNumber));
      const total = selected.reduce((sum, part) => sum + (part.totalQuestions || 0), 0);
      const correct = selected.reduce((sum, part) => sum + (part.correctCount || 0), 0);
      return total > 0 ? (correct * 100) / total : 0;
    };

    // Weighted accuracy across every completed attempt, grouped by TOEIC part.
    const skills = [
      accuracyForParts([5]),       // Vocabulary
      accuracyForParts([5, 6]),    // Grammar
      accuracyForParts([7]),       // Reading
      accuracyForParts([4]),       // Short talks
      accuracyForParts([3]),       // Conversations
      accuracyForParts([1, 2])     // Photos and responses
    ];

    const cx = 150;
    const cy = 150;
    const maxR = 115;
    const minR = 25;

    // Angles for hexagon (starting top -90 deg, clockwise every 60 deg)
    const angles = [-Math.PI / 2, -Math.PI / 6, Math.PI / 6, Math.PI / 2, (5 * Math.PI) / 6, (7 * Math.PI) / 6];

    return skills
      .map((val, idx) => {
        const r = minR + (Math.min(100, Math.max(0, val)) / 100) * (maxR - minR);
        const x = Math.round(cx + r * Math.cos(angles[idx]));
        const y = Math.round(cy + r * Math.sin(angles[idx]));
        return `${x},${y}`;
      })
      .join(' ');
  });

  readonly radarAveragePercent = computed(() => {
    const parts = this.allAttemptPartStats();
    const total = parts.reduce((sum, part) => sum + (part.totalQuestions || 0), 0);
    const correct = parts.reduce((sum, part) => sum + (part.correctCount || 0), 0);
    return total > 0 ? Math.round((correct * 1000) / total) / 10 : null;
  });

  ngOnInit(): void {
    if (!this.attemptId || isNaN(this.attemptId)) {
      this.router.navigate(['/exam']);
      return;
    }

    this.loadResult();
    this.loadDiagnostic();
    this.loadAllAttemptPartStats();
    this.loadStudentTargetScore();
  }

  private loadAllAttemptPartStats(): void {
    this.examAttemptService.getMyAllAttemptPartStats().subscribe({
      next: response => this.allAttemptPartStats.set(response.data ?? []),
      error: () => this.allAttemptPartStats.set([])
    });
  }

  private loadStudentTargetScore(): void {
    this.studentDashboardService.getDashboard().subscribe({
      next: response => {
        if (response.data?.targetScore != null) {
          this.studentTargetScore.set(response.data.targetScore);
        }
      },
      error: () => undefined
    });
  }

  loadDiagnostic(): void {
    this.diagnosticLoading.set(true);
    this.diagnosticError.set(false);
    this.examAttemptService.getAttemptDiagnostic(this.attemptId).subscribe({
      next: response => {
        this.diagnostic.set(response.data ?? null);
        this.diagnosticLoading.set(false);
      },
      error: () => {
        this.diagnosticLoading.set(false);
        this.diagnosticError.set(true);
      }
    });
  }

  toggleDiagnosticPart(partNumber: number): void {
    this.expandedDiagnosticPart.update(current => current === partNumber ? null : partNumber);
  }

  createPlan(): void {
    if (this.creatingPlan() || !Number.isInteger(this.targetDays()) || this.targetDays() < 1 || this.targetDays() > 90) return;
    this.creatingPlan.set(true);
    this.planError.set(false);
    this.remediationPlanService.createPlan(this.attemptId, this.targetDays()).subscribe({
      next: response => {
        this.creatingPlan.set(false);
        if (response.data?.id) this.router.navigate(['/student/plan']);
        else this.planError.set(true);
      },
      error: () => {
        this.creatingPlan.set(false);
        this.planError.set(true);
      }
    });
  }

  continuePlan(): void {
    if (this.planId) this.router.navigate(['/exam/learning-plan', this.planId], { queryParams: { day: this.planDay } });
  }

  loadResult(): void {
    this.loading.set(true);
    this.examAttemptService.getAttemptResult(this.attemptId).subscribe({
      next: res => {
        this.loading.set(false);
        if (res.data) {
          this.result.set(res.data);
        }
      },
      error: () => {
        this.loading.set(false);
        this.router.navigate(['/exam']);
      }
    });
  }

  cleanPartName(name: string | undefined | null): string {
    if (!name) return '';
    return name.replace(/^(Part\s*\d+\s*[:-]\s*)+/i, '').trim();
  }

  getPartEvaluation(acc: number): PartEvaluation {
    if (acc >= 90) return { tagKey: 'exam.result.tagExcellent', cssClass: 'tag-excellent' };
    if (acc >= 80) return { tagKey: 'exam.result.tagVeryGood', cssClass: 'tag-verygood' };
    if (acc >= 70) return { tagKey: 'exam.result.tagGood', cssClass: 'tag-good' };
    if (acc >= 50) return { tagKey: 'exam.result.tagAverage', cssClass: 'tag-average' };
    return { tagKey: 'exam.result.tagWeak', cssClass: 'tag-weak' };
  }

  printResult(): void {
    window.print();
  }

  shareResult(): void {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).then(() => {
        this.copiedToast.set(true);
        setTimeout(() => this.copiedToast.set(false), 2500);
      });
    } else {
      this.copiedToast.set(true);
      setTimeout(() => this.copiedToast.set(false), 2500);
    }
  }

  goToReview(): void {
    this.router.navigate(['/exam/review', this.attemptId]);
  }

  practiceWrongQuestions(): void {
    const res = this.result();
    if (!res || this.startingPractice()) return;

    this.startingPractice.set(true);
    this.examAttemptService.getAttemptReview(this.attemptId).subscribe({
      next: reviewRes => {
        const wrongQIds = reviewRes.data?.questions
          ?.filter(q => !q.isCorrect)
          ?.map(q => q.questionId) || [];

        if (wrongQIds.length === 0) {
          this.startingPractice.set(false);
          const msg = this.translationService.translate('exam.result.alertNoWrong');
          alert(msg);
          return;
        }

        this.examAttemptService.startPracticeAttempt({
          testId: res.testId,
          questionIds: wrongQIds
        }).subscribe({
          next: practiceRes => {
            this.startingPractice.set(false);
            if (practiceRes.data) {
              this.router.navigate(['/exam/take', practiceRes.data.attemptId]);
            }
          },
          error: () => {
            this.startingPractice.set(false);
          }
        });
      },
      error: () => {
        this.startingPractice.set(false);
      }
    });
  }

  retakeTest(): void {
    const res = this.result();
    if (res) {
      this.router.navigate(['/exam/start', res.testId]);
    }
  }
}
