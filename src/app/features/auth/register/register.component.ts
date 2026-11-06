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
import { Router, RouterLink } from '@angular/router';
import { TuiButton, TuiError, TuiLabel, TuiNotification, TuiTextfield } from '@taiga-ui/core';
import { TuiInputPassword } from '@taiga-ui/kit';
import { AuthService } from '../../../core/services/auth.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { RegisterPayload } from '../../../core/models/auth.model';

export const passwordMatchValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const password = control.get('password')?.value;
  const rePassword = control.get('rePassword')?.value;
  return password && rePassword && password !== rePassword ? { passwordMismatch: true } : null;
};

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
    TuiButton,
    TuiError,
    TuiLabel,
    TuiNotification,
    TuiTextfield,
    TuiInputPassword,
    TranslatePipe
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

  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form: FormGroup = this.fb.group(
    {
      fullName: ['', [Validators.required, Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
      phoneNumber: ['', [Validators.required, Validators.pattern(/^0\d{9}$/)]],
      targetScore: ['', [targetScoreValidator]],
      password: [
        '',
        [
          Validators.required,
          Validators.minLength(8),
          Validators.maxLength(50),
          Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
        ]
      ],
      rePassword: ['', [Validators.required]]
    },
    { validators: [passwordMatchValidator] }
  );

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const val = this.form.value;
    const payload: RegisterPayload = {
      fullName: val.fullName.trim(),
      email: val.email.trim().toLowerCase(),
      phoneNumber: val.phoneNumber.trim(),
      password: val.password,
      rePassword: val.rePassword,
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
        const msg = err.error?.message || 'Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.';
        this.errorMessage.set(msg);
      }
    });
  }
}

