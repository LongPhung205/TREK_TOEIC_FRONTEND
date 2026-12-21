import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { PageResponse } from '../models/page-response.model';
import {
  PaymentReceiptResponse,
  PaymentStats,
  PaymentTransactionResponse,
  ReconciliationType,
  SepayInitResponse
} from '../models/payment.model';

@Injectable({
  providedIn: 'root'
})
export class PaymentService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/payment`;
  private readonly adminUrl = `${environment.apiUrl}/admin/payments`;

  initSepayCheckout(enrollmentCode: string, note?: string): Observable<ApiResponse<SepayInitResponse>> {
    return this.http.post<ApiResponse<SepayInitResponse>>(`${this.baseUrl}/sepay/init`, {
      enrollmentCode,
      note
    });
  }

  initPayosCheckout(enrollmentCode: string, note?: string): Observable<ApiResponse<SepayInitResponse>> {
    return this.http.post<ApiResponse<SepayInitResponse>>(`${this.baseUrl}/payos/init`, {
      enrollmentCode,
      note
    });
  }

  initCashCheckout(enrollmentCode: string, note?: string): Observable<ApiResponse<SepayInitResponse>> {
    return this.http.post<ApiResponse<SepayInitResponse>>(`${this.baseUrl}/cash/init`, {
      enrollmentCode,
      note
    });
  }

  getTransactionStatus(transactionCode: string): Observable<ApiResponse<PaymentTransactionResponse>> {
    return this.http.get<ApiResponse<PaymentTransactionResponse>>(`${this.baseUrl}/transactions/${encodeURIComponent(transactionCode)}/status`);
  }

  getEnrollmentPaymentStatus(enrollmentCode: string): Observable<ApiResponse<PaymentTransactionResponse>> {
    return this.http.get<ApiResponse<PaymentTransactionResponse>>(`${this.baseUrl}/enrollments/${encodeURIComponent(enrollmentCode)}/status`);
  }

  getReceipt(transactionCode: string): Observable<ApiResponse<PaymentReceiptResponse>> {
    return this.http.get<ApiResponse<PaymentReceiptResponse>>(`${this.baseUrl}/receipts/${encodeURIComponent(transactionCode)}`);
  }

  getMyPaymentHistory(page = 0, size = 10): Observable<ApiResponse<PageResponse<PaymentTransactionResponse>>> {
    const params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    return this.http.get<ApiResponse<PageResponse<PaymentTransactionResponse>>>(`${this.baseUrl}/history`, { params });
  }

  getAllTransactionsForAdmin(
    status?: string,
    methodCode?: string,
    reconciliationType?: string,
    page = 0,
    size = 15
  ): Observable<ApiResponse<PageResponse<PaymentTransactionResponse>>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    if (status && status !== 'ALL') {
      params = params.set('status', status);
    }
    if (methodCode && methodCode !== 'ALL') {
      params = params.set('methodCode', methodCode);
    }
    if (reconciliationType && reconciliationType !== 'ALL') {
      params = params.set('reconciliationType', reconciliationType);
    }
    return this.http.get<ApiResponse<PageResponse<PaymentTransactionResponse>>>(this.adminUrl, { params });
  }

  getPaymentStats(): Observable<ApiResponse<PaymentStats>> {
    return this.http.get<ApiResponse<PaymentStats>>(`${this.adminUrl}/stats`);
  }

  manualConfirmTransaction(transactionId: number, note?: string): Observable<ApiResponse<PaymentTransactionResponse>> {
    let params = new HttpParams();
    if (note) {
      params = params.set('note', note);
    }
    return this.http.post<ApiResponse<PaymentTransactionResponse>>(`${this.adminUrl}/${transactionId}/manual-confirm`, {}, { params });
  }

  adjustReconciliationStatus(
    transactionId: number,
    reconciliationType: ReconciliationType,
    note: string
  ): Observable<ApiResponse<PaymentTransactionResponse>> {
    const params = new HttpParams()
      .set('reconciliationType', reconciliationType)
      .set('note', note);
    return this.http.put<ApiResponse<PaymentTransactionResponse>>(
      `${this.adminUrl}/${transactionId}/reconciliation`, {}, {params}
    );
  }

  cancelCashTransactionNotReceived(transactionId: number): Observable<ApiResponse<PaymentTransactionResponse>> {
    return this.http.post<ApiResponse<PaymentTransactionResponse>>(
      `${this.adminUrl}/${transactionId}/cash-not-received`, {}
    );
  }

  cancelManualReviewTransaction(transactionId: number, reason: string): Observable<ApiResponse<PaymentTransactionResponse>> {
    const params = new HttpParams().set('reason', reason);
    return this.http.post<ApiResponse<PaymentTransactionResponse>>(
      `${this.adminUrl}/${transactionId}/cancel-review`, {}, { params }
    );
  }

}
