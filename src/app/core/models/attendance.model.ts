export type RiskWarningLevel = 'SAFE' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type AcademicStatus = 'ACTIVE' | 'AT_RISK' | 'EXPELLED' | 'GRADUATED';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'EXCUSED' | 'LATE';

export interface AtRiskStudent {
  enrollmentId: number;
  studentId: number;
  studentName: string;
  studentEmail: string;
  studentPhone?: string;
  courseClassId: number;
  classCode: string;
  className: string;
  attendanceRatePercent: number;
  consecutiveAbsences: number;
  totalAbsences: number;
  academicStatus: AcademicStatus;
  riskLevel: RiskWarningLevel;
  isLocked: boolean;
  lockedAt?: string;
  lockReason?: string;
  lastWarningSentAt?: string;
}

export interface ClassAttendanceItem {
  id?: number;
  courseClassId: number;
  sessionNumber: number;
  studentId: number;
  studentName: string;
  studentEmail: string;
  status: AttendanceStatus;
  note?: string;
  markedAt?: string;
}

export interface AttendanceSessionData {
  courseClassId: number;
  sessionNumber: number;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  excusedCount: number;
  lateCount: number;
  attendances: ClassAttendanceItem[];
}

export interface AttendanceAuditEntry {
  id: number;
  attendanceId: number;
  studentId: number;
  studentName: string;
  actorId: number | null;
  actorName: string | null;
  actorEmail: string | null;
  sessionNumber: number;
  action: 'CREATED' | 'UPDATED';
  previousStatus: string | null;
  newStatus: string;
  previousNote: string | null;
  newNote: string | null;
  changedAt: string;
}

export interface SessionAttendanceOverview {
  sessionNumber: number;
  sessionDate: string | null;
  totalStudents: number;
  markedStudentCount: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  attendanceRatePercent: number;
  attendanceMarked: boolean;
}

export interface AttendanceOverview {
  courseClassId: number;
  totalStudents: number;
  totalSessions: number;
  markedSessionCount: number;
  totalPresentCount: number;
  totalLateCount: number;
  totalAbsentCount: number;
  totalExcusedCount: number;
  averageAttendanceRatePercent: number;
  sessions: SessionAttendanceOverview[];
}

export interface RecordAttendanceItemRequest {
  studentId: number;
  status: AttendanceStatus;
  note?: string;
}

export interface RecordAttendanceSessionRequest {
  sessionNumber: number;
  attendances: RecordAttendanceItemRequest[];
}

export interface SendWarningAlertRequest {
  message?: string;
}
