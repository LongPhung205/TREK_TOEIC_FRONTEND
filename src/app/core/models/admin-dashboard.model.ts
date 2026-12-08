export interface TargetScoreStat {
  targetScore: number;
  label: string;
  studentCount: number;
  percentage: number;
}

export interface AdminDashboardStats {
  totalAccounts: number;
  totalStudents: number;
  totalTeachers: number;
  totalCourses: number;
  activeClasses: number;
  totalClasses: number;
  pendingEnrollments: number;
  paidEnrollments: number;
  expiredEnrollments: number;
  totalRevenue: number;
  paidEnrollmentValue: number;
  reconciledPaymentCount: number;
  totalVouchersUsed: number;
  classOccupancyRate: number;
  nearlyFullClassesCount?: number;
  targetScoreStats?: TargetScoreStat[];
}

export interface AdminRecentEnrollment {
  id: number;
  enrollmentCode: string;
  studentName: string;
  studentPhone: string;
  studentEmail: string;
  courseName: string;
  classCode: string;
  className: string;
  finalFee: number;
  status: 'PENDING_PAYMENT' | 'PAID' | 'EXPIRED' | 'CANCELLED';
  holdExpiresAt: string;
  createdAt: string;
}

export interface AdminClassCapacity {
  id: number;
  classCode: string;
  className: string;
  courseName: string;
  courseBannerUrl?: string;
  teacherId?: number;
  teacherName?: string;
  learningFormat: 'ONLINE' | 'OFFLINE';
  scheduleText: string;
  roomOrLink?: string;
  startDate: string;
  endDate?: string;
  maxStudents: number;
  currentStudents: number;
  remainingSeats: number;
  status: 'OPEN' | 'FULL' | 'CLOSED';
  occupancyRate: number;
}
