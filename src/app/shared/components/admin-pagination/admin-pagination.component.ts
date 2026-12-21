import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-admin-pagination',
  standalone: true,
  templateUrl: './admin-pagination.component.html',
  styleUrl: './admin-pagination.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminPaginationComponent {
  @Input() currentPage = 0;
  @Input() totalPages = 1;
  @Input() previousLabel = 'Previous page';
  @Input() nextLabel = 'Next page';
  @Input() disabled = false;

  @Output() pageChange = new EventEmitter<number>();

  get safeTotalPages(): number {
    return Math.max(1, this.totalPages);
  }

  goToPage(page: number): void {
    if (this.disabled) return;
    this.pageChange.emit(Math.max(0, Math.min(page, this.safeTotalPages - 1)));
  }
}
