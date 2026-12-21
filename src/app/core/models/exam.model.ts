export type TestType = 'FULL_TEST' | 'MINI_TEST' | 'SKILL_PRACTICE' | 'ENTRANCE_TEST';

export type TestStatus = 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'PUBLISHED' | 'ARCHIVED';

export type DifficultyLevel = 'VERY_EASY' | 'EASY' | 'MEDIUM' | 'HARD' | 'VERY_HARD';

export type QuestionType = 'SINGLE' | 'PASSAGE';

export type PassageType =
  | 'SINGLE_PASSAGE'
  | 'DOUBLE_PASSAGE'
  | 'TRIPLE_PASSAGE'
  | 'CONVERSATION'
  | 'TALK'
  | 'IMAGE'
  | 'MONOLOGUE'
  | 'ARTICLE'
  | 'EMAIL'
  | 'NOTICE'
  | 'DOUBLE'
  | 'TRIPLE';

export interface ToeicTest {
  id: number;
  testCode: string;
  title: string;
  titleVi?: string;
  testType: TestType;
  targetPart?: number;
  totalQuestions: number;
  durationMinutes: number;
  targetScore?: number;
  status: TestStatus;
  createdById?: number;
  createdByName?: string;
  approvedById?: number;
  approvedByName?: string;
  rejectionReason?: string;
  series?: string;
  seriesId?: number;
  imageUrl?: string;
  seriesImageUrl?: string;
  testNumber?: number;
  audioFullUrl?: string;
  createdAt?: string;
  updatedAt?: string;
  approvedAt?: string;
  assignedQuestionsCount: number;
}

export interface TestSeries {
  id: number;
  seriesCode: string;
  seriesName: string;
  category: string;
  imageUrl?: string;
  description?: string;
  targetYear?: number;
  totalTests: number;
  publishedTests: number;
  totalQuestions: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateTestSeriesRequest {
  seriesCode?: string;
  seriesName: string;
  category?: string;
  imageUrl?: string;
  description?: string;
  targetYear?: number;
}

export interface UpdateTestSeriesRequest {
  seriesName: string;
  category?: string;
  imageUrl?: string;
  description?: string;
  targetYear?: number;
}

export interface Question {
  id: number;
  questionCode: string;
  partNumber: number;
  questionText: string;
  imageUrl?: string;
  audioUrl?: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD?: string;
  correctOption?: string;
  difficulty: DifficultyLevel;
  questionType: QuestionType;
  topicTag?: string;
  explanation?: string;
  transcript?: string;
  passageId?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface QuestionPassage {
  id: number;
  passageCode: string;
  partNumber: number;
  passageType: PassageType;
  title?: string;
  passageTitle?: string;
  content?: string;
  passageText?: string;
  audioUrl?: string;
  imageUrls?: string[];
  subQuestionsCount: number;
  questions?: Question[];
  createdAt?: string;
  updatedAt?: string;
}

export interface TestQuestionItem {
  id: number;
  questionId: number;
  displayOrder: number;
  section: string;
  question: Question;
  passage?: QuestionPassage;
}

export interface ToeicTestDetail {
  test: ToeicTest;
  questions: TestQuestionItem[];
}

export type ToeicTestDetailResponse = ToeicTestDetail;

export interface CreateToeicTestRequest {
  testCode: string;
  title: string;
  titleVi?: string;
  testType: TestType;
  targetPart?: number;
  totalQuestions?: number;
  durationMinutes?: number;
  targetScore?: number;
  series?: string;
  seriesId?: number;
  imageUrl?: string;
  testNumber?: number;
  audioFullUrl?: string;
}

export interface UpdateToeicTestRequest {
  title: string;
  titleVi?: string;
  series?: string;
  seriesId?: number;
  durationMinutes?: number;
  targetScore?: number;
  testNumber?: number;
  imageUrl?: string;
  audioFullUrl?: string;
}

export interface CreateSingleQuestionRequest {
  partNumber: number;
  questionText: string;
  imageUrl?: string;
  audioUrl?: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD?: string;
  correctOption: string;
  difficulty?: DifficultyLevel;
  topicTag?: string;
  explanation: string;
  transcript?: string;
}

export interface CreateGroupedQuestionRequest {
  questionText: string;
  imageUrl?: string;
  audioUrl?: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD?: string;
  correctOption: string;
  difficulty?: DifficultyLevel;
  topicTag?: string;
  explanation: string;
  transcript?: string;
}

export interface UpdateQuestionRequest {
  passageId?: number | null;
  partNumber?: number;
  questionText?: string;
  imageUrl?: string;
  audioUrl?: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctOption?: string;
  difficulty?: DifficultyLevel;
  topicTag?: string;
  explanation?: string;
  transcript?: string;
}

export interface CreatePassageRequest {
  partNumber: number;
  passageType: PassageType;
  title?: string;
  content?: string;
  audioUrl?: string;
  imageUrls?: string[];
}

export interface CreatePassageWithQuestionsRequest {
  passageCode?: string;
  partNumber: number;
  passageTitle?: string;
  passageText?: string;
  audioUrl?: string;
  imageUrls?: string[];
  passageType?: PassageType;
  questions: CreateGroupedQuestionRequest[];
}

export interface CreateRandomTestRequest {
  testCode: string;
  title: string;
  titleVi?: string;
  testType: TestType;
  targetPart?: number;
  totalQuestions?: number;
  durationMinutes?: number;
  targetScore?: number;
  series?: string;
  seriesId?: number;
  imageUrl?: string;
  testNumber?: number;
  audioFullUrl?: string;
  partDistribution?: Record<number, number>;
  difficultyMix?: Record<string, number>;
  seriesFilter?: string;
}

export interface RandomTestGenerateRequest {
  testType?: TestType;
  partDistribution?: Record<number, number>;
  difficultyMix?: Record<string, number>;
  seriesFilter?: string;
}

export interface AddTestQuestionsRequest {
  questionIds: number[];
}

export interface QuestionOrderItem {
  questionId: number;
  displayOrder: number;
}

export interface ReorderTestQuestionsRequest {
  orders: QuestionOrderItem[];
}

export interface RejectTestRequest {
  rejectionReason: string;
}

export interface MediaUploadResponse {
  fileUrl: string;
  originalName: string;
  mediaType: string;
  fileSize: number;
}

export interface QuestionImportBatchResponse {
  batchId: number;
  batchCode: string;
  testId?: number;
  totalQuestions: number;
  successCount: number;
  failedCount: number;
  logs: string[];
}

export interface ExamStats {
  totalTests: number;
  totalQuestions: number;
  totalPassages: number;
  totalBatches?: number;
  testsByStatus?: Record<string, number>;
  questionsByPart?: Record<string, number>;
}
