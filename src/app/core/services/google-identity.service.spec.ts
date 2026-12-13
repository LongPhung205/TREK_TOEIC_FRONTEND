import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { GoogleIdentityService } from './google-identity.service';

describe('GoogleIdentityService', () => {
  let service: GoogleIdentityService;
  let http: HttpTestingController;
  let previousGoogle: unknown;

  beforeEach(() => {
    previousGoogle = (window as unknown as { google?: unknown }).google;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(GoogleIdentityService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    if (previousGoogle === undefined) delete (window as unknown as { google?: unknown }).google;
    else (window as unknown as { google?: unknown }).google = previousGoogle;
  });

  it('sends only the GIS credential callback to the caller', () => {
    let credentialCallback: ((response: { credential: string }) => void) | undefined;
    const renderButton = jasmine.createSpy('renderButton');
    const initialize = jasmine.createSpy('initialize').and.callFake((options: {
      callback: (response: { credential: string }) => void;
    }) => credentialCallback = options.callback);
    (window as unknown as { google: unknown }).google = { accounts: { id: { initialize, renderButton } } };
    const onCredential = jasmine.createSpy('onCredential');
    const failed = jasmine.createSpy('failed');
    const host = document.createElement('div');

    service.initializeButton(host, 'signin', onCredential, failed);
    http.expectOne(`${environment.apiUrl}/auth/google/config`).flush({ data: { clientId: 'public-client-id' } });

    expect(initialize).toHaveBeenCalled();
    expect(renderButton).toHaveBeenCalledWith(host, jasmine.objectContaining({ text: 'signin_with' }));
    credentialCallback?.({ credential: 'signed-google-credential' });
    expect(onCredential).toHaveBeenCalledOnceWith('signed-google-credential');
    expect(failed).not.toHaveBeenCalled();
  });

  it('reports when Google is not configured', () => {
    const failed = jasmine.createSpy('failed');
    service.initializeButton(document.createElement('div'), 'signup', jasmine.createSpy(), failed);
    http.expectOne(`${environment.apiUrl}/auth/google/config`).flush({ data: { clientId: '' } });
    expect(failed).toHaveBeenCalled();
  });
});
