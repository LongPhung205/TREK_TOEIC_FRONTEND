import { ScheduledSession } from './class-management.model';

export interface TeacherProfileSummary {
  accountId: number;
  email: string;
  fullName: string;
  avatarUrl?: string;
  phoneNumber?: string;
  teacherCode?: string;
  specialization?: string;
  toeicScore?: number;
  experienceYears?: number;
  certificateDetails?: string;
}

export interface TeacherKpiStats {
  activeClassesCount: number;
  totalStudentsCount: number;
  completedSessionsCount: number;
  totalSessionsCount: number;
  completionRatePercent: number;
  weeklySessionsCount: number;
  todaySessionsCount: number;
}

export interface TeacherClassSummary {
  classId: number;
  classCode: string;
  className: string;
  courseTitle?: string;
  targetScore?: number;
  learningFormat: 'ONLINE' | 'OFFLINE' | 'HYBRID';
  classroomName?: string;
  roomOrLink?: string;
  bannerUrl?: string;
  teacherId?: number;
  teacherName?: string;
  currentStudents: number;
  maxStudents: number;
  capacityRatePercent: number;
  completedSessions: number;
  totalSessions: number;
  progressPercent: number;
  startDate: string;
  endDate: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'FULL' | 'CLOSED';
  scheduleText?: string;
}

export interface TeacherDashboardOverview {
  profile: TeacherProfileSummary;
  kpi: TeacherKpiStats;
  todaySessions: ScheduledSession[];
  assignedClasses: TeacherClassSummary[];
  upcomingSessions: ScheduledSession[];
}
