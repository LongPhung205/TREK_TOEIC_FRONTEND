import { LearningFormat } from './course.model';

export type DiscountType = 'PERCENT' | 'FIXED_AMOUNT';
export type EnrollmentStatus = 'PENDING_PAYMENT' | 'PAID' | 'CANCELLED' | 'EXPIRED';

export interface ApplyVoucherRequest {
  voucherCode: string;
  classId: number;
}

export interface VoucherApplyResponse {
  voucherCode: string;
  voucherName: string;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  originalFee: number;
  finalFee: number;
  message: string;
}

export interface CreateEnrollmentRequest {
  classId: number;
  studentName: string;
  studentPhone: string;
  studentEmail: string;
  voucherCode?: string;
  note?: string;
  termsAgreed: boolean;
}

export interface EnrollmentResponse {
  id: number;
  enrollmentCode: string;
  courseId: number;
  courseName: string;
  classId: number;
  classCode: string;
  className: string;
  learningFormat: LearningFormat;
  scheduleText: string;
  roomOrLink?: string;
  startDate: string;
  studentName: string;
  studentPhone: string;
  studentEmail: string;
  originalFee: number;
  discountAmount: number;
  finalFee: number;
  voucherCode?: string;
  status: EnrollmentStatus;
  holdExpiresAt: string;
  note?: string;
  createdAt: string;
}

export type VoucherStatus = 'ACTIVE' | 'EXPIRED' | 'DISABLED';

export interface AdminVoucher {
  id: number;
  voucherCode: string;
  voucherName: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderValue?: number;
  startDate: string;
  endDate: string;
  usageLimit: number;
  usedCount: number;
  remainingUsage: number;
  status: VoucherStatus;
  active: boolean;
}

export interface CreateVoucherRequest {
  voucherCode: string;
  voucherName: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderValue?: number;
  startDate: string;
  endDate: string;
  usageLimit: number;
}

