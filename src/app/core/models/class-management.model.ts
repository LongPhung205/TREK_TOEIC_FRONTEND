import { Campus, RoomType } from './classroom.model';

export type ClassStatus = 'OPEN' | 'FULL' | 'IN_PROGRESS' | 'CLOSED';
export type SessionType = 'REGULAR' | 'MAKEUP';
export type SessionStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';

export interface ClassScheduleItem {
  id?: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  defaultClassroomId?: number;
  classroomId?: number;
  classroomCode?: string;
  classroomCampus?: Campus;
}

export interface ScheduledSession {
  id: number;
  classId: number;
  classCode: string;
  sessionNumber: number;
  sessionDate: string;
  startTime: string;
  endTime: string;
  classroomId?: number;
  classroomCode?: string;
  classroomCampus?: Campus;
  teacherId?: number;
  teacherName?: string;
  isSubstitute: boolean;
  originalTeacherId?: number;
  originalTeacherName?: string;
  sessionType: SessionType;
  status: SessionStatus;
  livekitRoomName?: string;
  note?: string;
}

export interface ClassSummary {
  id: number;
  courseId: number;
  courseCode: string;
  courseName: string;
  courseNameEn?: string;
  classCode: string;
  className: string;
  classNameEn?: string;
  learningFormat: RoomType;
  scheduleText: string;
  roomOrLink?: string;
  startDate: string;
  endDate: string;
  maxStudents: number;
  currentStudents: number;
  remainingSeats: number;
  occupancyRate: number;
  status: ClassStatus;
  teacherId?: number;
  teacherName?: string;
  completedSessions: number;
  totalSessions: number;
  schedules: ClassScheduleItem[];
}

export interface ClassKpiStats {
  totalClasses: number;
  openClasses: number;
  inProgressClasses: number;
  totalStudents: number;
}

export interface PreviewScheduleRequest {
  courseId: number;
  startDate: string;
  schedules: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    defaultClassroomId?: number;
  }[];
}

export interface PreviewScheduleResponse {
  totalSessions: number;
  startDate: string;
  calculatedEndDate: string;
  sessions: ScheduledSession[];
}

export interface ClassFilter {
  keyword?: string;
  courseId?: number;
  status?: ClassStatus;
  learningFormat?: RoomType;
}

export interface CreateClassPayload {
  courseId: number;
  classCode: string;
  className: string;
  classNameEn?: string;
  learningFormat: RoomType;
  scheduleText?: string;
  roomOrLink?: string;
  startDate: string;
  endDate?: string;
  maxStudents: number;
  teacherId?: number;
  schedules?: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    defaultClassroomId?: number;
  }[];
}

export interface UpdateClassPayload {
  className: string;
  classNameEn?: string;
  learningFormat: RoomType;
  scheduleText?: string;
  roomOrLink?: string;
  startDate: string;
  endDate?: string;
  maxStudents: number;
  status: ClassStatus;
  teacherId?: number;
  schedules?: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    defaultClassroomId?: number;
  }[];
}

export interface AvailableTeacher {
  id: number;
  fullName: string;
  email: string;
  phone?: string;
}

export interface AvailableClassroom {
  id: number;
  code: string;
  campus: Campus;
  capacity: number;
  roomType: RoomType;
}

export interface AssignSubstitutePayload {
  substituteTeacherId: number;
  reason?: string;
}

export interface RescheduleSessionPayload {
  newDate: string;
  newStartTime: string;
  newEndTime: string;
  newClassroomId?: number;
  newTeacherId?: number;
  reason?: string;
}

export interface CancelSessionPayload {
  reason?: string;
}
