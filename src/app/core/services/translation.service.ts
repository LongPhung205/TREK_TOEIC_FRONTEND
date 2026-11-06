import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

export type LanguageCode = 'vi' | 'en';

@Injectable({
  providedIn: 'root'
})
export class TranslationService {
  private readonly http = inject(HttpClient);
  private readonly STORAGE_KEY = 'trek_lang';

  // In-memory cache for O(1) instant translation lookup
  private dictionaryCache: Record<LanguageCode, Record<string, any>> = {
    vi: {},
    en: {}
  };

  readonly currentLang = signal<LanguageCode>(this.getInitialLang());

  constructor() {
    this.loadDictionaries();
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
    if (this.currentLang() === lang) return;
    this.currentLang.set(lang);
    localStorage.setItem(this.STORAGE_KEY, lang);
  }

  toggleLanguage(): void {
    const next = this.currentLang() === 'vi' ? 'en' : 'vi';
    this.setLanguage(next);
  }

  translate(key: string, params?: Record<string, any> | any[]): string {
    const lang = this.currentLang();
    const dict = this.dictionaryCache[lang] || {};

    let val = this.resolveNestedKey(dict, key);

    // Fallback to Vietnamese if English key is missing
    if (val === undefined && lang !== 'vi') {
      val = this.resolveNestedKey(this.dictionaryCache['vi'] || {}, key);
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

  private loadDictionaries(): void {
    // Load local JSON from /i18n/
    this.http.get<Record<string, any>>('/i18n/vi.json').subscribe({
      next: (data) => (this.dictionaryCache.vi = data),
      error: () => console.warn('Could not load /i18n/vi.json')
    });

    this.http.get<Record<string, any>>('/i18n/en.json').subscribe({
      next: (data) => (this.dictionaryCache.en = data),
      error: () => console.warn('Could not load /i18n/en.json')
    });
  }
}

