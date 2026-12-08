import { Injectable } from '@angular/core';

/**
 * The browser cannot read authentication cookies. This service only removes
 * credentials written by the previous localStorage/sessionStorage flow.
 */
@Injectable({ providedIn: 'root' })
export class TokenService {
  private readonly accessTokenKey = 'trek_access_token';
  private readonly refreshTokenKey = 'trek_refresh_token';

  constructor() {
    this.clearTokens();
  }

  clearTokens(): void {
    localStorage.removeItem(this.accessTokenKey);
    localStorage.removeItem(this.refreshTokenKey);
    sessionStorage.removeItem(this.accessTokenKey);
    sessionStorage.removeItem(this.refreshTokenKey);
  }
}
