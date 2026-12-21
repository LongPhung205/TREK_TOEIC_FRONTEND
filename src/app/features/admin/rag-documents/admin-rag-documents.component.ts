import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TuiButton } from '@taiga-ui/core';
import { finalize } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { AdminPageHeaderComponent } from '../../../shared/components/admin-page-header/admin-page-header.component';
import { AdminPageTemplateComponent } from '../../../shared/components/admin-page-template/admin-page-template.component';
import { AdminPaginationComponent } from '../../../shared/components/admin-pagination/admin-pagination.component';

interface RagDocument {
  id: number;
  sourceName: string;
  category: string;
  chunkCount: number;
}

interface DocumentPage {
  items: RagDocument[];
  total: number;
  page: number;
  size: number;
}

@Component({
  selector: 'app-admin-rag-documents',
  standalone: true,
  imports: [AdminPageHeaderComponent, AdminPageTemplateComponent, AdminPaginationComponent, TuiButton, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-rag-documents.component.html',
  styleUrl: './admin-rag-documents.component.scss'
})
export class AdminRagDocumentsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly translations = inject(TranslationService);
  private readonly url = environment.apiUrl + '/admin/rag/documents';
  readonly categories = ['GRAMMAR', 'VOCABULARY', 'LISTENING', 'READING', 'TEST_STRATEGY', 'OTHER'];
  readonly documents = signal<RagDocument[]>([]);
  readonly total = signal(0);
  readonly page = signal(0);
  readonly pageSize = 20;
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  readonly pageChunkCount = computed(() => this.documents().reduce((count, document) => count + document.chunkCount, 0));
  readonly pageCategoryCount = computed(() => new Set(this.documents().map(document => document.category)).size);
  readonly pageIndexedCount = computed(() => this.documents().filter(document => document.chunkCount > 0).length);
  readonly loading = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly editName = signal('');
  readonly editCategory = signal('OTHER');
  readonly actionId = signal<number | null>(null);
  readonly selected = signal<File | null>(null);
  readonly reindex = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly documentId = signal<number | null>(null);

  fileType(sourceName: string): string {
    return sourceName.split('.').pop()?.toUpperCase() || 'FILE';
  }

  ngOnInit(): void { this.load(); }

  load(page = this.page()): void {
    this.loading.set(true);
    this.http.get<DocumentPage>(this.url, { params: { page, size: this.pageSize } })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => {
          this.documents.set(result.items);
          this.total.set(result.total);
          this.page.set(result.page);
          this.error.set(null);
        },
        error: () => this.error.set('ragDocuments.listFailed')
      });
  }

  edit(document: RagDocument): void {
    this.editingId.set(document.id);
    this.editName.set(document.sourceName);
    this.editCategory.set(document.category);
    this.error.set(null);
  }

  save(document: RagDocument): void {
    const sourceName = this.editName().trim();
    const hasControlCharacters = Array.from(sourceName).some(character => {
      const codePoint = character.charCodeAt(0);
      return codePoint <= 0x1f || codePoint === 0x7f;
    });
    if (!sourceName || sourceName.length > 255 || hasControlCharacters || this.actionId() !== null) {
      this.error.set('ragDocuments.invalidName');
      return;
    }
    this.actionId.set(document.id);
    this.http.patch<RagDocument>(`${this.url}/${document.id}`, { sourceName, category: this.editCategory() })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.actionId.set(null)))
      .subscribe({
        next: updated => {
          this.documents.update(items => items.map(item => item.id === updated.id ? updated : item));
          this.editingId.set(null);
          this.error.set(null);
        },
        error: () => this.error.set('ragDocuments.saveFailed')
      });
  }

  remove(document: RagDocument): void {
    if (this.actionId() !== null || !window.confirm(this.translations.translate('ragDocuments.confirmDelete'))) return;
    this.actionId.set(document.id);
    this.http.delete<void>(`${this.url}/${document.id}`)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.actionId.set(null)))
      .subscribe({
        next: () => {
          this.editingId.set(null);
          this.load(this.documents().length === 1 && this.page() > 0 ? this.page() - 1 : this.page());
        },
        error: () => this.error.set('ragDocuments.deleteFailed')
      });
  }

  select(input: HTMLInputElement): void {
    const file = input.files?.item(0) ?? null;
    this.error.set(null);
    this.documentId.set(null);
    if (file && (!/\.(pdf|md|txt|docx)$/i.test(file.name) || file.size === 0 || file.size > 10 * 1024 * 1024)) {
      input.value = '';
      this.selected.set(null);
      this.error.set('ragDocuments.invalid');
      return;
    }
    this.selected.set(file);
  }

  upload(input: HTMLInputElement): void {
    const file = this.selected();
    if (!file || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.documentId.set(null);
    const form = new FormData();
    form.append('file', file);
    form.append('reindex', String(this.reindex()));
    this.http.post<{ documentId: number }>(this.url, form)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)))
      .subscribe({
        next: result => {
          this.documentId.set(result.documentId);
          this.selected.set(null);
          this.reindex.set(false);
          input.value = '';
          this.load(0);
        },
        error: (error: HttpErrorResponse) => {
          if (error.status === 422) this.error.set('ragDocuments.unreadable');
          else if (error.status === 400 || error.status === 413) this.error.set('ragDocuments.invalid');
          else if (error.status === 503 || error.status === 404) this.error.set('ragDocuments.unavailable');
          else this.error.set('ragDocuments.failed');
        }
      });
  }
}
