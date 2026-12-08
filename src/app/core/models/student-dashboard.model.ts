export interface StudentDashboardTask {
  title: string;
  detail: string;
  status: string;
  route: string;
}

export interface StudentDashboard {
  studentName: string;
  avatarUrl?: string | null;
  targetScore?: number | null;
  currentScore?: number | null;
  latestFullTestAttemptId?: number | null;
  latestFullTestTitle?: string | null;
  streakDays: number;
  practiceMinutes: number;
  completedPracticeCount: number;
  planProgressPercent: number;
  planCompletedDays: number;
  planTargetDays?: number | null;
  activePlanId?: number | null;
  recommendation?: string | null;
  tasks: StudentDashboardTask[];
}
