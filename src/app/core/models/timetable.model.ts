import { Campus, ClassroomStatus, RoomType } from './classroom.model';
import { SessionStatus, SessionType } from './class-management.model';

export interface TimetableSession {
  sessionId: number;
  classId: number;
  classCode: string;
  className: string;
  courseCode: string;
  courseName: string;
  sessionNumber: number;
  sessionDate: string; // YYYY-MM-DD
  startTime: string;   // HH:mm:ss
  endTime: string;     // HH:mm:ss
  classroomId?: number;
  classroomCode?: string;
  campus?: Campus;
  teacherId?: number;
  teacherName?: string;
  isSubstitute: boolean;
  status: SessionStatus;
  sessionType: SessionType;
  livekitRoomName?: string;
  currentStudents?: number;
  maxStudents?: number;
}

export interface TimetableDailyCell {
  date: string;         // YYYY-MM-DD
  dayOfWeek: number;    // 2..8
  dayOfWeekLabel: string; // Thứ 2, Thứ 3, ..., Chủ Nhật
  sessions: TimetableSession[];
}

export interface TimetableRoomRow {
  classroomId?: number;
  classroomCode: string;
  campus: Campus;
  capacity?: number;
  roomType: RoomType;
  status: ClassroomStatus;
  totalSessionsInWeek: number;
  roomUtilizationRate: number; // percentage
  cells: TimetableDailyCell[];
}

export interface TimetableGridResponse {
  weekStartDate: string;
  weekEndDate: string;
  weekDates: string[];
  selectedCampus?: Campus;
  totalRooms: number;
  totalSessionsInWeek: number;
  averageUtilizationRate: number;
  rows: TimetableRoomRow[];
}
