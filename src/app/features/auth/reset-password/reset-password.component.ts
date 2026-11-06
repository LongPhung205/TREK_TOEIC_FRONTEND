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
import { TuiButton, TuiError, TuiLabel, TuiNotification, TuiTextfield } from '@taiga-ui/core';
import { TuiInputPassword } from '@taiga-ui/kit';
import { AuthService } from '../../../core/services/auth.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { ResetPasswordPayload } from '../../../core/models/auth.model';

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
    TuiButton,
    TuiError,
    TuiLabel,
    TuiNotification,
    TuiTextfield,
    TuiInputPassword,
    TranslatePipe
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
      this.errorMessage.set('Mã token khôi phục không tồn tại hoặc liên kết đã bị chỉnh sửa.');
    } else {
      this.token.set(rawToken);
    }
  }

  onSubmit(): void {
    if (!this.token()) {
      this.errorMessage.set('Không có mã token hợp lệ để đặt lại mật khẩu.');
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
        const msg = err.error?.message || 'Mã khôi phục đã hết hạn hoặc không hợp lệ. Vui lòng thử gửi lại yêu cầu.';
        this.errorMessage.set(msg);
      }
    });
  }
}

