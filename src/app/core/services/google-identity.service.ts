import { Injectable, NgZone, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subscription, from, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { GoogleClientConfig } from '../models/auth.model';

interface GoogleCredentialResponse {
  credential: string;
}

interface GoogleIdentityApi {
  initialize(options: { client_id: string; callback: (response: GoogleCredentialResponse) => void }): void;
  renderButton(host: HTMLElement, options: Record<string, string | number | boolean>): void;
}

interface GoogleWindow extends Window {
  google?: { accounts: { id: GoogleIdentityApi } };
}

@Injectable({ providedIn: 'root' })
export class GoogleIdentityService {
  private readonly http = inject(HttpClient);
  private readonly zone = inject(NgZone);
  private readonly configUrl = `${environment.apiUrl}/auth/google/config`;
  private static scriptPromise?: Promise<void>;

  initializeButton(
    host: HTMLElement,
    flow: 'signin' | 'signup',
    onCredential: (credential: string) => void,
    onError: (error: unknown) => void,
    onReady: () => void = () => undefined
  ): Subscription {
    return this.http.get<ApiResponse<GoogleClientConfig>>(this.configUrl).pipe(
      switchMap(response => {
        const clientId = response.data?.clientId?.trim();
        if (!clientId) throw new Error('Google sign-in is not configured');
        return from(this.loadScript()).pipe(tap(() => {
          const google = (window as GoogleWindow).google?.accounts.id;
          if (!google) throw new Error('Google Identity Services failed to initialize');
          google.initialize({
            client_id: clientId,
            callback: result => {
              if (result.credential) this.zone.run(() => onCredential(result.credential));
            }
          });
          google.renderButton(host, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: flow === 'signup' ? 'signup_with' : 'signin_with',
            shape: 'rectangular',
            width: Math.max(220, Math.floor(host.getBoundingClientRect().width || 280))
          });
          onReady();
        }));
      })
    ).subscribe({ error: onError });
  }

  private loadScript(): Promise<void> {
    const googleWindow = window as GoogleWindow;
    if (googleWindow.google?.accounts.id) return Promise.resolve();
    if (!GoogleIdentityService.scriptPromise) {
      GoogleIdentityService.scriptPromise = new Promise<void>((resolve, reject) => {
        const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
        const script = existing ?? document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.dataset['googleIdentity'] = 'true';
        script.onload = () => resolve();
        script.onerror = () => {
          GoogleIdentityService.scriptPromise = undefined;
          reject(new Error('Google Identity Services could not be loaded'));
        };
        if (!existing) document.head.appendChild(script);
      });
    }
    return GoogleIdentityService.scriptPromise;
  }
}
