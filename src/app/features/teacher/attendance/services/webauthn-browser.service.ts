import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class WebAuthnBrowserService {

  /**
   * Kiểm tra xem trình duyệt hiện tại có hỗ trợ FIDO2 / WebAuthn hay không.
   */
  isWebAuthnSupported(): boolean {
    return typeof window !== 'undefined' &&
      window.PublicKeyCredential !== undefined &&
      typeof window.PublicKeyCredential === 'function';
  }

  /**
   * Kích hoạt hộp thoại đăng ký Passkey của trình duyệt (Windows Hello, Touch ID, Security Key).
   * @param creationOptionsJson Chuỗi JSON sinh từ Yubico RelyingParty.toCredentialsCreateJson()
   * @returns Chuỗi JSON của PublicKeyCredential đã serialize sẵn sàng gửi lên backend
   */
  async createPasskey(creationOptionsJson: string): Promise<string> {
    if (!this.isWebAuthnSupported()) {
      throw new Error('Trình duyệt của bạn không hỗ trợ tính năng bảo mật WebAuthn Passkey.');
    }

    const rawOptions = JSON.parse(creationOptionsJson);
    const publicKeyOptions: PublicKeyCredentialCreationOptions = {
      ...rawOptions,
      challenge: this.base64UrlToBuffer(rawOptions.challenge),
      user: {
        ...rawOptions.user,
        id: this.base64UrlToBuffer(rawOptions.user.id)
      },
      excludeCredentials: rawOptions.excludeCredentials?.map((cred: any) => ({
        ...cred,
        id: this.base64UrlToBuffer(cred.id)
      }))
    };

    const credential = (await navigator.credentials.create({
      publicKey: publicKeyOptions
    })) as PublicKeyCredential;

    if (!credential) {
      throw new Error('Không nhận được thông tin xác thực từ thiết bị bảo mật.');
    }

    return this.serializeRegistrationResponse(credential);
  }

  /**
   * Kích hoạt hộp thoại xác thực Passkey bằng PIN / Sinh trắc học (Check-in / Check-out).
   * @param requestOptionsJson Chuỗi JSON sinh từ Yubico AssertionRequest.toCredentialsGetJson()
   * @returns Chuỗi JSON của Assertion response sẵn sàng gửi lên backend
   */
  async getAssertion(requestOptionsJson: string): Promise<string> {
    if (!this.isWebAuthnSupported()) {
      throw new Error('Trình duyệt của bạn không hỗ trợ tính năng bảo mật WebAuthn Passkey.');
    }

    const rawOptions = JSON.parse(requestOptionsJson);
    const publicKeyOptions: PublicKeyCredentialRequestOptions = {
      ...rawOptions,
      challenge: this.base64UrlToBuffer(rawOptions.challenge),
      allowCredentials: rawOptions.allowCredentials?.map((cred: any) => ({
        ...cred,
        id: this.base64UrlToBuffer(cred.id)
      }))
    };

    const credential = (await navigator.credentials.get({
      publicKey: publicKeyOptions
    })) as PublicKeyCredential;

    if (!credential) {
      throw new Error('Xác thực thiết bị Passkey không thành công hoặc bị hủy.');
    }

    return this.serializeAssertionResponse(credential);
  }

  // --- PRIVATE SERIALIZATION HELPERS ---

  private serializeRegistrationResponse(cred: PublicKeyCredential): string {
    const response = cred.response as AuthenticatorAttestationResponse;
    const clientExtensionResults = cred.getClientExtensionResults ? cred.getClientExtensionResults() : {};

    const serialized = {
      id: cred.id,
      rawId: this.bufferToBase64Url(cred.rawId),
      type: cred.type,
      response: {
        clientDataJSON: this.bufferToBase64Url(response.clientDataJSON),
        attestationObject: this.bufferToBase64Url(response.attestationObject)
      },
      clientExtensionResults
    };

    return JSON.stringify(serialized);
  }

  private serializeAssertionResponse(cred: PublicKeyCredential): string {
    const response = cred.response as AuthenticatorAssertionResponse;
    const clientExtensionResults = cred.getClientExtensionResults ? cred.getClientExtensionResults() : {};

    const serialized = {
      id: cred.id,
      rawId: this.bufferToBase64Url(cred.rawId),
      type: cred.type,
      response: {
        clientDataJSON: this.bufferToBase64Url(response.clientDataJSON),
        authenticatorData: this.bufferToBase64Url(response.authenticatorData),
        signature: this.bufferToBase64Url(response.signature),
        userHandle: response.userHandle ? this.bufferToBase64Url(response.userHandle) : null
      },
      clientExtensionResults
    };

    return JSON.stringify(serialized);
  }

  private base64UrlToBuffer(base64Url: string): ArrayBuffer {
    const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
    const base64 = (base64Url + padding)
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray.buffer;
  }

  private bufferToBase64Url(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }
}
