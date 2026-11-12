import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TuiButton, TuiError, TuiLabel, TuiNotification, TuiTextfield } from '@taiga-ui/core';
import { AuthService } from '../../../core/services/auth.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { VerifyOtpPayload } from '../../../core/models/auth.model';

@Component({
  selector: 'app-verify-otp',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TuiButton,
    TuiError,
    TuiLabel,
    TuiNotification,
    TuiTextfield,
    TranslatePipe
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

  readonly email = signal<string>('');
  readonly cooldown = signal<number>(60);
  readonly isLoading = signal<boolean>(false);
  readonly isResending = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  private timerInterval?: ReturnType<typeof setInterval>;

  readonly form: FormGroup = this.fb.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]]
  });

  ngOnInit(): void {
    const storedEmail = sessionStorage.getItem('pending_verify_email');
    if (!storedEmail) {
      this.router.navigate(['/auth/register']);
      return;
    }
    this.email.set(storedEmail);
    this.startCooldownTimer();
  }

  ngOnDestroy(): void {
    this.clearCooldownTimer();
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

