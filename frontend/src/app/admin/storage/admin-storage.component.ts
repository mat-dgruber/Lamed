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
  KpiCardComponent,
  ModalComponent,
  PillButtonComponent,
  StateViewComponent,
  ToastService,
  ViewState,
} from '../../shared/ui';
import { AdminApiService, AdminStorageFileItem } from '../admin-api.service';

type StorageFilter = 'all' | 'covers' | 'bundles-zips' | 'about' | 'orphans';

@Component({
  selector: 'lmd-admin-storage',
  standalone: true,
  imports: [KpiCardComponent, PillButtonComponent, StateViewComponent, ModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .admin-table-wrap {
      display: none;
    }

    .admin-cards-wrap {
      display: grid;
      gap: 0.875rem;
      grid-template-columns: 1fr;
    }

    @media (min-width: 700px) {
      .admin-table-wrap {
        display: block;
      }

      .admin-cards-wrap {
        display: none;
      }
    }
  `,
  template: `
    <section aria-labelledby="admin-storage-heading" class="space-y-6">
      <header class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1">
          <h1 id="admin-storage-heading" class="text-2xl font-extrabold text-[var(--text-primary)]">
            Armazenamento, Órfãos &amp; Cache
          </h1>
          <p class="text-sm text-[var(--text-muted)]">
            Inventário Firebase Storage (<code class="font-mono text-xs">covers/</code>,
            <code class="font-mono text-xs">bundles-zips/</code>,
            <code class="font-mono text-xs">about/</code>), remoção segura de órfãos e rebuild dos
            summaries <code class="font-mono text-xs">meta/*</code>.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <lmd-pill-button
            data-testid="invalidate-cache-btn"
            variant="ghost"
            size="md"
            [loading]="invalidating()"
            (clicked)="onInvalidateCache()"
          >
            Invalidar Cache In-Memory
          </lmd-pill-button>

          <lmd-pill-button
            data-testid="rebuild-summaries-btn"
            variant="amber"
            size="md"
            [loading]="rebuilding()"
            (clicked)="onRebuildSummaries()"
          >
            Recalcular Cache &amp; Summaries
          </lmd-pill-button>
        </div>
      </header>

      @if (rebuiltSummaries().length > 0) {
        <div
          role="status"
          class="flex flex-wrap items-center gap-2 rounded-[var(--card-radius)] border border-[var(--status-success)] bg-[var(--bg-surface)] px-4 py-3 text-xs font-bold text-[var(--text-primary)]"
        >
          <span>Summaries atualizados:</span>
          @for (summary of rebuiltSummaries(); track summary) {
            <span class="rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-0.5 font-mono">
              {{ summary }}
            </span>
          }
          @if (lastRebuiltAt()) {
            <span class="tabular-nums text-[var(--text-muted)]">({{ lastRebuiltAt() }})</span>
          }
        </div>
      }

      <div class="grid gap-4 sm:grid-cols-3">
        <lmd-kpi-card
          label="Espaço Total Ocupado"
          [value]="formatBytes(totalBytes())"
          hint="Free Tier Storage Monitor"
        />
        <lmd-kpi-card
          label="Arquivos Inventariados"
          [value]="files().length"
          hint="covers/, bundles-zips/ e about/"
        />
        <lmd-kpi-card
          label="Órfãos Detectados"
          [value]="orphans().length"
          [hint]="formatBytes(orphanBytes()) + ' recuperáveis'"
        />
      </div>

      <!-- Toolbar / Bulk Bar -->
      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
      >
        @if (selectedPaths().length > 0) {
          <div class="flex w-full flex-wrap items-center justify-between gap-3">
            <span class="tabular-nums text-sm font-bold text-[var(--text-primary)]">
              {{ selectedPaths().length }} órfão(s) selecionado(s) · {{ formatBytes(selectedBytes()) }}
            </span>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                (click)="clearSelection()"
                class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)]"
              >
                Limpar seleção
              </button>
              <lmd-pill-button
                data-testid="open-delete-orphans-btn"
                variant="wine"
                size="sm"
                (clicked)="openDeleteModal()"
              >
                Excluir Órfãos Selecionados
              </lmd-pill-button>
            </div>
          </div>
        } @else {
          <div role="group" aria-label="Filtrar inventário por pasta" class="flex flex-wrap gap-2">
            @for (filter of folderFilters; track filter.id) {
              <button
                type="button"
                [attr.data-testid]="'folder-filter-' + filter.id"
                [attr.aria-pressed]="activeFilter() === filter.id"
                (click)="activeFilter.set(filter.id)"
                class="min-h-[44px] rounded-[var(--pill-radius)] border px-3.5 text-xs font-bold"
                [class.bg-[var(--brand-action)]]="activeFilter() === filter.id"
                [class.text-[var(--text-on-action)]]="activeFilter() === filter.id"
                [class.border-[var(--brand-action)]]="activeFilter() === filter.id"
                [class.border-[var(--border-strong)]]="activeFilter() !== filter.id"
                [class.text-[var(--text-primary)]]="activeFilter() !== filter.id"
              >
                {{ filter.label }}
              </button>
            }
          </div>

          @if (orphans().length > 0) {
            <label class="flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <input
                type="checkbox"
                data-testid="select-all-orphans"
                [checked]="allOrphansSelected()"
                [indeterminate]="someOrphansSelected()"
                (change)="toggleSelectAllOrphans($event)"
                class="h-4 w-4"
              />
              <span>Selecionar todos os órfãos ({{ orphans().length }})</span>
            </label>
          }
        }
      </div>

      <lmd-state-view
        [state]="viewState()"
        skeletonVariant="line"
        [skeletonCount]="4"
        emptyTitle="Nenhum arquivo encontrado"
        emptyDescription="Não há arquivos nesta categoria do Firebase Storage."
        [errorCode]="errorCode()"
        (retry)="loadInventory()"
      >
        <div
          class="admin-table-wrap overflow-x-auto rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        >
          <table class="w-full border-collapse text-left text-sm">
            <thead class="sticky top-0 z-[1] bg-[var(--bg-surface-warm)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
              <tr class="border-b border-[var(--border-subtle)]">
                <th scope="col" class="px-4 py-3 text-left font-bold">Seleção</th>
                <th scope="col" class="px-4 py-3 text-left font-bold">Caminho</th>
                <th scope="col" class="px-4 py-3 text-left font-bold">Pasta</th>
                <th scope="col" class="px-4 py-3 text-left font-bold">Vínculo</th>
                <th scope="col" class="px-4 py-3 text-right font-bold">Tamanho</th>
              </tr>
            </thead>
            <tbody>
              @for (file of filteredFiles(); track file.path) {
                <tr class="border-b border-[var(--border-subtle)] hover:bg-[var(--bg-surface-warm)]/60">
                  <td class="px-4 py-3">
                    @if (isOrphan(file)) {
                      <input
                        type="checkbox"
                        [attr.aria-label]="'Selecionar órfão ' + file.path"
                        [checked]="isSelected(file.path)"
                        (change)="toggleFileSelection(file.path)"
                        class="h-4 w-4"
                      />
                    } @else {
                      <span aria-hidden="true" class="text-[var(--text-muted)]">—</span>
                      <span class="sr-only">Arquivo referenciado</span>
                    }
                  </td>
                  <td class="px-4 py-3 font-mono text-xs text-[var(--text-primary)]">
                    {{ file.path }}
                  </td>
                  <td class="px-4 py-3 text-xs text-[var(--text-body)]">{{ file.folder }}</td>
                  <td class="px-4 py-3">
                    @if (isOrphan(file)) {
                      <span class="inline-flex rounded-full border border-[var(--status-warning)] px-2.5 py-0.5 text-xs font-bold text-[var(--status-warning)]">
                        Órfão
                      </span>
                    } @else {
                      <span class="inline-flex rounded-full border border-[var(--status-success)] px-2.5 py-0.5 text-xs font-bold text-[var(--status-success)]">
                        Referenciado
                      </span>
                    }
                  </td>
                  <td class="tabular-nums px-4 py-3 text-right text-xs font-bold text-[var(--text-primary)]">
                    {{ formatBytes(file.size_bytes) }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <div class="admin-cards-wrap">
          @for (file of filteredFiles(); track file.path) {
            <article
              data-testid="storage-mobile-card"
              class="space-y-2 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
            >
              <div class="flex items-start justify-between gap-2">
                <span class="break-all font-mono text-xs font-bold text-[var(--text-primary)]">
                  {{ file.path }}
                </span>
                <span class="tabular-nums shrink-0 text-xs font-bold text-[var(--text-muted)]">
                  {{ formatBytes(file.size_bytes) }}
                </span>
              </div>
              <div class="flex items-center justify-between text-xs">
                <span>{{ file.folder }} · {{ isOrphan(file) ? 'Órfão' : 'Referenciado' }}</span>
                @if (isOrphan(file)) {
                  <label class="flex min-h-[44px] items-center gap-2 font-bold">
                    <input
                      type="checkbox"
                      [checked]="isSelected(file.path)"
                      (change)="toggleFileSelection(file.path)"
                      class="h-4 w-4"
                    />
                    Selecionar
                  </label>
                }
              </div>
            </article>
          }
        </div>
      </lmd-state-view>

      <!-- Modal com declaração explícita de impacto -->
      <lmd-modal
        [open]="deleteModalOpen()"
        (openChange)="deleteModalOpen.set($event)"
        title="Confirmar Exclusão Permanente de Órfãos"
        description="Esta ação remove os arquivos selecionados diretamente do Firebase Storage."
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
            <span>Confirmo que estes arquivos não estão referenciados por nenhum artigo ou bundle ativo.</span>
          </label>

          <div class="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              (click)="deleteModalOpen.set(false)"
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-5 text-sm font-bold text-[var(--text-primary)]"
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

  readonly folderFilters: readonly { id: StorageFilter; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'covers', label: 'covers/' },
    { id: 'bundles-zips', label: 'bundles-zips/' },
    { id: 'about', label: 'about/' },
    { id: 'orphans', label: 'Somente Órfãos' },
  ];

  readonly totalBytes = signal<number>(0);
  readonly files = signal<readonly AdminStorageFileItem[]>([]);
  readonly orphans = signal<readonly AdminStorageFileItem[]>([]);
  readonly loading = signal<boolean>(true);
  readonly errorCode = signal<number | string | null>(null);
  readonly activeFilter = signal<StorageFilter>('all');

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

  readonly orphanBytes = computed(() =>
    this.orphans().reduce((acc, item) => acc + item.size_bytes, 0),
  );

  readonly filteredFiles = computed<readonly AdminStorageFileItem[]>(() => {
    const filter = this.activeFilter();
    const list = this.files();
    if (filter === 'all') return list;
    if (filter === 'orphans') return list.filter((f) => this.isOrphan(f));
    return list.filter((f) => f.folder === filter);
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
        this.toast.danger('Não foi possível excluir os arquivos órfãos.');
      },
    });
  }

  onInvalidateCache(): void {
    this.invalidating.set(true);
    this.adminApi.invalidateCache().subscribe({
      next: () => {
        this.invalidating.set(false);
        this.toast.success('Cache in-memory do FastAPI invalidado.');
      },
      error: () => {
        this.invalidating.set(false);
        this.toast.danger('Erro ao invalidar cache.');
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
        this.toast.success('Cache & Summaries (meta/*) recalculados com sucesso.');
      },
      error: () => {
        this.rebuilding.set(false);
        this.toast.danger('Falha ao recalcular summaries.');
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
}
