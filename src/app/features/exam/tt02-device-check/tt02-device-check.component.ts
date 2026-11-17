import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { StudentExamTestItem } from '../../../core/models/exam-attempt.model';

@Component({
  selector: 'app-tt02-device-check',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './tt02-device-check.component.html',
  styleUrls: ['./tt02-device-check.component.scss']
})
export class Tt02DeviceCheckComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly examAttemptService = inject(ExamAttemptService);

  readonly test = signal<StudentExamTestItem | null>(null);
  readonly loading = signal<boolean>(true);
  readonly starting = signal<boolean>(false);
  readonly isAudioPlaying = signal<boolean>(false);
  readonly audioVolume = signal<number>(80);

  // Sample audio player
  private audioElement: HTMLAudioElement | null = null;
  private readonly sampleAudioUrl = 'http://localhost:9000/trek-toeic/questions/audios/ets-2026/test-1/part-1/zenlish-test-01-01.mp3';

  ngOnInit(): void {
    const testId = Number(this.route.snapshot.paramMap.get('testId'));
    if (!testId || isNaN(testId)) {
      this.router.navigate(['/exam']);
      return;
    }

    this.initAudioPlayer();
    this.loadTestOverview(testId);
  }

  ngOnDestroy(): void {
    if (this.audioElement) {
      this.audioElement.pause();
      this.audioElement.src = '';
      this.audioElement = null;
    }
  }

  private initAudioPlayer(): void {
    this.audioElement = new Audio(this.sampleAudioUrl);
    this.audioElement.volume = this.audioVolume() / 100;

    this.audioElement.onplay = () => this.isAudioPlaying.set(true);
    this.audioElement.onpause = () => this.isAudioPlaying.set(false);
    this.audioElement.onended = () => this.isAudioPlaying.set(false);
    this.audioElement.onerror = () => {
      this.isAudioPlaying.set(false);
    };
  }

  loadTestOverview(testId: number): void {
    this.loading.set(true);
    this.examAttemptService.getTestOverview(testId).subscribe({
      next: res => {
        this.loading.set(false);
        if (res.data) {
          this.test.set(res.data);
        }
      },
      error: () => {
        this.loading.set(false);
        this.router.navigate(['/exam']);
      }
    });
  }

  toggleSampleAudio(): void {
    if (!this.audioElement) return;

    if (this.isAudioPlaying()) {
      this.audioElement.pause();
    } else {
      this.audioElement.currentTime = 0;
      this.audioElement.play().catch(() => {
        this.isAudioPlaying.set(false);
      });
    }
  }

  onVolumeChange(value: number): void {
    this.audioVolume.set(value);
    if (this.audioElement) {
      this.audioElement.volume = value / 100;
    }
  }

  startExam(): void {
    const t = this.test();
    if (!t || this.starting()) return;

    if (this.audioElement) {
      this.audioElement.pause();
    }

    this.starting.set(true);
    this.examAttemptService.startExamAttempt(t.id).subscribe({
      next: res => {
        this.starting.set(false);
        if (res.data) {
          // Điều hướng sang TT03: Phòng thi trực tuyến
          this.router.navigate(['/exam/take', res.data.attemptId]);
        }
      },
      error: () => {
        this.starting.set(false);
      }
    });
  }
}
