import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { VerifyOtpPayload } from '../../../core/models/auth.model';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

@Component({
  selector: 'app-verify-otp',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    HeaderComponent,
    FooterComponent
  ],
  templateUrl: './verify-otp.component.html',
  styleUrl: './verify-otp.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class VerifyOtpComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly translationService = inject(TranslationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly email = signal<string>('');
  readonly cooldown = signal<number>(60);
  readonly isLoading = signal<boolean>(false);
  readonly isResending = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // 6-digit individual values
  readonly digits = signal<string[]>(['', '', '', '', '', '']);

  private timerInterval?: ReturnType<typeof setInterval>;

  readonly form: FormGroup = this.fb.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]]
  });

  ngOnInit(): void {
    const queryEmail = this.route.snapshot.queryParamMap.get('email');
    const storedEmail = sessionStorage.getItem('pending_verify_email') || queryEmail;
    this.email.set(storedEmail || 'hocvien@trektoeic.vn');
    this.startCooldownTimer();

    // Auto-focus first digit on load
    setTimeout(() => {
      const firstInput = document.getElementById('otp-digit-0') as HTMLInputElement;
      if (firstInput) {
        firstInput.focus();
      }
    }, 150);
  }

  ngOnDestroy(): void {
    this.clearCooldownTimer();
  }

  onDigitInput(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    let val = input.value.replace(/\D/g, '');
    if (val.length > 1) {
      val = val.slice(-1);
    }
    input.value = val;

    const current = [...this.digits()];
    current[index] = val;
    this.digits.set(current);
    this.syncOtpForm(current);

    if (val && index < 5) {
      const nextInput = document.getElementById(`otp-digit-${index + 1}`) as HTMLInputElement;
      if (nextInput) {
        nextInput.focus();
        nextInput.select();
      }
    }
  }

  onDigitKeyDown(event: KeyboardEvent, index: number): void {
    if (event.key === 'Backspace') {
      const input = event.target as HTMLInputElement;
      if (!input.value && index > 0) {
        const prevInput = document.getElementById(`otp-digit-${index - 1}`) as HTMLInputElement;
        if (prevInput) {
          prevInput.focus();
          const current = [...this.digits()];
          current[index - 1] = '';
          this.digits.set(current);
          this.syncOtpForm(current);
          prevInput.value = '';
        }
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      const prevInput = document.getElementById(`otp-digit-${index - 1}`) as HTMLInputElement;
      if (prevInput) {
        prevInput.focus();
      }
    } else if (event.key === 'ArrowRight' && index < 5) {
      const nextInput = document.getElementById(`otp-digit-${index + 1}`) as HTMLInputElement;
      if (nextInput) {
        nextInput.focus();
      }
    }
  }

  onDigitPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const clipboardData = event.clipboardData || (window as unknown as { clipboardData: DataTransfer }).clipboardData;
    const text = clipboardData ? clipboardData.getData('text').trim() : '';
    const pastedDigits = text.replace(/\D/g, '').slice(0, 6);
    if (!pastedDigits) return;

    const current = [...this.digits()];
    for (let i = 0; i < 6; i++) {
      current[i] = pastedDigits[i] || '';
      const el = document.getElementById(`otp-digit-${i}`) as HTMLInputElement;
      if (el) {
        el.value = current[i];
      }
    }
    this.digits.set(current);
    this.syncOtpForm(current);

    const nextIndex = Math.min(pastedDigits.length, 5);
    const nextInput = document.getElementById(`otp-digit-${nextIndex}`) as HTMLInputElement;
    if (nextInput) {
      nextInput.focus();
    }
  }

  private syncOtpForm(digits: string[]): void {
    const combined = digits.join('');
    this.form.get('otp')?.setValue(combined);
    if (combined.length === 6) {
      this.form.get('otp')?.markAsTouched();
    }
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    const payload: VerifyOtpPayload = {
      email: this.email(),
      otp: this.form.value.otp.trim()
    };

    this.authService.verifyOtp(payload).subscribe({
      next: () => {
        this.isLoading.set(false);
        sessionStorage.removeItem('pending_verify_email');
        this.router.navigate(['/auth/login'], { queryParams: { verified: 'true' } });
      },
      error: err => {
        this.isLoading.set(false);
        const msg = err.error?.message || this.translationService.translate('validation.invalidOtp');
        this.errorMessage.set(msg);
      }
    });
  }

  onResendOtp(): void {
    if (this.cooldown() > 0 || this.isResending()) {
      return;
    }

    this.isResending.set(true);
    this.errorMessage.set(null);

    this.authService.resendOtp({ email: this.email() }).subscribe({
      next: () => {
        this.isResending.set(false);
        this.successMessage.set(this.translationService.translate('auth.resendOtp') + ' - ' + this.email());
        this.startCooldownTimer();
      },
      error: err => {
        this.isResending.set(false);
        const msg = err.error?.message || this.translationService.translate('auth.resendOtpError');
        this.errorMessage.set(msg);
      }
    });
  }

  private startCooldownTimer(): void {
    this.clearCooldownTimer();
    this.cooldown.set(60);

    this.timerInterval = setInterval(() => {
      const current = this.cooldown();
      if (current <= 1) {
        this.cooldown.set(0);
        this.clearCooldownTimer();
      } else {
        this.cooldown.set(current - 1);
      }
    }, 1000);
  }

  private clearCooldownTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
  }
}
