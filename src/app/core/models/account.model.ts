import type { RoleType } from './auth.model';
export type { RoleType };

export type GenderType = 'MALE' | 'FEMALE' | 'OTHER';
export type AccountStatusType = 'PENDING' | 'ACTIVE' | 'BANNED';

export type AuditActionType =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'CHANGE_PASSWORD'
  | 'UPDATE_PROFILE'
  | 'UPDATE_AVATAR'
  | 'REVOKE_SESSION'
  | 'UPDATE_NOTIFICATION_SETTING'
  | 'ADMIN_LOCK_ACCOUNT'
  | 'ADMIN_UNLOCK_ACCOUNT'
  | 'ADMIN_CHANGE_ROLE'
  | 'ADMIN_CREATE_ACCOUNT';

export interface AdminCreateAccountRequest {
  email: string;
  phoneNumber: string;
  password: string;
  fullName: string;
  role: RoleType;
  statusAccount: AccountStatusType;
  gender?: GenderType | null;
  dateOfBirth?: string | null;
  targetScore?: number | null;
  teacherCode?: string | null;
  specialization?: string | null;
  toeicScore?: number | null;
  experienceYears?: number | null;
  certificateDetails?: string | null;
}

export type AuditStatusType = 'SUCCESS' | 'FAILED';

export interface StudentProfileInfo {
  placementScore?: number | null;
  targetScore?: number | null;
  currentLevel?: string | null;
}

export interface TeacherProfileInfo {
  teacherCode?: string | null;
  specialization?: string | null;
  toeicScore?: number | null;
  experienceYears?: number | null;
  certificateDetails?: string | null;
}

export interface AccountProfile {
  id: number;
  email: string;
  phoneNumber: string;
  role: RoleType;
  statusAccount: AccountStatusType;
  fullName: string;
  gender?: GenderType | null;
  dateOfBirth?: string | null;
  avatarUrl?: string | null;
  address?: string | null;
  bio?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  studentProfile?: StudentProfileInfo | null;
  teacherProfile?: TeacherProfileInfo | null;
}

export interface UpdateProfilePayload {
  fullName: string;
  phoneNumber: string;
  gender?: GenderType | null;
  dateOfBirth?: string | null;
  address?: string | null;
  bio?: string | null;
  targetScore?: number | null;
  specialization?: string | null;
  experienceYears?: number | null;
  certificateDetails?: string | null;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface AccountSessionItem {
  id: number;
  deviceName?: string | null;
  browser?: string | null;
  os?: string | null;
  ipAddress: string;
  location?: string | null;
  lastActiveAt: string;
  expiresAt: string;
  isCurrentSession: boolean;
}

export interface NotificationSetting {
  notifyScheduleEmail: boolean;
  notifyExamEmail: boolean;
  notifyMarketingEmail: boolean;
  notifyWebPush: boolean;
  updatedAt?: string | null;
}

export interface NotificationSettingPayload {
  notifyScheduleEmail: boolean;
  notifyExamEmail: boolean;
  notifyMarketingEmail: boolean;
  notifyWebPush: boolean;
}

export interface AccountAuditLogItem {
  id: number;
  actionType: AuditActionType;
  actionDescription?: string | null;
  ipAddress: string;
  userAgent?: string | null;
  status: AuditStatusType;
  createdAt: string;
}

export interface AdminAccountItem {
  id: number;
  email: string;
  phoneNumber: string;
  role: RoleType;
  statusAccount: AccountStatusType;
  fullName: string;
  gender?: GenderType | null;
  avatarUrl?: string | null;
  lastLoginAt?: string | null;
  lastLoginIp?: string | null;
  failedAttempts: number;
  lockUntil?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface AdminAccountStats {
  totalAccounts: number;
  totalStudents: number;
  totalTeachers: number;
  totalAdmins: number;
  totalBanned: number;
}

export interface AdminUpdateAccountRequest {
  email: string;
  phoneNumber: string;
  newPassword?: string | null;
  role: RoleType;
  statusAccount: AccountStatusType;
  fullName: string;
  gender?: GenderType | null;
  dateOfBirth?: string | null;
  address?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  targetScore?: number | null;
  placementScore?: number | null;
  teacherCode?: string | null;
  specialization?: string | null;
  toeicScore?: number | null;
  experienceYears?: number | null;
  certificateDetails?: string | null;
}

export interface PageResponse<T> {
  content: T[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  isLast: boolean;
}
