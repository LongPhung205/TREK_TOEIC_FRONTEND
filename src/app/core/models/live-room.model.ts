import { AttemptMode, AttemptStatus } from './exam-attempt.model';

export interface LiveTokenResponse {
  token: string;
  livekitUrl: string;
  roomName: string;
  isHost: boolean;
  participantIdentity: string;
  participantName: string;
}

export interface RoomParticipantInfo {
  id: number;
  userId: number;
  fullName: string;
  avatarUrl?: string;
  role: string;
  firstJoinTime: string;
  lastLeaveTime?: string;
  totalDurationSeconds: number;
  attendanceStatus: string;
  note?: string;
}

export interface LiveRoomState {
  id: number;
  sessionId: number;
  livekitRoomName: string;
  hostUserId: number;
  hostName: string;
  isLocked: boolean;
  isRecording: boolean;
  activeFeature: string;
  participants: RoomParticipantInfo[];
}

export interface ChatMessage {
  id?: number;
  roomId?: number;
  senderId?: number;
  senderName: string;
  messageType: 'TEXT' | 'FILE' | 'SYSTEM' | 'RAISE_HAND';
  content: string;
  attachmentUrl?: string;
  sentAt?: string;
}

export interface SendChatMessageRequest {
  content: string;
  messageType?: string;
  attachmentUrl?: string;
}

export interface WhiteboardState {
  roomId: number;
  strokes: string[];
}

export interface WhiteboardStrokePoint {
  x: number;
  y: number;
}

export interface WhiteboardStroke {
  points: WhiteboardStrokePoint[];
  color: string;
  width: number;
  tool: 'pen' | 'highlighter' | 'eraser';
}

export interface LiveToeicQuiz {
  id: number;
  roomId: number;
  partNumber: number;
  questionText?: string;
  audioUrl?: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctOption?: string;
  quizStatus: 'ACTIVE' | 'CLOSED';
  createdAt?: string;
  totalAnswers?: number;
}

export interface CreateLiveQuizRequest {
  partNumber: number;
  questionText?: string;
  audioUrl?: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctOption: string;
}

export interface SubmitQuizAnswerRequest {
  chosenOption: string;
}

export interface LiveQuizAnswer {
  id: number;
  quizId: number;
  studentId: number;
  chosenOption: string;
  isCorrect?: boolean;
  answeredAt?: string;
}

export interface LiveQuizPollResult {
  quizId: number;
  roomId: number;
  totalAnswers: number;
  countA: number;
  countB: number;
  countC: number;
  countD: number;
  percentA: number;
  percentB: number;
  percentC: number;
  percentD: number;
  correctOption: string;
  quizStatus: string;
}

export interface CreateLiveExamSessionRequest {
  testId: number;
  mode: 'FULL_TEST' | 'PRACTICE_PART';
  parts?: number[];
}

export interface LiveExamSession {
  id: number;
  roomId: number;
  testId: number;
  testTitle: string;
  mode: AttemptMode;
  parts: number[];
  startedAt: string;
  deadlineAt: string;
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  myAttemptId?: number;
  myAttemptStatus?: AttemptStatus;
}

export interface LiveExamLeaderboardEntry {
  rank: number;
  studentName: string;
  totalCorrect: number;
  totalQuestions: number;
  accuracyPercentage: number;
  timeSpentSeconds: number;
}

export interface LiveExamLeaderboard {
  sessionId: number;
  completedCount: number;
  entries: LiveExamLeaderboardEntry[];
}

export interface RoomRecording {
  id: number;
  roomId: number;
  fileName: string;
  fileUrl: string;
  fileSizeBytes: number;
  durationSeconds: number;
  status: string;
  createdAt: string;
}

export interface LiveParticipantAuditItem {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  role: string;
  firstJoinTime?: string;
  lastLeaveTime?: string;
  totalDurationSeconds: number;
  attendanceStatus: string;
  note?: string;
}

export interface LiveSessionSummary {
  sessionId: number;
  roomId: number;
  sessionNumber: number;
  classId: number;
  classCode: string;
  className: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  teacherId?: number;
  teacherName?: string;
  sessionStatus: string;
  isRecording: boolean;
  totalEnrolled: number;
  presentCount: number;
  lateCount: number;
  leftEarlyCount: number;
  absentCount: number;
  attendanceRate: number;
  participants: LiveParticipantAuditItem[];
  recordings: RoomRecording[];
}

export interface UpdateLiveAttendanceRequest {
  participantId: number;
  status: string;
  note?: string;
}
