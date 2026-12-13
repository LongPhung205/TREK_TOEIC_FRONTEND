import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ApiResponse } from '../../../core/models/api-response.model';
import { AuthResponse } from '../../../core/models/auth.model';
import { TranslationService } from '../../../core/services/translation.service';
import { GoogleLinkComponent } from './google-link.component';

describe('GoogleLinkComponent', () => {
  let fixture: ComponentFixture<GoogleLinkComponent>;
  let auth: jasmine.SpyObj<AuthService>;

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['verifyGoogleLink']);
    TestBed.configureTestingModule({
      imports: [GoogleLinkComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParams: { redirectUrl: '/teacher/schedule?week=7' } } } },
        { provide: TranslationService, useValue: { translate: () => 'invalid code' } }
      ]
    });
    TestBed.overrideComponent(GoogleLinkComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(GoogleLinkComponent);
  });

  it('keeps the user on the link form when the OTP is rejected', () => {
    auth.verifyGoogleLink.and.returnValue(throwError(() => ({ error: { message: 'Invalid OTP' } })));
    fixture.componentInstance.challengeId.set('opaque-challenge');
    fixture.componentInstance.form.controls.otp.setValue('111111');

    fixture.componentInstance.onSubmit();

    expect(auth.verifyGoogleLink).toHaveBeenCalledWith('opaque-challenge', '111111', true);
    expect(fixture.componentInstance.errorMessage()).toBe('invalid code');
    expect(fixture.componentInstance.isLoading()).toBeFalse();
  });

  it('uses the safe return route after a successful account link', () => {
    const router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    auth.verifyGoogleLink.and.returnValue(of({
      code: 1000,
      message: 'ok',
      data: { user: { id: 4, email: 'user@example.com', phoneNumber: null, role: 'TEACHER', fullName: 'User' } }
    } as ApiResponse<AuthResponse>));
    fixture.componentInstance.challengeId.set('opaque-challenge');
    fixture.componentInstance.form.controls.otp.setValue('123456');

    fixture.componentInstance.onSubmit();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/teacher/schedule?week=7');
  });
});
