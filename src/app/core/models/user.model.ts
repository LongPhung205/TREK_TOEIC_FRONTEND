export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT' | 'STAFF';

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  role: UserRole;
  status: 'ACTIVE' | 'LOCKED' | 'PENDING';
}

