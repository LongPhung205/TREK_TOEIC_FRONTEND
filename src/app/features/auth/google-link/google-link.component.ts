import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';
import { navigateForRole, safeInternalRedirect } from '../auth-navigation';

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
  readonly form = this.fb.nonNullable.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    rememberMe: [true]
  });

  ngOnInit(): void {
    const params = this.route.snapshot.queryParams;
    this.challengeId.set(params['challengeId'] ?? '');
    this.maskedEmail.set(params['maskedEmail'] ?? '');
    if (!this.challengeId()) void this.router.navigate(['/auth/login']);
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
