import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {forkJoin} from 'rxjs';
import {HomeworkService} from '../../../../core/services/homework.service';
import {ExamService} from '../../../../core/services/exam.service';
import {
  HomeworkAssignment,
  CreateHomeworkRequest,
  HomeworkAttachment,
  HomeworkAttachmentType
} from '../../../../core/models/homework.model';
import {Question} from '../../../../core/models/exam.model';
import {ScheduledSession} from '../../../../core/models/class-management.model';
import {LiveRoomService} from '../../../../core/services/live-room.service';
import {TranslatePipe} from '../../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-class-homework-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: './class-homework-modal.component.html',
  styleUrl: './class-homework-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ClassHomeworkModalComponent implements OnInit {
  @Input({required: true}) classId = 0;
  @Input() className = '';
  @Output() closed = new EventEmitter<void>();

  private readonly homeworkService = inject(HomeworkService);
  private readonly examService = inject(ExamService);
  private readonly liveRoomService = inject(LiveRoomService);

  readonly assignments = signal<HomeworkAssignment[]>([]);
  readonly sessions = signal<ScheduledSession[]>([]);
  readonly selectedSessionNumber = signal(1);
  readonly showAllSessions = signal(false);
  readonly selectedAssignment = signal<HomeworkAssignment | null>(null);
  readonly questionDetails = signal<Question[]>([]);
  readonly questions = signal<Question[]>([]);
  readonly selectedQuestionIds = signal<number[]>([]);
  readonly attachments = signal<HomeworkAttachment[]>([]);
  readonly search = signal('');
  readonly selectedPart = signal('ALL');
  readonly isLoading = signal(true);
  readonly isLoadingQuestions = signal(false);
  readonly isSaving = signal(false);
  readonly isUploading = signal(false);
  readonly isCreating = signal(false);
  readonly error = signal('');
  readonly title = signal('');
  readonly lessonNumber = signal(1);
  readonly dueDate = signal(this.defaultDueDate());
  readonly maxScore = signal(100);
  readonly instructions = signal('');

  ngOnInit(): void {
    this.loadSessions();
    this.loadAssignments();
    this.loadQuestions();
  }

  loadSessions(): void {
    this.liveRoomService.getClassSessions(this.classId).subscribe({
      next: response => {
        const sessions = [...(response.data || [])].sort((a, b) => a.sessionNumber - b.sessionNumber);
        this.sessions.set(sessions);
        if (sessions.length) {
          const now = new Date();
          const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
          const upcoming = sessions.find(session => session.status !== 'CANCELLED'
            && session.status !== 'COMPLETED' && !!session.sessionDate && session.sessionDate.slice(0, 10) >= today);
          this.selectSession(upcoming?.sessionNumber || sessions[sessions.length - 1].sessionNumber);
        }
      },
      error: () => this.sessions.set([])
    });
  }

  loadAssignments(): void {
    this.isLoading.set(true);
    this.homeworkService.getAssignments(this.classId).subscribe({
      next: response => {
        const assignments = response.data || [];
        this.assignments.set(assignments);
        this.isLoading.set(false);
        const selected = assignments.find(item => item.id === this.selectedAssignment()?.id)?.lessonNumber
          || this.selectedSessionNumber();
        this.selectSession(selected);
      },
      error: () => {
        this.error.set('teacher.homework.loadError');
        this.isLoading.set(false);
      }
    });
  }

  loadQuestions(): void {
    this.isLoadingQuestions.set(true);
    const part = this.selectedPart() === 'ALL' ? 'ALL' : Number(this.selectedPart());
    this.examService.filterQuestions(part, 'ALL', undefined, undefined, this.search(), 0, 50).subscribe({
      next: response => {
        this.questions.set(response.data?.content || []);
        this.isLoadingQuestions.set(false);
      },
      error: () => {
        this.questions.set([]);
        this.isLoadingQuestions.set(false);
      }
    });
  }

  selectSession(sessionNumber: number): void {
    if (this.isCreating()) return;
    this.selectedSessionNumber.set(sessionNumber);
    const assignment = this.assignments().find(item => item.lessonNumber === sessionNumber) || null;
    this.selectedAssignment.set(assignment);
    const ids = assignment?.questionIds || [];
    if (!ids.length) {
      this.questionDetails.set([]);
      return;
    }
    forkJoin(ids.map(id => this.examService.getQuestionById(id))).subscribe({
      next: responses => this.questionDetails.set(responses.map(response => response.data).filter((question): question is Question => !!question)),
      error: () => this.questionDetails.set([])
    });
  }

  visibleSessionNumbers(): number[] {
    const total = Math.max(24, ...this.sessions().map(session => session.sessionNumber));
    const limit = this.showAllSessions() ? total : Math.min(12, total);
    return Array.from({length: limit}, (_, index) => index + 1);
  }

  sessionDate(sessionNumber: number): string | null {
    return this.sessions().find(session => session.sessionNumber === sessionNumber)?.sessionDate || null;
  }

  isSessionAssigned(sessionNumber: number): boolean {
    return this.assignments().some(item => item.lessonNumber === sessionNumber);
  }

  toggleSessionsList(): void {
    this.showAllSessions.update(value => !value);
  }

  sessionLabel(sessionNumber: number): string {
    return `Buổi ${String(sessionNumber).padStart(2, '0')}`;
  }

  toggleQuestion(id: number): void {
    this.selectedQuestionIds.update(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id]);
  }

  isQuestionSelected(id: number): boolean {
    return this.selectedQuestionIds().includes(id);
  }

  uploadAttachment(event: Event, type: HomeworkAttachmentType): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.isUploading.set(true);
    this.error.set('');
    this.homeworkService.uploadMaterial(this.classId, file, type === 'ANSWER_KEY').subscribe({
      next: response => {
        if (response.data) this.attachments.update(items => [...items, {name: file.name, url: response.data!, type}]);
        this.isUploading.set(false);
        input.value = '';
      },
      error: () => {
        this.error.set('teacher.homework.uploadError');
        this.isUploading.set(false);
        input.value = '';
      }
    });
  }

  removeAttachment(index: number): void {
    this.attachments.update(items => items.filter((_, itemIndex) => itemIndex !== index));
  }

  attachmentIcon(fileName: string): string {
    const extension = fileName.split('.').pop()?.toLowerCase();
    if (extension === 'pdf') return 'picture_as_pdf';
    if (['doc', 'docx'].includes(extension || '')) return 'description';
    if (['xls', 'xlsx', 'csv'].includes(extension || '')) return 'table_view';
    return 'attach_file';
  }

  startCreate(): void {
    this.error.set('');
    this.title.set('');
    this.lessonNumber.set(this.selectedSessionNumber());
    this.dueDate.set(this.defaultDueDate());
    this.maxScore.set(100);
    this.instructions.set('');
    this.selectedQuestionIds.set([]);
    this.attachments.set([]);
    this.search.set('');
    this.selectedPart.set('ALL');
    this.loadQuestions();
    this.isCreating.set(true);
  }

  cancelCreate(): void {
    this.isCreating.set(false);
    this.error.set('');
  }

  saveAssignment(): void {
    if (!this.title().trim() || (!this.selectedQuestionIds().length && !this.attachments().length) || this.isSaving() || this.isUploading()) return;
    this.isSaving.set(true);
    this.error.set('');
    const request: CreateHomeworkRequest = {
      lessonNumber: this.lessonNumber(),
      title: this.title().trim(),
      description: this.instructions().trim(),
      assignmentType: 'QUIZ',
      deadline: this.dueDate() || undefined,
      maxScore: this.maxScore(),
      status: 'PUBLISHED',
      questionIds: this.selectedQuestionIds(),
      attachments: this.attachments()
    };
    this.homeworkService.createAssignment(this.classId, request).subscribe({
      next: response => {
        this.isSaving.set(false);
        this.isCreating.set(false);
        this.assignments.update(items => [response.data, ...items]);
        this.selectSession(response.data.lessonNumber);
      },
      error: () => {
        this.error.set('teacher.homework.saveError');
        this.isSaving.set(false);
      }
    });
  }

  get assignmentSessionLabel(): string {
    const number = this.selectedAssignment()?.lessonNumber;
    return number ? `Buổi ${String(number).padStart(2, '0')}` : '—';
  }

  private defaultDueDate(): string {
    const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  }
}
