import { Component, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { StudentExamTestItem, StartTestRequest } from '../../../core/models/exam-attempt.model';
import { environment } from '../../../../environments/environment';

export interface PartMetaOption {
  part: number;
  name: string;
  desc: string;
  questions: number;
  estMinutes: number;
  section: 'LISTENING' | 'READING';
}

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

  // Pre-exam Mode Selection: Full Test vs Practice by Part
  readonly selectedMode = signal<'FULL_TEST' | 'PRACTICE_PART'>('FULL_TEST');
  readonly selectedParts = signal<Set<number>>(new Set([1, 2, 3, 4, 5, 6, 7]));

  readonly partOptions: PartMetaOption[] = [
    { part: 1, name: 'Part 1: Photographs', desc: 'Mô tả tranh', questions: 6, estMinutes: 5, section: 'LISTENING' },
    { part: 2, name: 'Part 2: Question - Response', desc: 'Hỏi & Đáp', questions: 25, estMinutes: 12, section: 'LISTENING' },
    { part: 3, name: 'Part 3: Short Conversations', desc: 'Đoạn hội thoại ngắn', questions: 39, estMinutes: 20, section: 'LISTENING' },
    { part: 4, name: 'Part 4: Short Talks', desc: 'Bài nói ngắn', questions: 30, estMinutes: 18, section: 'LISTENING' },
    { part: 5, name: 'Part 5: Incomplete Sentences', desc: 'Điền câu ngữ pháp & từ vựng', questions: 30, estMinutes: 15, section: 'READING' },
    { part: 6, name: 'Part 6: Text Completion', desc: 'Hoàn thành đoạn văn bản', questions: 16, estMinutes: 10, section: 'READING' },
    { part: 7, name: 'Part 7: Reading Comprehension', desc: 'Đọc hiểu đoạn đơn, đoạn kép, ba', questions: 54, estMinutes: 50, section: 'READING' },
  ];

  readonly selectedQuestionsCount = computed(() => {
    if (this.selectedMode() === 'FULL_TEST') return 200;
    const parts = this.selectedParts();
    return this.partOptions
      .filter(p => parts.has(p.part))
      .reduce((sum, p) => sum + p.questions, 0);
  });

  readonly selectedEstMinutes = computed(() => {
    if (this.selectedMode() === 'FULL_TEST') return 120;
    const parts = this.selectedParts();
    return this.partOptions
      .filter(p => parts.has(p.part))
      .reduce((sum, p) => sum + p.estMinutes, 0);
  });

  readonly canStart = computed(() => {
    if (this.starting()) return false;
    if (this.selectedMode() === 'PRACTICE_PART') {
      return this.selectedParts().size > 0;
    }
    return true;
  });

  // Sample audio player
  private audioElement: HTMLAudioElement | null = null;
  private readonly sampleAudioUrl = `${environment.minioUrl}/questions/audios/ets-2026/test-1/part-1/zenlish-test-01-01.mp3`;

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

  goBack(): void {
    this.router.navigate(['/exam']);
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

  setMode(mode: 'FULL_TEST' | 'PRACTICE_PART'): void {
    this.selectedMode.set(mode);
    if (mode === 'PRACTICE_PART' && this.selectedParts().size === 0) {
      this.selectedParts.set(new Set([1, 2]));
    }
  }

  togglePart(part: number): void {
    const current = new Set(this.selectedParts());
    if (current.has(part)) {
      current.delete(part);
    } else {
      current.add(part);
    }
    this.selectedParts.set(current);
  }

  isPartSelected(part: number): boolean {
    return this.selectedParts().has(part);
  }

  selectAllParts(): void {
    this.selectedParts.set(new Set([1, 2, 3, 4, 5, 6, 7]));
  }

  deselectAllParts(): void {
    this.selectedParts.set(new Set());
  }

  startExam(): void {
    const t = this.test();
    if (!t || !this.canStart()) return;

    if (this.audioElement) {
      this.audioElement.pause();
    }

    this.starting.set(true);

    const payload: StartTestRequest = this.selectedMode() === 'FULL_TEST'
      ? { mode: 'FULL_TEST' }
      : {
          mode: 'PRACTICE_PART',
          parts: Array.from(this.selectedParts()).sort((a, b) => a - b)
        };

    this.examAttemptService.startExamAttempt(t.id, payload).subscribe({
      next: res => {
        this.starting.set(false);
        if (res.data) {
          this.router.navigate(['/exam/take', res.data.attemptId]);
        }
      },
      error: () => {
        this.starting.set(false);
      }
    });
  }
}
