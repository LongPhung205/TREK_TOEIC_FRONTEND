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
      gap: 4px;
      padding: 3px 8px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 20px;
      font-size: 13px;
      user-select: none;
    }

    .lang-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: none;
      border: none;
      padding: 2px 6px;
      border-radius: 12px;
      cursor: pointer;
      color: rgba(255, 255, 255, 0.65);
      font-weight: 500;
      transition: all 0.2s ease;

      &:hover {
        color: #fff;
        background: rgba(255, 255, 255, 0.12);
      }

      &.active {
        color: #fff;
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
      color: rgba(255, 255, 255, 0.25);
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

