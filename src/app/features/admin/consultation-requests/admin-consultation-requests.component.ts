import {ChangeDetectionStrategy, Component, computed, inject, OnInit, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ConsultationRequest, ConsultationStatus} from '../../../core/models/consultation-request.model';
import {ConsultationRequestService} from '../../../core/services/consultation-request.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';

import { AdminPageHeaderComponent } from '../../../shared/components/admin-page-header/admin-page-header.component';
import { AdminPageTemplateComponent } from '../../../shared/components/admin-page-template/admin-page-template.component';

@Component({
  selector: 'app-admin-consultation-requests',
  standalone: true,
  imports: [AdminPageHeaderComponent, AdminPageTemplateComponent, CommonModule, FormsModule, TranslatePipe],
  templateUrl: './admin-consultation-requests.component.html',
  styleUrl: './admin-consultation-requests.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminConsultationRequestsComponent implements OnInit {
  private readonly service = inject(ConsultationRequestService);

  readonly requests = signal<ConsultationRequest[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly search = signal('');
  readonly statusFilter = signal<ConsultationStatus | 'ALL'>('ALL');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly page = signal(1);
  readonly pageSize = signal(6);
  readonly selectedId = signal<number | null>(null);
  readonly noteDraft = signal('');
  readonly savingIds = signal<number[]>([]);
  readonly actionError = signal(false);

  readonly counts = computed(() => {
    const rows = this.requests();
    return {
      total: rows.length,
      pending: rows.filter(row => row.status === 'PENDING').length,
      contacted: rows.filter(row => row.status === 'CONTACTED').length,
      converted: rows.filter(row => row.status === 'CONVERTED').length,
      closed: rows.filter(row => row.status === 'CLOSED').length
    };
  });

  readonly filtered = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    const status = this.statusFilter();
    const from = this.dateFrom();
    const to = this.dateTo();
    return this.requests().filter(row => {
      const matchesStatus = status === 'ALL' || row.status === status;
      const matchesTerm = !term || [row.fullName, row.phone, row.school ?? '', row.socialLink ?? '']
        .some(value => value.toLocaleLowerCase().includes(term));
      const date = this.localDateKey(row.createdAt);
      const matchesFrom = !from || date >= from;
      const matchesTo = !to || date <= to;
      return matchesStatus && matchesTerm && matchesFrom && matchesTo;
    });
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize())));
  readonly visibleRequests = computed(() => {
    const currentPage = Math.min(this.page(), this.pageCount());
    const start = (currentPage - 1) * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });
  readonly rangeStart = computed(() => this.filtered().length ? (this.page() - 1) * this.pageSize() + 1 : 0);
  readonly rangeEnd = computed(() => Math.min(this.page() * this.pageSize(), this.filtered().length));
  readonly selectedRequest = computed(() =>
    this.filtered().find(row => row.id === this.selectedId()) ?? this.filtered()[0] ?? null
  );

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.service.listAdmin().subscribe({
      next: response => {
        const rows = response.data ?? [];
        this.requests.set(rows);
        const selected = rows.find(row => row.id === this.selectedId()) ?? rows[0] ?? null;
        this.selectedId.set(selected?.id ?? null);
        this.noteDraft.set(selected?.adminNote ?? '');
        this.page.set(1);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      }
    });
  }

  setSearch(value: string): void {
    this.search.set(value);
    this.page.set(1);
    this.syncSelectedRequest();
  }

  setStatusFilter(value: ConsultationStatus | 'ALL'): void {
    this.statusFilter.set(value);
    this.page.set(1);
    this.syncSelectedRequest();
  }

  setDateFrom(value: string): void {
    this.dateFrom.set(value);
    this.page.set(1);
    this.syncSelectedRequest();
  }

  setDateTo(value: string): void {
    this.dateTo.set(value);
    this.page.set(1);
    this.syncSelectedRequest();
  }

  clearFilters(): void {
    this.search.set('');
    this.statusFilter.set('ALL');
    this.dateFrom.set('');
    this.dateTo.set('');
    this.page.set(1);
    this.syncSelectedRequest();
  }

  setPageSize(value: number): void {
    this.pageSize.set(value);
    this.page.set(1);
  }

  goToPage(value: number): void {
    this.page.set(Math.max(1, Math.min(value, this.pageCount())));
  }

  selectRequest(row: ConsultationRequest): void {
    this.selectedId.set(row.id);
    this.noteDraft.set(row.adminNote ?? '');
  }

  isSelected(row: ConsultationRequest): boolean {
    return this.selectedRequest()?.id === row.id;
  }

  setStatus(row: ConsultationRequest, status: ConsultationStatus): void {
    this.save(row, {status});
  }

  saveSelectedNote(): void {
    const row = this.selectedRequest();
    if (row) this.save(row, {adminNote: this.noteDraft()});
  }

  private save(row: ConsultationRequest, update: { status?: ConsultationStatus; adminNote?: string }): void {
    if (this.savingIds().includes(row.id)) return;
    this.actionError.set(false);
    this.savingIds.update(ids => [...ids, row.id]);
    this.service.updateAdmin(row.id, update).subscribe({
      next: response => {
        this.requests.update(rows => rows.map(item => item.id === row.id ? response.data : item));
        if (update.adminNote !== undefined) this.noteDraft.set(response.data.adminNote ?? '');
        this.syncSelectedRequest();
        this.savingIds.update(ids => ids.filter(id => id !== row.id));
      },
      error: () => {
        this.savingIds.update(ids => ids.filter(id => id !== row.id));
        this.actionError.set(true);
      }
    });
  }

  statusKey(status: ConsultationStatus): string {
    return `admin.consultationRequests.status.${status.toLowerCase()}`;
  }

  purposeKey(value: string): string {
    return `home.consultSection.purpose${this.capitalize(value)}`;
  }

  levelKey(value: string): string {
    return `home.consultSection.level${this.capitalize(value)}`;
  }

  targetKey(value: string): string {
    const suffix = value.replace('aim_', '');
    return `home.consultSection.target${suffix === '4skills' ? '4Skills' : this.capitalize(suffix)}`;
  }

  trackKey(value: string): string {
    return `home.consultSection.track${this.capitalize(value)}`;
  }

  timeKey(value: string): string {
    return `home.consultSection.time${this.capitalize(value)}`;
  }

  formatDate(value: string): string {
    return new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeStyle: 'short'}).format(new Date(value));
  }

  initials(value: string): string {
    return value.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toLocaleUpperCase() || '?';
  }

  private localDateKey(value: string): string {
    const date = new Date(value);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private syncSelectedRequest(): void {
    const rows = this.filtered();
    const selected = rows.find(row => row.id === this.selectedId()) ?? rows[0] ?? null;
    this.selectedId.set(selected?.id ?? null);
    this.noteDraft.set(selected?.adminNote ?? '');
  }

  private capitalize(value: string): string {
    return value.split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('');
  }
}
