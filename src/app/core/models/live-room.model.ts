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
