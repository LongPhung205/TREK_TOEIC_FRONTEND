export type AssignmentType = 'QUIZ' | 'ESSAY' | 'AUDIO_RECORDING' | 'MIXED';
export type AssignmentStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED';
export type SubmissionStatus = 'SUBMITTED' | 'GRADED' | 'LATE' | 'RESUBMIT_REQUESTED';
export type EvaluationPeriod = 'MID_TERM' | 'FINAL' | 'MONTHLY' | 'ON_DEMAND';

export interface HomeworkTestPartSelection {
  testId: number;
  partNumber: number;
}

export type HomeworkAttachmentType = 'MATERIAL' | 'ANSWER_KEY';

export interface HomeworkAttachment {
  name: string;
  url: string;
  type: HomeworkAttachmentType;
}

export interface HomeworkAssignment {
  id: number;
  courseClassId: number;
  lessonNumber: number;
  title: string;
  description?: string;
  assignmentType: AssignmentType;
  deadline?: string;
  maxScore: number;
  status: AssignmentStatus;
  resourceUrls?: string;
  testId?: number;
  testParts?: HomeworkTestPartSelection[];
  questionIds?: number[];
  attachments?: HomeworkAttachment[];
  totalSubmissions: number;
  gradedSubmissions: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateHomeworkRequest {
  lessonNumber: number;
  title: string;
  description?: string;
  assignmentType: AssignmentType;
  deadline?: string;
  maxScore?: number;
  status?: AssignmentStatus;
  resourceUrls?: string;
  testId?: number;
  testParts?: HomeworkTestPartSelection[];
  questionIds?: number[];
  attachments?: HomeworkAttachment[];
}

export interface UpdateHomeworkRequest {
  title?: string;
  description?: string;
  assignmentType?: AssignmentType;
  deadline?: string;
  maxScore?: number;
  status?: AssignmentStatus;
  resourceUrls?: string;
  testId?: number;
  testParts?: HomeworkTestPartSelection[];
  questionIds?: number[];
  attachments?: HomeworkAttachment[];
}

export interface HomeworkSubmission {
  id: number;
  assignmentId: number;
  studentId: number;
  studentName: string;
  studentEmail: string;
  submissionText?: string;
  attachmentUrls?: string;
  audioRecordingUrl?: string;
  score?: number;
  teacherFeedback?: string;
  status: SubmissionStatus;
  submittedAt?: string;
  gradedAt?: string;
}

export interface GradeSubmissionRequest {
  score: number;
  teacherFeedback?: string;
}

export interface PartAccuracy {
  partNumber: number;
  partName: string;
  totalQuestions: number;
  correctQuestions: number;
  accuracyPercent: number;
}

export interface ScoreHistoryItem {
  testDate: string;
  testName: string;
  listeningScore: number;
  readingScore: number;
  totalScore: number;
  targetScore?: number;
}

export interface StudentEvaluation {
  id: number;
  studentId: number;
  studentName: string;
  courseClassId: number;
  period: EvaluationPeriod;
  estimatedToeicScore?: number;
  strengthNotes?: string;
  weaknessNotes?: string;
  actionPlan?: string;
  evaluatedByTeacherName?: string;
  createdAt?: string;
}

export interface CreateEvaluationRequest {
  period: EvaluationPeriod;
  estimatedToeicScore?: number;
  strengthNotes?: string;
  weaknessNotes?: string;
  actionPlan?: string;
}

export interface StudentAnalytics {
  studentId: number;
  studentName: string;
  studentEmail: string;
  courseClassId: number;
  classCode: string;
  className: string;
  attendanceRatePercent: number;
  homeworkCompletionRatePercent: number;
  averageHomeworkScore: number;
  partAccuracies: PartAccuracy[];
  scoreHistory: ScoreHistoryItem[];
  frequentErrorTags: string[];
  evaluations: StudentEvaluation[];
}
