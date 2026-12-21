import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Shared admin page frame with header, alerts, metric cards, content and footer slots. */
@Component({
  selector: 'app-admin-page-template',
  standalone: true,
  templateUrl: './admin-page-template.component.html',
  styleUrl: './admin-page-template.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminPageTemplateComponent {}
