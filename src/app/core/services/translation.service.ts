import { HttpBackend, HttpClient } from '@angular/common/http';
import { ApplicationRef, Injectable, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';

export type LanguageCode = 'vi' | 'en';

@Injectable({
  providedIn: 'root'
})
export class TranslationService {
  private readonly httpBackend = inject(HttpBackend);
  private readonly http = new HttpClient(this.httpBackend);
  private readonly appRef = inject(ApplicationRef);
  private readonly STORAGE_KEY = 'trek_lang';

  // In-memory Signal cache for O(1) instant translation lookup with reactive updates
  readonly dictionary = signal<Record<LanguageCode, Record<string, any>>>({
    vi: {},
    en: {}
  });

  readonly currentLang = signal<LanguageCode>(this.getInitialLang());

  constructor() {
    this.loadInitialTranslations();
  }

  loadInitialTranslations(): Promise<void> {
    return new Promise((resolve) => {
      forkJoin({
        vi: this.http.get<Record<string, any>>('/i18n/vi.json'),
        en: this.http.get<Record<string, any>>('/i18n/en.json')
      }).subscribe({
        next: ({ vi, en }) => {
          this.dictionary.set({ vi, en });
          this.appRef.tick();
          resolve();
        },
        error: (err) => {
          console.warn('Could not load i18n files, retrying relative path', err);
          forkJoin({
            vi: this.http.get<Record<string, any>>('i18n/vi.json'),
            en: this.http.get<Record<string, any>>('i18n/en.json')
          }).subscribe({
            next: ({ vi, en }) => {
              this.dictionary.set({ vi, en });
              this.appRef.tick();
              resolve();
            },
            error: (fallbackErr) => {
              console.error('Failed to load i18n files', fallbackErr);
              resolve();
            }
          });
        }
      });
    });
  }

  private getInitialLang(): LanguageCode {
    const saved = localStorage.getItem(this.STORAGE_KEY) as LanguageCode | null;
    if (saved === 'vi' || saved === 'en') {
      return saved;
    }
    // Detect browser preference
    const browserLang = navigator.language?.toLowerCase() ?? '';
    return browserLang.startsWith('en') ? 'en' : 'vi';
  }

  setLanguage(lang: LanguageCode): void {
    if (this.currentLang() === lang) {
      // Force change detection tick even if same language (e.g. initial re-trigger)
      this.appRef.tick();
      return;
    }
    this.currentLang.set(lang);
    localStorage.setItem(this.STORAGE_KEY, lang);
    this.appRef.tick();
  }

  toggleLanguage(): void {
    const next = this.currentLang() === 'vi' ? 'en' : 'vi';
    this.setLanguage(next);
  }

  translate(key: string, params?: Record<string, any> | any[]): string {
    const lang = this.currentLang();
    const dict = this.dictionary()[lang] || {};

    let val = this.resolveNestedKey(dict, key);

    // Fallback to Vietnamese if English key is missing
    if (val === undefined && lang !== 'vi') {
      val = this.resolveNestedKey(this.dictionary()['vi'] || {}, key);
    }

    if (val === undefined) {
      return key; // return key as fallback
    }

    let text = String(val);

    // Interpolate positional arguments {0}, {1} or named {key}
    if (params) {
      if (Array.isArray(params)) {
        params.forEach((param, index) => {
          text = text.replace(new RegExp(`\\{${index}\\}`, 'g'), String(param));
        });
      } else {
        Object.entries(params).forEach(([paramKey, paramVal]) => {
          text = text.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramVal));
        });
      }
    }

    return text;
  }

  formatCurrency(amount?: number | null): string {
    if (amount === undefined || amount === null) {
      return this.currentLang() === 'vi' ? '0 đ' : '0 VND';
    }
    if (this.currentLang() === 'vi') {
      return amount.toLocaleString('vi-VN') + ' đ';
    }
    return amount.toLocaleString('en-US') + ' VND';
  }

  private resolveNestedKey(obj: Record<string, any>, path: string): any {
    if (!obj || !path) return undefined;
    const parts = path.split('.');
    let curr = obj;
    for (const part of parts) {
      if (curr === null || curr === undefined || typeof curr !== 'object') {
        return undefined;
      }
      curr = curr[part];
    }
    return curr;
  }
}

