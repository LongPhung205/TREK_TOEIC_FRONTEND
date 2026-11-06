import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { LanguageCode, TranslationService } from '../../../core/services/translation.service';

@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="lang-switcher">
      <button
        type="button"
        class="lang-btn"
        [class.active]="translationService.currentLang() === 'vi'"
        (click)="setLang('vi')"
        title="Tiếng Việt"
      >
        <span class="flag">🇻🇳</span>
        <span class="code">VI</span>
      </button>

      <span class="divider">/</span>

      <button
        type="button"
        class="lang-btn"
        [class.active]="translationService.currentLang() === 'en'"
        (click)="setLang('en')"
        title="English"
      >
        <span class="flag">🇺🇸</span>
        <span class="code">EN</span>
      </button>
    </div>
  `,
  styles: [`
    .lang-switcher {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 3px 5px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 20px;
      font-size: 13px;
      user-select: none;
    }

    .lang-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: transparent;
      border: none;
      padding: 3px 8px;
      border-radius: 14px;
      cursor: pointer;
      color: #64748b;
      font-weight: 500;
      transition: all 0.2s ease;

      &:hover {
        color: #0f172a;
        background: #e2e8f0;
      }

      &.active {
        color: #ffffff;
        background: #2563eb;
        font-weight: 700;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.35);
      }

      .flag {
        font-size: 14px;
        line-height: 1;
      }

      .code {
        font-size: 12px;
        letter-spacing: 0.5px;
      }
    }

    .divider {
      color: #cbd5e1;
      font-size: 12px;
    }
  `]
})
export class LanguageSwitcherComponent {
  readonly translationService = inject(TranslationService);

  setLang(lang: LanguageCode): void {
    this.translationService.setLanguage(lang);
  }
}

