import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { UserStateService } from '../../../core/services/user-state.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { RagChatLauncherService } from '../../services/rag-chat-launcher.service';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';

interface RagSource {
  chunkId: number; document: string; page: number | null; category?: string | null; exam?: string | null;
  year?: number | null; testNumber?: number | null; partNumber?: number | null;
  questionNumber?: number | null; chunkType?: string | null;
}
interface RagChunk extends RagSource { content: string; }
interface RagEvidence { chunkId: number; quote: string; }
interface RagLanguageItem { term: string; meaning: string; explanation: string; }
interface RagLanguageAnalysis {
  actionMeaning: string; vocabulary: RagLanguageItem[]; grammar: RagLanguageItem[];
}
interface RagExplanationDetail { text: string; translation: string; evidence: RagEvidence[]; }
interface RagOptionAnalysis {
  option: string;
  optionText: string;
  isCorrect: boolean | null;
  keyStatus: string | null;
  verificationStatus: string | null;
  errorType: string | null;
  explanation: string;
  languageAnalysis: RagLanguageAnalysis | null;
  translation: string;
  comparisonWithCorrectAnswer: {
    correctOption: string; correctOptionText: string; difference: string; reasonNotCorrect: string;
  } | null;
  evidence: RagEvidence[];
}
interface RagTeachingItem { term: string; meaning: string; example: string; explanation: string; }
interface RagTeachingContent {
  vocabulary: RagTeachingItem[]; grammar: RagTeachingItem[]; learningStrategy: string[];
  examTip: string | null; takeaway: string | null;
}
interface RagSourceLimitation { type: string; message: string; }
interface RagQuestionTypeResult {
  questionNumber: number; questionType: string; questionTypeLabel: string; evidence: RagEvidence[];
}
interface RagExplanation {
  questionNumber: number | null;
  correctAnswer: string | null;
  answerStatus: string | null;
  correctExplanation: RagExplanationDetail | null;
  optionAnalysis: RagOptionAnalysis[];
  teachingContent: RagTeachingContent | null;
  questionType: string | null;
  questionTypeLabel: string | null;
  comparison: { questions: { questionNumber: number; questionType: string; description: string }[]; summary: string } | null;
  sourceLimitations: RagSourceLimitation[];
  questionClassifications: RagQuestionTypeResult[];
}
interface RagAnswer { answer: string; sources: RagSource[]; retrievedChunks?: RagChunk[]; conversationId: string | null; explanation?: RagExplanation | null; }
interface RagMessage { question?: string; answer?: string; sources?: RagSource[]; retrievedChunks?: RagChunk[]; explanation?: RagExplanation | null; error?: string; }

