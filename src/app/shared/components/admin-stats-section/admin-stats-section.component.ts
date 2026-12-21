import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

export type AdminStatIcon = 'classes' | 'check' | 'clock' | 'learners' | 'campus' | 'room' | 'calendar' | 'utilization' | 'warning' | 'shield' | 'bell' | 'book' | 'test';
export type AdminStatTone = 'primary' | 'success' | 'info' | 'warning';

export interface AdminStatItem {
  labelKey: string;
  value: number | string;
  icon: AdminStatIcon;
  tone: AdminStatTone;
  unitKey?: string;
  suffix?: string;
  compact?: boolean;
  hintKey?: string;
  hintParams?: Record<string, string | number>;
}

@Component({
  selector: 'app-admin-stats-section',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './admin-stats-section.component.html',
  styleUrl: './admin-stats-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminStatsSectionComponent {
  @Input({ required: true }) items: AdminStatItem[] = [];
  @Input() ariaLabel = '';
  @Input() columns = 4;
}
