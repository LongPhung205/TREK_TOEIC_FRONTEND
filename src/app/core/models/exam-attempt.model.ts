import { PassageType, TestType } from './exam.model';

export type AttemptMode = 'FULL_TEST' | 'PRACTICE_WRONG' | 'PRACTICE_PART' | 'PRACTICE_REMEDIATION';
export type AttemptStatus = 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';

export interface StudentExamTestItem {
  id: number;
  testCode: string;
  title: string;
  titleVi?: string;
  testType: TestType;
  targetPart?: number;
  totalQuestions: number;
  durationMinutes: number;
  targetScore?: number;
  series?: string;
  seriesId?: number;
  imageUrl?: string;
  testNumber?: number;
  totalCompletedAttempts: number;
  hasCompletedByMe: boolean;
  hasInProgressByMe: boolean;
  inProgressAttemptId?: number;
  createdAt?: string;
}

export interface ExamQuestionItem {
  questionId: number;
  displayOrder: number;
  section: 'LISTENING' | 'READING' | string;
  partNumber: number;
  questionNumberInPart?: number;
  questionText?: string;
  audioUrl?: string;
  imageUrl?: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  questionType?: string;
  topicTag?: string;

  // Passage details
  passageId?: number;
  passageCode?: string;
  passageTitle?: string;
  passageText?: string;
  passageAudioUrl?: string;
  passageImageUrls?: string[];
  passageType?: PassageType;
}

export interface StudentAnswerDto {
  questionId: number;
  option?: string | null;
  flagged?: boolean;
}

export interface SaveProgressRequest {
  answers: StudentAnswerDto[];
}

export interface StartPracticeRequest {
  testId: number;
  questionIds: number[];
}

export interface StartTestRequest {
  mode?: AttemptMode;
  parts?: number[];
}

export interface SubmitAttemptRequest {
  answers?: StudentAnswerDto[];
}

export interface AttemptStartResponse {
  attemptId: number;
  testId: number;
  testCode: string;
  testTitle: string;
  mode: AttemptMode;
  durationSeconds: number;
  remainingSeconds: number;
  startedAt: string;
  totalQuestions: number;
  questions: ExamQuestionItem[];
}

export interface AttemptProgressResponse {
  attemptId: number;
  testId: number;
  testCode: string;
  testTitle: string;
  mode: AttemptMode;
  remainingSeconds: number;
  startedAt: string;
  answers: StudentAnswerDto[];
  questions?: ExamQuestionItem[];
}

export interface PartStatDto {
  partNumber: number;
  partName: string;
  section: 'LISTENING' | 'READING' | string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  accuracyPercentage: number;
}

export interface AttemptResultResponse {
  attemptId: number;
  testId: number;
  testCode: string;
  testTitle: string;
  mode: AttemptMode;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string;
  timeSpentSeconds: number;
  totalQuestions: number;
  totalCorrect: number;
  listeningCorrect: number;
  readingCorrect: number;
  listeningScore: number;
  readingScore: number;
  totalScore: number;
  overallAccuracyPercentage: number;
  partStats: PartStatDto[];
}

export interface PartDiagnostic {
  partNumber: number;
  partName: string;
  section: string;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  wrongRate: number;
  accuracyPercentage: number;
}

export interface DiagnosticGroup {
  partNumber: number;
  questionType?: string | null;
  topicTag?: string | null;
  label: string;
  totalCount: number;
  answeredCount: number;
  wrongCount: number;
  unattemptedCount: number;
  wrongRate: number;
}

export interface AttemptDiagnosticResponse {
  attemptId: number;
  parts: PartDiagnostic[];
  wrongGroups: DiagnosticGroup[];
  questionTypeGroups: DiagnosticGroup[];
}

export interface QuestionReviewItem {
  questionId: number;
  displayOrder: number;
  section: string;
  partNumber: number;
  questionNumberInPart?: number;
  questionText?: string;
  audioUrl?: string;
  imageUrl?: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctOption: string;
  selectedOption?: string | null;
  isCorrect: boolean;
  isFlagged: boolean;
  explanation: string;
  transcript?: string;
  questionType?: string;
  topicTag?: string;

  // Passage
  passageId?: number;
  passageCode?: string;
  passageTitle?: string;
  passageText?: string;
  passageAudioUrl?: string;
  passageImageUrls?: string[];
  passageType?: PassageType;
}

export interface AttemptReviewResponse {
  attemptId: number;
  testId: number;
  testCode: string;
  testTitle: string;
  mode: AttemptMode;
  startedAt: string;
  submittedAt: string;
  timeSpentSeconds: number;
  listeningScore: number;
  readingScore: number;
  totalScore: number;
  questions: QuestionReviewItem[];
}

export interface MyAttemptItem {
  attemptId: number;
  testId: number;
  liveExamSessionId?: number | null;
  testCode: string;
  testTitle: string;
  series?: string;
  testType?: 'FULL_TEST' | 'MINI_TEST' | 'SKILL_PRACTICE' | 'ENTRANCE_TEST';
  mode: AttemptMode;
  status: AttemptStatus;
  listeningScore?: number;
  readingScore?: number;
  totalScore?: number;
  totalCorrect: number;
  totalQuestions: number;
  timeSpentSeconds: number;
  startedAt: string;
  submittedAt: string;
}

export interface StudentResultsSummary {
  totalAttempts: number;
  highestScore?: number | null;
  latestScore?: number | null;
  listeningScore?: number | null;
  readingScore?: number | null;
  improvement?: number | null;
  scoreTrend: { submittedAt: string; testTitle: string; totalScore: number; totalCorrect: number; totalQuestions: number }[];
}