@Component({
  selector: 'app-rag-chat',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './rag-chat.component.html',
  styleUrl: './rag-chat.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RagChatComponent {
  private readonly http = inject(HttpClient);
  private readonly userState = inject(UserStateService);
  private readonly i18n = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly launcher = inject(RagChatLauncherService);
  private readonly router = inject(Router);
  @ViewChild('questionInput') private questionInput?: ElementRef<HTMLTextAreaElement>;
  readonly isOpen = signal(false);
  readonly isOnLiveClassroom = signal(this.isLiveClassroomPath(this.router.url));
  readonly isOnAdminPage = signal(this.isAdminPagePath(this.router.url));
  readonly isOnTeacherPage = signal(this.isTeacherPagePath(this.router.url));
  readonly isOnExamPage = signal(this.isExamPagePath(this.router.url));
  readonly isOnExamResultOrReview = signal(this.isExamResultOrReviewPath(this.router.url));
  readonly question = signal('');
  readonly busy = signal(false);
  readonly messages = signal<RagMessage[]>([]);
  private readonly conversationId = signal<string | null>(null);
  readonly canUseChat = computed(() => {
    const role = this.userState.userRole();
    const hiddenDuringExam = this.isOnExamPage() && !this.isOnExamResultOrReview();
    return !this.isOnLiveClassroom() && !this.isOnAdminPage() && !this.isOnTeacherPage() && !hiddenDuringExam
      && this.userState.isAuthenticated() && (role === 'STUDENT' || role === 'TEACHER' || role === 'ADMIN');
  });

  constructor() {
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(event => {
        const liveClassroom = this.isLiveClassroomPath(event.urlAfterRedirects);
        const adminPage = this.isAdminPagePath(event.urlAfterRedirects);
        const teacherPage = this.isTeacherPagePath(event.urlAfterRedirects);
        const examPage = this.isExamPagePath(event.urlAfterRedirects);
        const examResultOrReview = this.isExamResultOrReviewPath(event.urlAfterRedirects);
        this.isOnLiveClassroom.set(liveClassroom);
        this.isOnAdminPage.set(adminPage);
        this.isOnTeacherPage.set(teacherPage);
        this.isOnExamPage.set(examPage);
        this.isOnExamResultOrReview.set(examResultOrReview);
        const suppressed = liveClassroom || adminPage || teacherPage || (examPage && !examResultOrReview);
        if (suppressed) this.isOpen.set(false);
      });
    this.launcher.prompts$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(prompt => this.openWithPrompt(prompt));
  }

  open(): void {
    if (!this.canUseChat()) return;
    this.isOpen.set(true);
    setTimeout(() => this.questionInput?.nativeElement.focus(), 0);
  }

  openWithPrompt(prompt: string): void {
    if (!this.canUseChat()) return;
    this.question.set(prompt);
    this.isOpen.set(true);
    setTimeout(() => {
      const input = this.questionInput?.nativeElement;
      input?.focus();
      input?.setSelectionRange(prompt.length, prompt.length);
    }, 0);
  }

  close(): void { this.isOpen.set(false); }

  ask(): void {
    const question = this.question().trim();
    if (!question || question.length > 2000 || this.busy() || !this.canUseChat()) return;
    this.messages.update(messages => [...messages, { question }]);
    this.question.set('');
    this.busy.set(true);
    this.http.post<RagAnswer>(environment.apiUrl + '/rag/query', {
      question,
      conversationId: this.conversationId()
    })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)))
      .subscribe({
        next: result => this.messages.update(messages => {
          const updated = [...messages];
          this.conversationId.set(result.conversationId ?? this.conversationId());
          updated[updated.length - 1] = {
            ...updated[updated.length - 1],
            answer: result.answer,
            sources: result.sources ?? [],
            retrievedChunks: result.retrievedChunks ?? [],
            explanation: result.explanation ?? null
          };
          return updated;
        }),
        error: (error: HttpErrorResponse) => {
          const key = error.status === 401 ? 'ragChat.loginRequired'
            : error.status === 503 ? 'ragChat.unavailable'
            : 'ragChat.failed';
          this.messages.update(messages => {
            const updated = [...messages];
            updated[updated.length - 1] = { ...updated[updated.length - 1], error: this.i18n.translate(key) };
            return updated;
          });
        }
      });
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.ask();
    } else if (event.key === 'Escape') this.close();
  }

  private isLiveClassroomPath(url: string): boolean {
    return /^\/live\/sessions\/[^/?#]+\/classroom(?:[/?#]|$)/.test(url);
  }

  private isAdminPagePath(url: string): boolean {
    const pathname = url.split(/[?#]/, 1)[0].replace(/\/+$/, '');
    return pathname === '/admin' || pathname.startsWith('/admin/');
  }

  private isTeacherPagePath(url: string): boolean {
    const pathname = url.split(/[?#]/, 1)[0].replace(/\/+$/, '');
    return pathname === '/teacher' || pathname.startsWith('/teacher/');
  }

  private isExamPagePath(url: string): boolean {
    const pathname = url.split(/[?#]/, 1)[0].replace(/\/+$/, '');
    return pathname === '/exam' || pathname.startsWith('/exam/');
  }

  private isExamResultOrReviewPath(url: string): boolean {
    const pathname = url.split(/[?#]/, 1)[0].replace(/\/+$/, '');
    return /^\/exam\/(?:result|review)\/[^/]+$/.test(pathname);
  }
}
