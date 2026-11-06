import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslationService } from '../services/translation.service';

/**
 * Impure TranslatePipe with O(1) in-memory Signal lookup.
 * pure: false ensures that when currentLang Signal changes, all template labels
 * update instantaneously without requiring page reload.
 */
@Pipe({
  name: 'translate',
  standalone: true,
  pure: false
})
export class TranslatePipe implements PipeTransform {
  private readonly translationService = inject(TranslationService);

  transform(key: string, params?: Record<string, any> | any[]): string {
    if (!key) return '';
    return this.translationService.translate(key, params);
  }
}

