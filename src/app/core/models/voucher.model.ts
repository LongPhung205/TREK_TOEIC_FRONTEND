export type DiscountType = 'PERCENT' | 'FIXED_AMOUNT';
export type VoucherStatus = 'ACTIVE' | 'EXPIRED' | 'DISABLED';

export interface AdminVoucher {
  id: number;
  voucherCode: string;
  voucherName: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderValue?: number | null;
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
  maxDiscountAmount?: number | null;
  minOrderValue?: number | null;
  startDate: string;
  endDate: string;
  usageLimit: number;
}

export interface UpdateVoucherRequest {
  voucherName: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderValue?: number | null;
  startDate: string;
  endDate: string;
  usageLimit: number;
}
