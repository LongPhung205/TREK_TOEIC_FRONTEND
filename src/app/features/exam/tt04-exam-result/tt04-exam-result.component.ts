import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { AttemptResultResponse } from '../../../core/models/exam-attempt.model';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

@Component({
  selector: 'app-tt04-exam-result',
  standalone: true,
  imports: [CommonModule, RouterModule, HeaderComponent, FooterComponent],
  templateUrl: './tt04-exam-result.component.html',
  styleUrls: ['./tt04-exam-result.component.scss']
})
export class Tt04ExamResultComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly examAttemptService = inject(ExamAttemptService);

  readonly attemptId = Number(this.route.snapshot.paramMap.get('attemptId'));
  readonly loading = signal<boolean>(true);
  readonly result = signal<AttemptResultResponse | null>(null);
  readonly startingPractice = signal<boolean>(false);

  ngOnInit(): void {
    if (!this.attemptId || isNaN(this.attemptId)) {
      this.router.navigate(['/exam']);
      return;
    }

    this.loadResult();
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

  formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins} phút ${secs} giây`;
  }

  goToReview(): void {
    this.router.navigate(['/exam/review', this.attemptId]);
  }

  practiceWrongQuestions(): void {
    const res = this.result();
    if (!res || this.startingPractice()) return;

    this.startingPractice.set(true);
    // Fetch review to extract incorrect question IDs
    this.examAttemptService.getAttemptReview(this.attemptId).subscribe({
      next: reviewRes => {
        const wrongQIds = reviewRes.data?.questions
          ?.filter(q => !q.isCorrect)
          ?.map(q => q.questionId) || [];

        if (wrongQIds.length === 0) {
          this.startingPractice.set(false);
          alert('Tuyệt vời! Bạn không làm sai câu nào để luyện lại.');
          return;
        }

        // Call start practice API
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
