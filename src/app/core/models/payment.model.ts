export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'EXPIRED' | 'MANUAL_REVIEW';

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

export interface PaymentStats {
  totalRevenue: number;
  successCount: number;
  pendingCount: number;
  reviewCount: number;
  failedCount: number;
}
