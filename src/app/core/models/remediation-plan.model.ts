import { AttemptStartResponse, DiagnosticGroup } from './exam-attempt.model';

export type RemediationPlanStatus = 'ACTIVE' | 'COMPLETED';
export type RemediationPlanDayStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';
export type RemediationPlanDayType = 'STUDY' | 'FULL_TEST';

export interface RemediationPlanDay {
  id: number;
  dayNumber: number;
  dayType: RemediationPlanDayType;
  focusPartNumber?: number | null;
  focusQuestionType?: string | null;
  focusTopicTag?: string | null;
  focusLabel: string;
  attemptId?: number | null;
  status: RemediationPlanDayStatus;
  answeredCount: number;
  correctCount: number;
  accuracyPercentage: number;
  mastered: boolean;
  scheduledStartAt?: string | null;
  durationMinutes?: number | null;
}

export interface AvailabilitySlot { dayOfWeek: string; startTime: string; durationMinutes: number; }
export interface AvailabilityPreview { reply: string; slots: AvailabilitySlot[]; }

export interface RemediationPlanResponse {
  id: number;
  baselineAttemptId: number;
  baselineTestTitle: string;
  targetDays: number;
  status: RemediationPlanStatus;
  baselineWrongGroups: DiagnosticGroup[];
  days: RemediationPlanDay[];
  weeklyAvailabilitySlots: AvailabilitySlot[];
}

export interface PlanSessionStartResponse {
  planId: number;
  dayNumber: number;
  attempt: AttemptStartResponse;
}
