import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  DataColumn,
  KpiCardComponent,
  LmdBulkDirective,
  LmdCellDirective,
  LmdDataTableComponent,
  LmdIconComponent,
  LmdPageHeaderComponent,
  LmdStatusPillComponent,
  ModalComponent,
  PillButtonComponent,
  SearchBarComponent,
  SortState,
  StateViewComponent,
  ToastService,
  ViewState,
} from '../../shared/ui';
import { AdminApiService, AdminStorageFileItem } from '../admin-api.service';

type StorageFilter = 'all' | 'covers' | 'bundles-zips' | 'about' | 'orphans';

@Component({
  selector: 'lmd-admin-storage',
  standalone: true,
  imports: [
    KpiCardComponent,
    PillButtonComponent,
    SearchBarComponent,
    StateViewComponent,
    ModalComponent,
    LmdIconComponent,
    LmdPageHeaderComponent,
    LmdStatusPillComponent,
    LmdDataTableComponent,
    LmdCellDirective,
    LmdBulkDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-label="Armazenamento, órfãos e cache" class="space-y-6">
      <lmd-page-header
        title="Arquivos & Cache"
        subtitle="Inventário de arquivos enviados, limpeza segura de órfãos e atualização do cache do site."
      >
        <lmd-pill-button
          actions
          data-testid="invalidate-cache-btn"
          variant="ghost"
          size="md"
          [loading]="invalidating()"
          (clicked)="onInvalidateCache()"
        >
          <lmd-icon name="refresh" [size]="16" />
          Limpar Cache
        </lmd-pill-button>

        <lmd-pill-button
          actions
          data-testid="rebuild-summaries-btn"
          variant="amber"
          size="md"
          [loading]="rebuilding()"
          (clicked)="onRebuildSummaries()"
        >
          <lmd-icon name="database" [size]="16" />
          Recalcular Resumos
        </lmd-pill-button>
      </lmd-page-header>

      @if (rebuiltSummaries().length > 0) {
        <div
          role="status"
          class="flex flex-wrap items-center gap-2 rounded-[var(--card-radius)] border border-[var(--status-success)] bg-[var(--bg-surface)] px-4 py-3 text-xs font-bold text-[var(--text-primary)]"
        >
          <span>Resumos atualizados:</span>
          @for (summary of rebuiltSummaries(); track summary) {
            <span class="rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-0.5 font-mono">
              {{ summary }}
            </span>
          }
          @if (lastRebuiltAt()) {
            <span class="tabular-nums text-[var(--text-muted)]">({{ formatDateTime(lastRebuiltAt()) }})</span>
          }
        </div>
      }

      <div class="grid gap-4 sm:grid-cols-3">
        <lmd-kpi-card
          label="Espaço Total Ocupado"
          [value]="formatBytes(totalBytes())"
          hint="Monitor de armazenamento"
        />
        <lmd-kpi-card
          label="Arquivos Inventariados"
          [value]="files().length"
          hint="Capas, pacotes .ZIP e institucional"
        />
        <lmd-kpi-card
          label="Órfãos Detectados"
          [value]="orphans().length"
          [hint]="formatBytes(orphanBytes()) + ' recuperáveis'"
        />
      </div>

      <!-- Filtros e seleção rápida de órfãos -->
      <div
        class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="w-full max-w-sm">
            <lmd-search-bar
              label="Buscar arquivos pelo caminho"
              placeholder="Buscar por nome ou caminho do arquivo..."
              [(value)]="searchQuery"
              (searchChange)="searchQuery.set($event)"
            />
          </div>

          @if (orphans().length > 0) {
            <label class="flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <input
                type="checkbox"
                data-testid="select-all-orphans"
                [checked]="allOrphansSelected()"
                [indeterminate]="someOrphansSelected()"
                (change)="toggleSelectAllOrphans($event)"
                class="h-4 w-4 accent-[var(--brand-action)]"
              />
              <span>Selecionar todos os órfãos ({{ orphans().length }})</span>
            </label>
          }
        </div>

        <div role="group" aria-label="Filtrar inventário por pasta" class="flex flex-wrap gap-2">
          @for (filter of folderFilters(); track filter.id) {
            <button
              type="button"
              [attr.data-testid]="'folder-filter-' + filter.id"
              [attr.aria-pressed]="activeFilter() === filter.id"
              (click)="activeFilter.set(filter.id)"
              class="min-h-[44px] rounded-[var(--pill-radius)] border px-3.5 text-xs font-bold tabular-nums"
              [class.bg-[var(--brand-action)]]="activeFilter() === filter.id"
              [class.text-[var(--text-on-action)]]="activeFilter() === filter.id"
              [class.border-[var(--brand-action)]]="activeFilter() === filter.id"
              [class.border-[var(--border-control)]]="activeFilter() !== filter.id"
              [class.text-[var(--text-primary)]]="activeFilter() !== filter.id"
            >
              {{ filter.label }} ({{ filter.count }})
            </button>
          }
        </div>
      </div>

      <lmd-state-view
        [state]="viewState()"
        skeletonVariant="line"
        [skeletonCount]="4"
        emptyTitle="Nenhum arquivo encontrado"
        emptyDescription="Não há arquivos nesta categoria ou filtro de busca."
        [errorCode]="errorCode()"
        (retry)="loadInventory()"
      >
        <lmd-data-table
          [rows]="filteredFiles()"
          [columns]="columns"
          [rowId]="fileRowId"
          [selectable]="true"
          [selectableRow]="isOrphanFn"
          [selectedIds]="selectedPaths()"
          (selectedIdsChange)="onSelectedIdsChange($event)"
          [(sort)]="sort"
          [paginate]="true"
          [pageSize]="25"
          [resetKey]="resetKey()"
          state="success"
          emptyTitle="Nenhum arquivo encontrado"
          emptyDescription="Não há arquivos nesta categoria ou filtro de busca."
        >
          <ng-template lmdCell="path" let-file>
            <span class="break-all font-mono text-xs text-[var(--text-primary)]">{{ file.path }}</span>
          </ng-template>

          <ng-template lmdCell="folder" let-file>
            <span class="text-xs text-[var(--text-body)]">{{ file.folder }}</span>
          </ng-template>

          <ng-template lmdCell="status" let-file>
            <lmd-status-pill [tone]="isOrphan(file) ? 'warning' : 'success'">
              {{ isOrphan(file) ? 'Órfão' : 'Referenciado' }}
            </lmd-status-pill>
          </ng-template>

          <ng-template lmdCell="size" let-file>
            <span class="tabular-nums text-xs font-bold text-[var(--text-primary)]">
              {{ formatBytes(file.size_bytes) }}
            </span>
          </ng-template>

          <ng-template lmdBulk>
            <span class="tabular-nums text-xs font-bold text-[var(--text-on-sculpt)]">
              {{ formatBytes(selectedBytes()) }} recuperáveis
            </span>
            <lmd-pill-button
              data-testid="open-delete-orphans-btn"
              variant="amber"
              size="sm"
              (clicked)="openDeleteModal()"
            >
              Excluir Órfãos Selecionados
            </lmd-pill-button>
          </ng-template>
        </lmd-data-table>
      </lmd-state-view>

      <!-- Modal com declaração explícita de impacto -->
      <lmd-modal
        [open]="deleteModalOpen()"
        (openChange)="deleteModalOpen.set($event)"
        title="Confirmar Exclusão Permanente de Órfãos"
        description="Esta ação remove os arquivos selecionados diretamente do armazenamento."
        size="md"
      >
        <div class="space-y-4">
          <div class="rounded-xl border border-[var(--status-danger)] bg-[var(--bg-surface-warm)] p-3 text-sm">
            <p class="tabular-nums font-bold text-[var(--text-primary)]">
              Impacto declarado: {{ selectedPaths().length }} arquivo(s) órfão(s) ·
              {{ formatBytes(selectedBytes()) }} serão liberados permanentemente.
            </p>
            <ul class="mt-2 max-h-36 list-disc space-y-1 overflow-y-auto pl-4 font-mono text-xs text-[var(--text-body)]">
              @for (path of selectedPaths(); track path) {
                <li>{{ path }}</li>
              }
            </ul>
          </div>

          <label class="flex items-start gap-2.5 text-sm text-[var(--text-primary)]">
            <input
              type="checkbox"
              data-testid="delete-orphans-ack"
              [checked]="deleteImpactAck()"
              (change)="deleteImpactAck.set($any($event.target).checked)"
              class="mt-1 h-4 w-4"
            />
            <span>Confirmo que estes arquivos não estão referenciados por nenhum artigo ou material ativo.</span>
          </label>

          <div class="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              (click)="deleteModalOpen.set(false)"
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-control)] px-5 text-sm font-bold text-[var(--text-primary)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="confirm-delete-orphans-btn"
              [disabled]="!deleteImpactAck() || deleting()"
              (click)="confirmDeleteOrphans()"
              class="min-h-[44px] rounded-[var(--pill-radius)] bg-[var(--brand-accent)] px-5 text-sm font-bold text-[var(--text-on-wine)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Excluir Permanentemente
            </button>
          </div>
        </div>
      </lmd-modal>
    </section>
  `,
})
export class AdminStorageComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly totalBytes = signal<number>(0);
  readonly files = signal<readonly AdminStorageFileItem[]>([]);
  readonly orphans = signal<readonly AdminStorageFileItem[]>([]);
  readonly loading = signal<boolean>(true);
  readonly errorCode = signal<number | string | null>(null);
  readonly activeFilter = signal<StorageFilter>('all');
  readonly searchQuery = signal<string>('');
  readonly sort = signal<SortState | null>(null);

  readonly selectedPathSet = signal<ReadonlySet<string>>(new Set());
  readonly deleteModalOpen = signal<boolean>(false);
  readonly deleteImpactAck = signal<boolean>(false);
  readonly deleting = signal<boolean>(false);

  readonly rebuilding = signal<boolean>(false);
  readonly invalidating = signal<boolean>(false);
  readonly rebuiltSummaries = signal<readonly string[]>([]);
  readonly lastRebuiltAt = signal<string>('');

  private readonly orphanPathSet = computed(
    () => new Set(this.orphans().map((o) => o.path)),
  );

  readonly columns: readonly DataColumn<AdminStorageFileItem>[] = [
    { id: 'path', header: 'Caminho', sortable: true, value: (f) => f.path },
    { id: 'folder', header: 'Pasta', sortable: true, value: (f) => f.folder },
    { id: 'status', header: 'Vínculo', sortable: true, value: (f) => (this.isOrphan(f) ? 'Órfão' : 'Referenciado') },
    { id: 'size', header: 'Tamanho', sortable: true, align: 'end', value: (f) => f.size_bytes },
  ];
  readonly fileRowId = (file: AdminStorageFileItem): string => file.path;
  readonly isOrphanFn = (file: AdminStorageFileItem): boolean => this.isOrphan(file);
  readonly resetKey = computed(() => `${this.activeFilter()}|${this.searchQuery()}`);

  readonly folderFilters = computed<readonly { id: StorageFilter; label: string; count: number }[]>(() => {
    const all = this.files();
    return [
      { id: 'all', label: 'Todos', count: all.length },
      { id: 'covers', label: 'covers/', count: all.filter((f) => f.folder === 'covers').length },
      { id: 'bundles-zips', label: 'bundles-zips/', count: all.filter((f) => f.folder === 'bundles-zips').length },
      { id: 'about', label: 'about/', count: all.filter((f) => f.folder === 'about').length },
      { id: 'orphans', label: 'Somente Órfãos', count: all.filter((f) => this.isOrphan(f)).length },
    ];
  });

  readonly orphanBytes = computed(() =>
    this.orphans().reduce((acc, item) => acc + item.size_bytes, 0),
  );

  readonly filteredFiles = computed<readonly AdminStorageFileItem[]>(() => {
    const filter = this.activeFilter();
    const query = this.searchQuery().trim().toLowerCase();
    let list = this.files();
    if (filter === 'orphans') {
      list = list.filter((f) => this.isOrphan(f));
    } else if (filter !== 'all') {
      list = list.filter((f) => f.folder === filter);
    }
    if (query) {
      list = list.filter(
        (f) => f.path.toLowerCase().includes(query) || f.folder.toLowerCase().includes(query),
      );
    }
    return list;
  });

  readonly selectedPaths = computed<readonly string[]>(() => Array.from(this.selectedPathSet()));

  readonly selectedBytes = computed<number>(() => {
    const selected = this.selectedPathSet();
    return this.files()
      .filter((f) => selected.has(f.path))
      .reduce((acc, item) => acc + item.size_bytes, 0);
  });

  readonly allOrphansSelected = computed<boolean>(() => {
    const orphans = this.orphans();
    const selected = this.selectedPathSet();
    return orphans.length > 0 && orphans.every((o) => selected.has(o.path));
  });

  readonly someOrphansSelected = computed<boolean>(() => {
    const selectedCount = this.selectedPathSet().size;
    return selectedCount > 0 && !this.allOrphansSelected();
  });

  readonly viewState = computed<ViewState>(() => {
    if (this.loading()) return 'loading';
    if (this.errorCode() !== null) return 'error';
    if (this.filteredFiles().length === 0) return 'empty';
    return 'success';
  });

  ngOnInit(): void {
    this.loadInventory();
  }

  loadInventory(): void {
    this.loading.set(true);
    this.errorCode.set(null);
    this.adminApi.getStorageInventory().subscribe({
      next: (inv) => {
        this.totalBytes.set(inv.total_bytes ?? 0);
        this.files.set(inv.files ?? []);
        this.orphans.set(inv.orphans ?? []);
        this.selectedPathSet.set(new Set());
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const httpErr = err instanceof HttpErrorResponse ? err : null;
        this.errorCode.set(httpErr?.status || 500);
      },
    });
  }

  isOrphan(file: AdminStorageFileItem): boolean {
    return Boolean(file.is_orphan || this.orphanPathSet().has(file.path));
  }

  isSelected(path: string): boolean {
    return this.selectedPathSet().has(path);
  }

  onSelectedIdsChange(ids: readonly string[]): void {
    const allowed = this.orphanPathSet();
    const onlyOrphans = ids.filter((id) => {
      const file = this.files().find((f) => f.path === id);
      return allowed.has(id) || Boolean(file?.is_orphan);
    });
    this.selectedPathSet.set(new Set(onlyOrphans));
  }

  toggleFileSelection(path: string): void {
    this.selectedPathSet.update((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }

  toggleSelectAllOrphans(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked) {
      this.selectedPathSet.set(new Set(this.orphans().map((o) => o.path)));
    } else {
      this.selectedPathSet.set(new Set());
    }
  }

  clearSelection(): void {
    this.selectedPathSet.set(new Set());
  }

  openDeleteModal(): void {
    this.deleteImpactAck.set(false);
    this.deleteModalOpen.set(true);
  }

  confirmDeleteOrphans(): void {
    if (!this.deleteImpactAck() || this.selectedPaths().length === 0) return;
    this.deleting.set(true);
    this.adminApi.deleteOrphanFiles(this.selectedPaths()).subscribe({
      next: (res) => {
        this.deleting.set(false);
        this.deleteModalOpen.set(false);
        this.toast.success(
          `${res.deleted_count} arquivo(s) órfão(s) excluído(s) (${this.formatBytes(res.freed_bytes)}).`,
        );
        this.loadInventory();
      },
      error: () => {
        this.deleting.set(false);
        this.toast.danger('Não foi possível excluir os arquivos órfãos.', { durationMs: 0 });
      },
    });
  }

  onInvalidateCache(): void {
    this.invalidating.set(true);
    this.adminApi.invalidateCache().subscribe({
      next: () => {
        this.invalidating.set(false);
        this.toast.success('Cache do servidor limpo com sucesso.');
      },
      error: () => {
        this.invalidating.set(false);
        this.toast.danger('Erro ao limpar cache.', { durationMs: 0 });
      },
    });
  }

  onRebuildSummaries(): void {
    this.rebuilding.set(true);
    this.adminApi.rebuildSummaries().subscribe({
      next: (res) => {
        this.rebuilding.set(false);
        this.rebuiltSummaries.set(res.summaries ?? []);
        this.lastRebuiltAt.set(res.updated_at ?? '');
        this.toast.success('Cache e resumos recalculados com sucesso.');
      },
      error: () => {
        this.rebuilding.set(false);
        this.toast.danger('Falha ao recalcular resumos.', { durationMs: 0 });
      },
    });
  }

  formatBytes(bytes: number): string {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let idx = 0;
    let value = bytes;
    while (value >= 1024 && idx < units.length - 1) {
      value /= 1024;
      idx++;
    }
    return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
  }

  formatDateTime(iso: string): string {
    if (!iso) return '—';
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }
}
