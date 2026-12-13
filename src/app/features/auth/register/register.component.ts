import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { RegisterPayload } from '../../../core/models/auth.model';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';
import { GoogleSignInButtonComponent } from '../../../shared/components/google-sign-in-button/google-sign-in-button.component';
import { navigateForRole, safeInternalRedirect } from '../auth-navigation';

export const targetScoreValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const score = control.value;
  if (score === null || score === undefined || score === '') {
    return null;
  }
  const num = Number(score);
  if (isNaN(num) || num < 10 || num > 990 || num % 5 !== 0) {
    return { invalidTargetScore: true };
  }
  return null;
};

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    HeaderComponent,
    FooterComponent,
    GoogleSignInButtonComponent
  ],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly translationService = inject(TranslationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly socialNotice = signal<string | null>(null);
  readonly showPassword = signal<boolean>(false);
  readonly passwordStrength = signal<number>(0);

  readonly form: FormGroup = this.fb.group({
    fullName: ['', [Validators.required, Validators.maxLength(100)]],
    phoneNumber: ['', [Validators.required, Validators.pattern(/^0\d{9}$/)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(8),
        Validators.maxLength(50),
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
      ]
    ],
    targetScore: [650, [targetScoreValidator]],
    agreePolicy: [true, [Validators.requiredTrue]]
  });

  updatePasswordStrength(): void {
    const val: string = this.form.get('password')?.value || '';
    if (!val || val.length === 0) {
      this.passwordStrength.set(0);
      return;
    }
    let score = 0;
    if (val.length >= 6) {
      score++;
    }
    if (val.length >= 8 && /[A-Z]/.test(val) && /[0-9]/.test(val)) {
      score++;
    }
    if (val.length >= 10 && /[^A-Za-z0-9]/.test(val)) {
      score++;
    }
    this.passwordStrength.set(score);
  }

  togglePasswordVisibility(): void {
    this.showPassword.update(v => !v);
  }

  onSocialLogin(provider: string): void {
    const msg = this.translationService.translate('auth.socialComingSoon', { provider });
    this.socialNotice.set(msg);
  }

  onGoogleCredential(credential: string): void {
    if (this.isLoading()) return;
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.authService.loginWithGoogle(credential, true).subscribe({
      next: response => {
        this.isLoading.set(false);
        const result = response.data;
        const params = this.route.snapshot.queryParams;
        const redirect = safeInternalRedirect(params['redirectUrl'] ?? params['returnUrl']);
        if (result?.state === 'LINK_REQUIRED' && result.challengeId) {
          void this.router.navigate(['/auth/google/link'], { queryParams: {
            challengeId: result.challengeId,
            maskedEmail: result.maskedEmail,
            redirectUrl: redirect ?? undefined
          } });
          return;
        }
        navigateForRole(this.router, result?.user?.role, redirect);
      },
      error: err => {
        this.isLoading.set(false);
        this.errorMessage.set(err.error?.message || this.translationService.translate('auth.googleSignInFailed'));
      }
    });
  }

  onGoogleFailure(): void {
    this.errorMessage.set(this.translationService.translate('auth.googleUnavailable'));
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.socialNotice.set(null);

    const val = this.form.value;
    const payload: RegisterPayload = {
      fullName: val.fullName.trim(),
      email: val.email.trim().toLowerCase(),
      phoneNumber: val.phoneNumber.trim(),
      password: val.password,
      targetScore: val.targetScore ? Number(val.targetScore) : null
    };

    this.authService.register(payload).subscribe({
      next: () => {
        this.isLoading.set(false);
        sessionStorage.setItem('pending_verify_email', payload.email);
        this.router.navigate(['/auth/verify-otp']);
      },
      error: err => {
        this.isLoading.set(false);
        const msg = err.error?.message || this.translationService.translate('auth.defaultLoginError');
        this.errorMessage.set(msg);
      }
    });
  }
}
