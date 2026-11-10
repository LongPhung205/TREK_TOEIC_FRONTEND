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
