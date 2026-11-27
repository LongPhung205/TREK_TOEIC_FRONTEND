import { Campus, RoomType } from './classroom.model';

export type ClassStatus = 'OPEN' | 'FULL' | 'REGISTRATION_CLOSED' | 'IN_PROGRESS' | 'CLOSED';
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
  className?: string;
  courseName?: string;
  learningFormat?: 'ONLINE' | 'OFFLINE';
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
  bannerUrl?: string;
  startDate: string;
  firstSessionDate?: string;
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

export interface SkippedHoliday {
  date: string;
  holidayName: string;
  reason: string;
}

export interface PreviewScheduleResponse {
  totalSessions: number;
  startDate: string;
  calculatedEndDate: string;
  sessions: ScheduledSession[];
  skippedHolidays?: SkippedHoliday[];
}

export interface ClassFilter {
  keyword?: string;
  courseId?: number;
  teacherId?: number;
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
  bannerUrl?: string;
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
  bannerUrl?: string;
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

export type TransferStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type SuspensionStatus = 'SUSPENDED' | 'RESUMED' | 'EXPIRED';

export interface ClassTransfer {
  id: number;
  studentAccountId: number;
  studentName: string;
  studentEmail: string;
  fromClassId: number;
  fromClassCode: string;
  fromClassName: string;
  toClassId: number;
  toClassCode: string;
  toClassName: string;
  requestReason: string;
  status: TransferStatus;
  approvedById?: number;
  approvedByName?: string;
  approvalNote?: string;
  createdAt: string;
}

export interface StudentSuspension {
  id: number;
  studentAccountId: number;
  studentName: string;
  studentEmail: string;
  classId: number;
  classCode: string;
  className: string;
  courseName: string;
  completedSessionsCount: number;
  totalSessions: number;
  suspendedAt: string;
  expiredDate: string;
  status: SuspensionStatus;
  reason: string;
  resumedClassId?: number;
  resumedClassCode?: string;
  resumedClassName?: string;
}

export interface SuggestedClassForResume {
  classId: number;
  classCode: string;
  className: string;
  currentStudents: number;
  maxStudents: number;
  completedSessions: number;
  totalSessions: number;
  startDate: string;
  endDate?: string;
  scheduleText?: string;
  matchDelta: number;
}

export interface CreateClassTransferPayload {
  studentAccountId: number;
  fromClassId: number;
  toClassId: number;
  reason: string;
}

export interface ApproveTransferPayload {
  approvalNote?: string;
}

export interface RejectTransferPayload {
  rejectionNote: string;
}

export interface CreateSuspensionPayload {
  studentAccountId: number;
  classId: number;
  reason: string;
}

export interface ResumeStudyPayload {
  targetClassId: number;
  note?: string;
}
