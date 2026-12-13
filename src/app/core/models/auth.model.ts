export type RoleType = 'USER' | 'STUDENT' | 'TEACHER' | 'ADMIN';

export interface UserInfo {
  id: number;
  email: string;
  phoneNumber: string | null;
  role: RoleType;
  fullName: string;
  avatarUrl?: string | null;
  targetScore?: number | null;
}

export interface AuthResponse {
  user: UserInfo;
}

export interface GoogleLoginResult {
  state: 'AUTHENTICATED' | 'LINK_REQUIRED';
  user?: UserInfo;
  challengeId?: string;
  maskedEmail?: string;
}

export interface GoogleClientConfig {
  clientId: string;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  targetScore?: number | null;
}

export interface RegisterResponse {
  email: string;
  message: string;
  cooldownSeconds: number;
}

export interface VerifyOtpPayload {
  email: string;
  otp: string;
}

export interface ResendOtpPayload {
  email: string;
}

export interface LoginPayload {
  identifier: string;
  password: string;
  rememberMe?: boolean;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
  confirmPassword: string;
}


