export type ConsultationStatus = 'PENDING' | 'CONTACTED' | 'CONVERTED' | 'CLOSED';

export interface ConsultationRequest {
  id: number;
  fullName: string;
  phone: string;
  socialLink?: string | null;
  school?: string | null;
  purpose: string;
  currentLevel: string;
  targetScore: string;
  trackType: string;
  contactTime: string;
  status: ConsultationStatus;
  adminNote?: string | null;
  createdAt: string;
}

export type CreateConsultationRequest = Omit<ConsultationRequest, 'id' | 'status' | 'adminNote' | 'createdAt'>;
