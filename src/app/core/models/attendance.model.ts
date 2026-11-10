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
