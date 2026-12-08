export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'EXPIRED' | 'CANCELLED' | 'MANUAL_REVIEW';

export type ReconciliationType = 'AUTO' | 'PENDING_MANUAL' | 'MANUAL' | 'NEEDS_REVIEW' | 'NONE';

export interface SepayInitResponse {
  transactionCode: string;
  checkoutUrl: string;
  amount: number;
  referenceCode: string;
  expiresAt: string;
  enrollmentCode: string;
  courseName: string;
  className: string;
  studentName: string;
}

export type MomoInitResponse = SepayInitResponse;

export interface PaymentTransactionResponse {
  id: number;
  transactionCode: string;
  enrollmentCode: string;
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  courseName: string;
  className: string;
  amount: number;
  referenceCode: string;
  gatewayTransactionId: string | null;
  status: PaymentStatus;
  checkoutUrl: string;
  receiptCode: string | null;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  note: string | null;
  methodCode?: string;
  methodName?: string;
  reconciliationType?: ReconciliationType;
  reconciledByName?: string | null;
  reconciledAt?: string | null;
}

export interface PaymentReceiptResponse {
  receiptCode: string;
  transactionCode: string;
  enrollmentCode: string;
  studentName: string;
  courseName: string;
  className: string;
  amountPaid: number;
  pdfUrl: string | null;
  issuedAt: string;
}

export interface MonthlyRevenuePoint {
  month: string;
  revenue: number;
}

export interface DailyRevenuePoint {
  day: string;
  revenue: number;
}

export interface PaymentStats {
  totalRevenue: number;
  paidEnrollmentWithoutTransaction?: number;
  paidEnrollmentWithoutTransactionCount?: number;
  successCount: number;
  pendingCount: number;
  reviewCount: number;
  failedCount: number;
  autoReconciledCount?: number;
  autoReconciledRevenue?: number;
  pendingCashCount?: number;
  pendingCashAmount?: number;
  manualReconciledCount?: number;
  manualReconciledRevenue?: number;
  monthlyRevenue?: MonthlyRevenuePoint[];
  dailyRevenue?: DailyRevenuePoint[];
}
