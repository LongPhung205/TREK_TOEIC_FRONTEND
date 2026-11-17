import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { ExamService } from '../../../core/services/exam.service';
import { StudentExamTestItem } from '../../../core/models/exam-attempt.model';
import { TestSeries } from '../../../core/models/exam.model';

@Component({
  selector: 'app-tt01-exam-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './tt01-exam-list.component.html',
  styleUrls: ['./tt01-exam-list.component.scss']
})
export class Tt01ExamListComponent implements OnInit {
  private readonly examAttemptService = inject(ExamAttemptService);
  private readonly examService = inject(ExamService);
  private readonly router = inject(Router);

  // State signals
  readonly tests = signal<StudentExamTestItem[]>([]);
  readonly seriesList = signal<TestSeries[]>([]);
  readonly loading = signal<boolean>(false);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly currentPage = signal<number>(0);

  // Filters
  selectedSeries: string = 'ALL';
  selectedStatus: string = 'ALL';
  searchKeyword: string = '';

  // Resume modal state
  showResumeModal = signal<boolean>(false);
  pendingTest = signal<StudentExamTestItem | null>(null);

  ngOnInit(): void {
    this.loadSeriesList();
    this.loadTests();
  }

  loadSeriesList(): void {
    this.examService.getAllSeries().subscribe({
      next: res => {
        if (res.data) {
          this.seriesList.set(res.data);
        }
      },
      error: () => {}
    });
  }

  loadTests(page: number = 0): void {
    this.loading.set(true);
    this.currentPage.set(page);

    this.examAttemptService
      .getAvailableTests(this.selectedSeries, this.selectedStatus, this.searchKeyword, page, 12)
      .subscribe({
        next: res => {
          this.loading.set(false);
          if (res.data) {
            this.tests.set(res.data.content);
            this.totalElements.set(res.data.totalElements);
            this.totalPages.set(res.data.totalPages);
          }
        },
        error: () => {
          this.loading.set(false);
        }
      });
  }

  onFilterChange(): void {
    this.loadTests(0);
  }

  onSearch(): void {
    this.loadTests(0);
  }

  onStartTest(test: StudentExamTestItem): void {
    // Nếu học viên đang có phiên làm dở dang trên đề này, hiển thị modal hỏi tiếp tục
    if (test.hasInProgressByMe && test.inProgressAttemptId) {
      this.pendingTest.set(test);
      this.showResumeModal.set(true);
      return;
    }

    // Chuyển sang TT02: Hướng dẫn & Kiểm tra thiết bị
    this.router.navigate(['/exam/start', test.id]);
  }

  continueInProgress(): void {
    const test = this.pendingTest();
    if (test && test.inProgressAttemptId) {
      this.showResumeModal.set(false);
      this.router.navigate(['/exam/take', test.inProgressAttemptId]);
    }
  }

  startNewAttempt(): void {
    const test = this.pendingTest();
    if (test) {
      this.showResumeModal.set(false);
      this.router.navigate(['/exam/start', test.id]);
    }
  }

  closeModal(): void {
    this.showResumeModal.set(false);
    this.pendingTest.set(null);
  }
}
