export type RoleType = 'USER' | 'STUDENT' | 'TEACHER' | 'ADMIN';

export interface UserInfo {
  id: number;
  email: string;
  phoneNumber: string;
  role: RoleType;
  fullName: string;
  avatarUrl?: string | null;
  targetScore?: number | null;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  user: UserInfo;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  rePassword: string;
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

export interface RefreshTokenPayload {
  refreshToken: string;
}

export interface LogoutPayload {
  refreshToken?: string | null;
}

