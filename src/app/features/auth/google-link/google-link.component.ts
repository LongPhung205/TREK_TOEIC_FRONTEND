import {ChangeDetectionStrategy, Component, OnInit, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {AuthService} from '../../../core/services/auth.service';
import {TranslationService} from '../../../core/services/translation.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {HeaderComponent} from '../../../shared/components/header/header.component';
import {FooterComponent} from '../../../shared/components/footer/footer.component';
import {navigateForRole, safeInternalRedirect} from '../auth-navigation';

@Component({
  selector: 'app-google-link',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, TranslatePipe, HeaderComponent, FooterComponent],
  templateUrl: './google-link.component.html',
  styleUrl: './google-link.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GoogleLinkComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly translationService = inject(TranslationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly challengeId = signal('');
  readonly maskedEmail = signal('');
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly digits = signal<string[]>(['', '', '', '', '', '']);
  readonly form = this.fb.nonNullable.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    rememberMe: [true]
  });

  ngOnInit(): void {
    const params = this.route.snapshot.queryParams;
    this.challengeId.set(params['challengeId'] ?? '');
    this.maskedEmail.set(params['maskedEmail'] ?? '');
    if (!this.challengeId()) void this.router.navigate(['/auth/login']);

    setTimeout(() => document.getElementById('google-link-otp-0')?.focus(), 150);
  }

  onDigitInput(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const value = input.value.replace(/\D/g, '').slice(-1);
    input.value = value;

    const nextDigits = [...this.digits()];
    nextDigits[index] = value;
    this.digits.set(nextDigits);
    this.syncOtpForm(nextDigits);

    if (value && index < 5) {
      const nextInput = document.getElementById(`google-link-otp-${index + 1}`) as HTMLInputElement | null;
      nextInput?.focus();
      nextInput?.select();
    }
  }

  onDigitKeyDown(event: KeyboardEvent, index: number): void {
    const input = event.target as HTMLInputElement;
    if (event.key === 'Backspace' && !input.value && index > 0) {
      const previousInput = document.getElementById(`google-link-otp-${index - 1}`) as HTMLInputElement | null;
      previousInput?.focus();
      if (previousInput) {
        previousInput.value = '';
        const nextDigits = [...this.digits()];
        nextDigits[index - 1] = '';
        this.digits.set(nextDigits);
        this.syncOtpForm(nextDigits);
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      document.getElementById(`google-link-otp-${index - 1}`)?.focus();
    } else if (event.key === 'ArrowRight' && index < 5) {
      document.getElementById(`google-link-otp-${index + 1}`)?.focus();
    }
  }

  onDigitPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const pastedDigits = event.clipboardData?.getData('text').replace(/\D/g, '').slice(0, 6) ?? '';
    if (!pastedDigits) return;

    const nextDigits = Array.from({length: 6}, (_, index) => pastedDigits[index] ?? '');
    this.digits.set(nextDigits);
    this.syncOtpForm(nextDigits);
    const focusIndex = Math.min(pastedDigits.length, 5);
    document.getElementById(`google-link-otp-${focusIndex}`)?.focus();
  }

  private syncOtpForm(digits: string[]): void {
    const otp = digits.join('');
    this.form.controls.otp.setValue(otp);
    if (otp.length === 6) this.form.controls.otp.markAsTouched();
  }

  onSubmit(): void {
    if (this.form.invalid || !this.challengeId() || this.isLoading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.authService.verifyGoogleLink(this.challengeId(), this.form.controls.otp.value,
      this.form.controls.rememberMe.value).subscribe({
      next: response => {
        this.isLoading.set(false);
        const redirect = safeInternalRedirect(this.route.snapshot.queryParams['redirectUrl']);
        navigateForRole(this.router, response.data?.user?.role, redirect);
      },
      error: err => {
        this.isLoading.set(false);
        const key = err.error?.code === 1011 ? 'auth.googleLinkExpired' : 'auth.googleLinkInvalid';
        this.errorMessage.set(this.translationService.translate(key));
      }
    });
  }
}
