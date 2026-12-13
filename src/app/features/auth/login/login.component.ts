import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { LoginPayload } from '../../../core/models/auth.model';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';
import { GoogleSignInButtonComponent } from '../../../shared/components/google-sign-in-button/google-sign-in-button.component';
import { navigateForRole, safeInternalRedirect } from '../auth-navigation';

@Component({
  selector: 'app-login',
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
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly translationService = inject(TranslationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly infoMessage = signal<string | null>(null);
  readonly socialNotice = signal<string | null>(null);
  readonly showPassword = signal<boolean>(false);

  readonly form: FormGroup = this.fb.group({
    identifier: ['', [Validators.required]],
    password: ['', [Validators.required]],
    rememberMe: [true]
  });

  ngOnInit(): void {
    const params = this.route.snapshot.queryParams;
    if (params['verified'] === 'true') {
      this.infoMessage.set(this.translationService.translate('auth.verifiedSuccess'));
    } else if (params['reset'] === 'true') {
      this.infoMessage.set(this.translationService.translate('auth.resetSuccess'));
    }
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
    this.socialNotice.set(null);
    this.authService.loginWithGoogle(credential, Boolean(this.form.get('rememberMe')?.value)).subscribe({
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
    const payload: LoginPayload = {
      identifier: val.identifier.trim(),
      password: val.password,
      rememberMe: val.rememberMe
    };

    this.authService.login(payload).subscribe({
      next: response => {
        this.isLoading.set(false);
        const role = response.data?.user?.role;
        const params = this.route.snapshot.queryParams;
        navigateForRole(this.router, role, safeInternalRedirect(params['redirectUrl'] ?? params['returnUrl']));
      },
      error: err => {
        this.isLoading.set(false);
        const msg = err.error?.message || this.translationService.translate('auth.defaultLoginError');
        this.errorMessage.set(msg);
      }
    });
  }
}
