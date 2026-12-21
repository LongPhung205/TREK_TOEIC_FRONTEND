import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-admin-page-header',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './admin-page-header.component.html',
  styleUrl: './admin-page-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminPageHeaderComponent {
  @Input() headerTitle = '';
  @Input() headerSubtitle = '';
  @Input() headerIcon = 'dashboard';
  @Input() showIcon = true;
  @Input() breadcrumbLabel = '';
  @Input() breadcrumbLink = '';
  @Input() breadcrumbLinkLabel = '';

}
