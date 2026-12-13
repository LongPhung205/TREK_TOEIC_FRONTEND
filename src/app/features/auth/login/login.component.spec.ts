import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ApiResponse } from '../../../core/models/api-response.model';
import { GoogleLoginResult } from '../../../core/models/auth.model';
import { TranslationService } from '../../../core/services/translation.service';
import { LoginComponent } from './login.component';

describe('LoginComponent Google sign-in', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let auth: jasmine.SpyObj<AuthService>;
  let router: Router;

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['loginWithGoogle']);
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: TranslationService, useValue: { translate: () => 'Sign-in failed' } }
      ]
    });
    TestBed.overrideComponent(LoginComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(LoginComponent);
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  it('opens the email verification route without creating a session for an existing email', () => {
    auth.loginWithGoogle.and.returnValue(of({
      code: 1000,
      message: 'ok',
      data: { state: 'LINK_REQUIRED', challengeId: 'opaque-id', maskedEmail: 'us***@example.com' }
    } as ApiResponse<GoogleLoginResult>));

    fixture.componentInstance.onGoogleCredential('signed-id-token');

    expect(router.navigate).toHaveBeenCalledWith(['/auth/google/link'], { queryParams: jasmine.objectContaining({
      challengeId: 'opaque-id', maskedEmail: 'us***@example.com'
    }) });
  });
});
