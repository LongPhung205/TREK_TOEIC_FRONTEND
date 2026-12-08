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

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    HeaderComponent,
    FooterComponent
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
        const targetUrl = this.route.snapshot.queryParams['redirectUrl'] || this.route.snapshot.queryParams['returnUrl'];
        if (targetUrl) {
          this.router.navigateByUrl(targetUrl);
          return;
        }

        const role = response.data?.user?.role;
        if (role === 'ADMIN') {
          this.router.navigate(['/admin']);
        } else if (role === 'TEACHER') {
          this.router.navigate(['/teacher']);
        } else if (role === 'STUDENT') {
          this.router.navigate(['/student']);
        } else {
          this.router.navigate(['/']);
        }
      },
      error: err => {
        this.isLoading.set(false);
        const msg = err.error?.message || this.translationService.translate('auth.defaultLoginError');
        this.errorMessage.set(msg);
      }
    });
  }
}
