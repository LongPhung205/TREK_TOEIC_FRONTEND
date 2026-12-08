import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { interval, startWith } from 'rxjs';
import { Room, RoomEvent } from 'livekit-client';
import { ExamAttemptService } from '../../../../../core/services/exam-attempt.service';
import { LiveExamService } from '../../../../../core/services/live-exam.service';
import { AttemptResultResponse, StudentExamTestItem } from '../../../../../core/models/exam-attempt.model';
import { LiveExamLeaderboard, LiveExamSession } from '../../../../../core/models/live-room.model';
import { Tt03ExamRoomComponent } from '../../../../exam/tt03-exam-room/tt03-exam-room.component';

@Component({
  selector: 'app-live-exam-session',
  standalone: true,
  imports: [CommonModule, FormsModule, Tt03ExamRoomComponent],
  templateUrl: './live-exam-session.component.html',
  styleUrl: './live-exam-session.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LiveExamSessionComponent implements OnInit, OnChanges, OnDestroy {
  @Input({ required: true }) room!: Room;
  @Input() roomId = 0;
  @Input() isHost = false;
  @Output() close = new EventEmitter<void>();

  private readonly examAttemptService = inject(ExamAttemptService);
  private readonly liveExamService = inject(LiveExamService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly onRoomData = this.handleRoomData.bind(this);
  private joining = false;

  readonly tests = signal<StudentExamTestItem[]>([]);
  readonly testKeyword = signal('');
  readonly selectedTestId = signal<number | null>(null);
  readonly mode = signal<'FULL_TEST' | 'PRACTICE_PART'>('FULL_TEST');
  readonly selectedParts = signal<Set<number>>(new Set());
  readonly activeSession = signal<LiveExamSession | null>(null);
  readonly leaderboard = signal<LiveExamLeaderboard | null>(null);
  readonly attemptId = signal<number | null>(null);
  readonly result = signal<AttemptResultResponse | null>(null);
  readonly resultLoading = signal(false);
  readonly hasCompletedAttempt = signal(false);
  readonly secondsLeft = signal(0);
  readonly loading = signal(false);
  readonly loadingTests = signal(false);
  readonly joiningExam = signal(false);
  readonly launching = signal(false);
  readonly cancelling = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    if (this.room) this.room.on(RoomEvent.DataReceived, this.onRoomData);
    if (this.isHost) this.loadTests();
    this.refreshActiveSession();
    interval(1000).pipe(startWith(0), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.updateSecondsLeft();
    });
    interval(5000).pipe(startWith(0), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const session = this.activeSession();
      if (session) this.refreshLeaderboard(session.id);
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['roomId'] && this.roomId > 0 && !this.activeSession()) this.refreshActiveSession();
  }

  ngOnDestroy(): void {
    this.room?.off(RoomEvent.DataReceived, this.onRoomData);
  }

  togglePart(part: number): void {
    this.selectedParts.update(current => {
      const next = new Set(current);
      if (next.has(part)) {
        next.delete(part);
      } else {
        next.add(part);
      }
      return next;
    });
  }

  launch(): void {
    const testId = this.selectedTestId();
    if (!testId || this.launching()) return;
    if (this.mode() === 'PRACTICE_PART' && this.selectedParts().size === 0) {
      this.error.set('Hãy chọn ít nhất một Part.');
      return;
    }
    this.launching.set(true);
    this.error.set('');
    this.liveExamService.launch(this.roomId, {
      testId,
      mode: this.mode(),
      parts: this.mode() === 'PRACTICE_PART' ? [...this.selectedParts()].sort((a, b) => a - b) : []
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.launching.set(false);
        this.activeSession.set(response.data);
        this.publishRoomEvent({ type: 'live_exam_start', sessionId: response.data.id });
        this.refreshLeaderboard(response.data.id);
        this.updateSecondsLeft();
      },
      error: err => {
        this.launching.set(false);
        this.error.set(err?.error?.message || 'Không thể phát bài thi. Vui lòng thử lại.');
      }
    });
  }

  onAttemptCompleted(attemptId: number): void {
    this.attemptId.set(attemptId);
    this.hasCompletedAttempt.set(true);
    this.loadOwnResult(attemptId);
    this.publishRoomEvent({ type: 'live_exam_submitted', sessionId: this.activeSession()?.id });
    const session = this.activeSession();
    if (session) this.refreshLeaderboard(session.id);
  }

  cancelExam(): void {
    const session = this.activeSession();
    if (!this.isHost || !session || session.status !== 'ACTIVE' || this.cancelling()) return;
    if (!window.confirm('Hủy kỳ thi này? Các lượt đang làm sẽ bị dừng và không được lưu kết quả.')) return;
    this.cancelling.set(true);
    this.error.set('');
    this.liveExamService.cancel(this.roomId, session.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.cancelling.set(false);
        this.activeSession.set(response.data);
        this.publishRoomEvent({ type: 'live_exam_cancelled', sessionId: session.id });
        this.refreshLeaderboard(session.id);
      },
      error: err => {
        this.cancelling.set(false);
        this.error.set(err?.error?.message || 'Không thể hủy kỳ thi.');
        const currentSession = this.activeSession();
        if (currentSession) this.refreshLeaderboard(currentSession.id);
      }
    });
  }

  reopenExam(): void {
    const previous = this.activeSession();
    const hasEnded = previous && (previous.status !== 'ACTIVE' || this.secondsLeft() <= 0);
    if (!this.isHost || !previous || !hasEnded || this.launching()) return;
    this.launching.set(true);
    this.error.set('');
    this.liveExamService.launch(this.roomId, {
      testId: previous.testId,
      mode: previous.mode === 'PRACTICE_PART' ? 'PRACTICE_PART' : 'FULL_TEST',
      parts: previous.parts
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.launching.set(false);
        this.activeSession.set(response.data);
        this.leaderboard.set(null);
        this.publishRoomEvent({ type: 'live_exam_start', sessionId: response.data.id });
        this.refreshLeaderboard(response.data.id);
        this.updateSecondsLeft();
      },
      error: err => {
        this.launching.set(false);
        this.error.set(err?.error?.message || 'Không thể mở lại kỳ thi. Vui lòng thử lại.');
      }
    });
  }

  startLateAttempt(): void {
    const session = this.activeSession();
    if (session) this.startAttempt(session);
  }

  remainingText(): string {
    const value = this.secondsLeft();
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const seconds = value % 60;
    return hours > 0
      ? `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
      : `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }

  trackByRank(_index: number, entry: { rank: number }): number { return entry.rank; }

  private loadTests(): void {
    this.searchTests();
  }

  searchTests(): void {
    this.loadingTests.set(true);
    this.examAttemptService.getAvailableTests(undefined, 'ALL', this.testKeyword(), 0, 100)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.tests.set(response.data?.content ?? []);
          this.loadingTests.set(false);
        },
        error: () => {
          this.loadingTests.set(false);
          this.error.set('Không tải được thư viện đề thi.');
        }
      });
  }

  private refreshActiveSession(): void {
    if (!this.roomId) return;
    this.liveExamService.getActive(this.roomId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        const session = response.data;
        if (!session) return;
        if (this.activeSession()?.id !== session.id) {
          this.attemptId.set(null);
          this.result.set(null);
          this.resultLoading.set(false);
          this.hasCompletedAttempt.set(false);
        }
        this.activeSession.set(session);
        this.updateSecondsLeft();
        this.refreshLeaderboard(session.id);
        if (!this.isHost) {
          if (session.myAttemptStatus === 'COMPLETED' && session.myAttemptId) {
            this.attemptId.set(session.myAttemptId);
            this.hasCompletedAttempt.set(true);
            this.loadOwnResult(session.myAttemptId);
          } else if (session.status === 'ACTIVE' && this.secondsLeft() > 0) {
            this.startAttempt(session);
          }
        }
      },
      error: () => {}
    });
  }

  private startAttempt(session: LiveExamSession): void {
    if (this.joining || this.attemptId() || this.result() || session.status !== 'ACTIVE' || this.secondsLeft() <= 0) return;
    this.joining = true;
    this.joiningExam.set(true);
    this.liveExamService.start(this.roomId, session.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.joining = false;
        this.joiningExam.set(false);
        this.attemptId.set(response.data.attemptId);
      },
      error: err => {
        this.joining = false;
        this.joiningExam.set(false);
        this.error.set(err?.error?.message || 'Không thể vào bài thi.');
      }
    });
  }

  private refreshLeaderboard(sessionId: number): void {
    this.liveExamService.getLeaderboard(this.roomId, sessionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => this.leaderboard.set(response.data),
      error: () => {}
    });
  }

  private loadOwnResult(attemptId: number): void {
    this.resultLoading.set(true);
    this.examAttemptService.getAttemptResult(attemptId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.resultLoading.set(false);
        if (this.attemptId() === attemptId) this.result.set(response.data);
      },
      error: () => {
        this.resultLoading.set(false);
        this.error.set('Không tải được kết quả bài thi.');
      }
    });
  }

  retryLoadOwnResult(): void {
    const attemptId = this.attemptId();
    if (attemptId && this.hasCompletedAttempt()) this.loadOwnResult(attemptId);
  }

  private updateSecondsLeft(): void {
    const deadline = this.activeSession()?.deadlineAt;
    this.secondsLeft.set(deadline ? Math.max(0, Math.floor((new Date(deadline).getTime() - Date.now()) / 1000)) : 0);
  }

  private handleRoomData(data: Uint8Array, _participant?: unknown, _kind?: unknown, topic?: string): void {
    if (topic !== 'live_exam_session') return;
    try {
      const event = JSON.parse(new TextDecoder().decode(data)) as { type?: string; sessionId?: number };
      if (event.type === 'live_exam_start') this.refreshActiveSession();
      if (event.type === 'live_exam_cancelled') this.refreshActiveSession();
      if (event.type === 'live_exam_submitted' && event.sessionId === this.activeSession()?.id) {
        if (event.sessionId) this.refreshLeaderboard(event.sessionId);
      }
    } catch { /* Ignore malformed room data packets. */ }
  }

  private publishRoomEvent(event: Record<string, unknown>): void {
    const payload = new TextEncoder().encode(JSON.stringify(event));
    void this.room?.localParticipant.publishData(payload, { reliable: true, topic: 'live_exam_session' });
  }
}
