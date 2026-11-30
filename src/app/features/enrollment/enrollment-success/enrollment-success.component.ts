import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EnrollmentService } from '../../../core/services/enrollment.service';
import { EnrollmentResponse } from '../../../core/models/enrollment.model';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-enrollment-success',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './enrollment-success.component.html',
  styleUrl: './enrollment-success.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EnrollmentSuccessComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly enrollmentService = inject(EnrollmentService);
  readonly translationService = inject(TranslationService);

  readonly enrollment = signal<EnrollmentResponse | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMsg = signal<string | null>(null);
  readonly isCopied = signal<boolean>(false);
  readonly isCopiedTransfer = signal<boolean>(false);

  // Countdown timer signals
  readonly hoursLeft = signal<number>(23);
  readonly minutesLeft = signal<number>(59);
  readonly secondsLeft = signal<number>(59);
  readonly isExpired = signal<boolean>(false);
  readonly isExpiredDismissed = signal<boolean>(false);
  readonly showCancelDialog = signal<boolean>(false);
  readonly isCancelling = signal<boolean>(false);
  readonly showOnlinePaymentModal = signal<boolean>(false);
  readonly isConfirmingPayment = signal<boolean>(false);

  private timerInterval: any;

  ngOnInit(): void {
    const code = this.route.snapshot.paramMap.get('enrollmentCode');
    if (code) {
      this.loadEnrollment(code);
    } else {
      this.errorMsg.set(this.translationService.translate('enrollment.errNotFound'));
      this.isLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
    }
  }

  loadEnrollment(code: string): void {
    this.isLoading.set(true);
    this.enrollmentService.getEnrollmentByCode(code).subscribe({
      next: res => {
        this.isLoading.set(false);
        if (res.data) {
          this.enrollment.set(res.data);
          if (res.data.status === 'PENDING_PAYMENT') {
            this.startCountdown(res.data.holdExpiresAt);
          } else {
            clearInterval(this.timerInterval);
            this.isExpired.set(res.data.status === 'EXPIRED');
          }
        } else {
          this.errorMsg.set(this.translationService.translate('enrollment.errNotFound'));
        }
      },
      error: err => {
        this.isLoading.set(false);
        this.errorMsg.set(this.translationService.translate('enrollment.errLoadFailed'));
        console.error(err);
      }
    });
  }

  private startCountdown(expiresAtStr: string): void {
    clearInterval(this.timerInterval);
    this.isExpired.set(false);
    const timestamp = /(?:Z|[+-][0-9]{2}:[0-9]{2})$/i.test(expiresAtStr)
      ? expiresAtStr : expiresAtStr + '+07:00';
    const expiresAt = Date.parse(timestamp);

    const updateTimer = () => {
      const now = new Date().getTime();
      const distance = expiresAt - now;

      if (!Number.isFinite(distance) || distance <= 0) {
        this.isExpired.set(true);
        this.hoursLeft.set(0);
        this.minutesLeft.set(0);
        this.secondsLeft.set(0);
        if (this.timerInterval) clearInterval(this.timerInterval);
        return;
      }

      this.hoursLeft.set(Math.floor(distance / (1000 * 60 * 60)));
      this.minutesLeft.set(Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60)));
      this.secondsLeft.set(Math.floor((distance % (1000 * 60)) / 1000));
    };

    updateTimer();
    if (!this.isExpired()) this.timerInterval = setInterval(updateTimer, 1000);
  }

  copyCode(): void {
    const code = this.enrollment()?.enrollmentCode;
    if (code) {
      navigator.clipboard.writeText(code).then(() => {
        this.isCopied.set(true);
        setTimeout(() => this.isCopied.set(false), 2000);
      });
    }
  }

  copyTransferContent(): void {
    const content = `${this.enrollment()?.enrollmentCode} ${this.enrollment()?.studentPhone}`;
    navigator.clipboard.writeText(content).then(() => {
      this.isCopiedTransfer.set(true);
      setTimeout(() => this.isCopiedTransfer.set(false), 2000);
    });
  }

  openOnlinePayment(): void {
    const code = this.enrollment()?.enrollmentCode;
    if (code) {
      this.router.navigate(['/payment/checkout', code]);
    } else {
      this.showOnlinePaymentModal.set(true);
    }
  }

  closeOnlinePayment(): void {
    this.showOnlinePaymentModal.set(false);
  }

  simulatePaymentSuccess(): void {
    const code = this.enrollment()?.enrollmentCode;
    if (!code) return;

    this.isConfirmingPayment.set(true);
    this.enrollmentService.confirmPayment(code).subscribe({
      next: res => {
        this.isConfirmingPayment.set(false);
        this.showOnlinePaymentModal.set(false);
        if (res.data) {
          this.enrollment.set(res.data);
          if (this.timerInterval) clearInterval(this.timerInterval);
        }
      },
      error: err => {
        this.isConfirmingPayment.set(false);
        alert(err.error?.message || this.translationService.translate('enrollment.errConfirmPayment'));
      }
    });
  }

  openCancelDialog(): void {
    this.showCancelDialog.set(true);
  }

  closeCancelDialog(): void {
    this.showCancelDialog.set(false);
  }

  confirmCancel(): void {
    const code = this.enrollment()?.enrollmentCode;
    if (!code) return;

    this.isCancelling.set(true);
    this.enrollmentService.cancelEnrollment(code, this.translationService.translate('enrollment.cancelReasonUser')).subscribe({
      next: res => {
        this.isCancelling.set(false);
        this.showCancelDialog.set(false);
        if (res.data) {
          this.enrollment.set(res.data);
          if (this.timerInterval) clearInterval(this.timerInterval);
        }
      },
      error: err => {
        this.isCancelling.set(false);
        alert(err.error?.message || this.translationService.translate('enrollment.errCancelHold'));
      }
    });
  }

  formatCurrency(value?: number): string {
    return this.translationService.formatCurrency(value);
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  dismissExpiredDialog(): void {
    this.isExpiredDismissed.set(true);
  }

  padZero(num: number): string {
    return num < 10 ? `0${num}` : `${num}`;
  }
}

