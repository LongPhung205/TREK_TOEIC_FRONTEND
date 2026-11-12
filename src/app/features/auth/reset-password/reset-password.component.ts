import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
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
import { ResetPasswordPayload } from '../../../core/models/auth.model';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

export const resetPasswordMatchValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const password = control.get('password')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;
  return password && confirmPassword && password !== confirmPassword ? { passwordMismatch: true } : null;
};

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    HeaderComponent,
    FooterComponent
  ],
  templateUrl: './reset-password.component.html',
  styleUrl: './reset-password.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ResetPasswordComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly translationService = inject(TranslationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly token = signal<string | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly showPassword = signal<boolean>(false);
  readonly showConfirmPassword = signal<boolean>(false);

  // 4-Criteria Checklist & Strength Score
  readonly hasMinLength = signal<boolean>(false);
  readonly hasCase = signal<boolean>(false);
  readonly hasNumber = signal<boolean>(false);
  readonly hasSpecial = signal<boolean>(false);
  readonly strengthScore = signal<number>(0);
  readonly passwordsMatch = signal<boolean>(false);

  readonly form: FormGroup = this.fb.group(
    {
      password: [
        '',
        [
          Validators.required,
          Validators.minLength(8),
          Validators.maxLength(50),
          Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
        ]
      ],
      confirmPassword: ['', [Validators.required]]
    },
    { validators: [resetPasswordMatchValidator] }
  );

  ngOnInit(): void {
    const rawToken = this.route.snapshot.queryParams['token'];
    if (!rawToken) {
      this.errorMessage.set(this.translationService.translate('auth.tokenInvalidOrExpired'));
    } else {
      this.token.set(rawToken);
    }
  }

  togglePasswordVisibility(): void {
    this.showPassword.update(v => !v);
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword.update(v => !v);
  }

  onPasswordInput(): void {
    const val: string = this.form.get('password')?.value || '';
    const minLen = val.length >= 8;
    const hasBothCases = /[a-z]/.test(val) && /[A-Z]/.test(val);
    const hasNum = /\d/.test(val);
    const hasSpec = /[@$!%*?&]/.test(val);

    this.hasMinLength.set(minLen);
    this.hasCase.set(hasBothCases);
    this.hasNumber.set(hasNum);
    this.hasSpecial.set(hasSpec);

    let score = 0;
    if (minLen) score++;
    if (hasBothCases) score++;
    if (hasNum) score++;
    if (hasSpec) score++;
    this.strengthScore.set(score);

    this.checkMatch();
  }

  onConfirmPasswordInput(): void {
    this.checkMatch();
  }

  private checkMatch(): void {
    const pwd = this.form.get('password')?.value || '';
    const confirm = this.form.get('confirmPassword')?.value || '';
    this.passwordsMatch.set(pwd.length > 0 && confirm.length > 0 && pwd === confirm);
  }

  onSubmit(): void {
    if (!this.token()) {
      this.errorMessage.set(this.translationService.translate('auth.tokenInvalidOrExpired'));
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const val = this.form.value;
    const payload: ResetPasswordPayload = {
      token: this.token()!,
      password: val.password,
      confirmPassword: val.confirmPassword
    };

    this.authService.resetPassword(payload).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/auth/login'], { queryParams: { reset: 'true' } });
      },
      error: err => {
        this.isLoading.set(false);
        const msg = err.error?.message || this.translationService.translate('auth.tokenInvalidOrExpired');
        this.errorMessage.set(msg);
      }
    });
  }
}
