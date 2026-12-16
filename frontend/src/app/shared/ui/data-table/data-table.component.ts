import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  contentChildren,
  effect,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { LmdIconComponent, LmdIconName } from '../icon/icon.component';
import { StateViewComponent, ViewState } from '../state-view/state-view.component';
import {
  LmdBulkDirective,
  LmdCardTitleDirective,
  LmdCellDirective,
  LmdGroupHeaderDirective,
  LmdRowActionsDirective,
} from './data-table.directives';

export interface DataColumn<T> {
  readonly id: string;
  readonly header: string;
  readonly sortable?: boolean;
  readonly align?: 'start' | 'end';
  readonly value: (row: T) => string | number | null;
  /** Oculta a coluna na lista de cards abaixo de `md`. */
  readonly hideInCards?: boolean;
}

export interface SortState {
  readonly id: string;
  readonly dir: 'asc' | 'desc';
}

type ViewItem<T> =
  | { readonly kind: 'group'; readonly key: string; readonly label: string }
  | { readonly kind: 'row'; readonly key: string; readonly id: string; readonly row: T };

@Component({
  selector: 'lmd-data-table',
  standalone: true,
  imports: [NgTemplateOutlet, LmdIconComponent, StateViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    thead th {
      position: sticky;
      top: 0;
      z-index: 2;
      scroll-margin-top: 4rem;
      background-color: var(--bg-surface-warm);
      backdrop-filter: var(--glass-blur);
      box-shadow: inset 0 -1px 0 var(--border-strong);
    }

    @media (prefers-reduced-motion: no-preference) {
      tbody tr {
        transition: background-color 120ms ease-out;
      }
    }
  `,
  template: `
    <lmd-state-view
      [state]="effectiveState()"
      [emptyTitle]="emptyTitle()"
      [emptyDescription]="emptyDescription()"
      [emptyActionLabel]="emptyActionLabel()"
      (retry)="retry.emit()"
      (emptyAction)="emptyAction.emit()"
    >
      @if (selectable() && selectedIds().length > 0) {
        <div
          data-part="bulk"
          role="region"
          aria-label="Ações em lote"
          class="mb-3 flex flex-wrap items-center gap-3 rounded-[var(--card-radius)] bg-[var(--bg-sculpt)] px-4 py-3 text-sm font-bold text-[var(--text-on-sculpt)]"
        >
          <span>{{ selectedIds().length }} selecionados</span>
          @if (bulkTemplate(); as bulk) {
            <ng-container
              [ngTemplateOutlet]="bulk.template"
              [ngTemplateOutletContext]="{ $implicit: selectedIds(), rows: selectedRows() }"
            />
          }
          <button
            type="button"
            class="ml-auto min-h-[44px] rounded-xl px-3 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
            (click)="clearSelection()"
          >
            Limpar seleção
          </button>
        </div>
      }

      <div
        data-part="table-scroll"
        class="hidden rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] md:block"
        [class.max-h-[70vh]]="scrollable()"
        [class.overflow-auto]="scrollable()"
      >
        <table class="w-full border-collapse text-left text-sm">
          <thead>
            <tr class="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              @if (selectable()) {
                <th scope="col" class="w-11 px-3 py-3">
                  <input
                    type="checkbox"
                    class="h-[18px] w-[18px] accent-[var(--brand-accent)]"
                    aria-label="Selecionar todos desta página"
                    [disabled]="visibleSelectableIds().length === 0"
                    [checked]="allVisibleSelected()"
                    [indeterminate]="someVisibleSelected() && !allVisibleSelected()"
                    (change)="toggleVisible($any($event.target).checked)"
                  />
                </th>
              }
              @for (col of columns(); track col.id) {
                <th
                  scope="col"
                  [attr.data-col]="col.id"
                  [attr.aria-sort]="col.sortable ? ariaSort(col.id) : null"
                  class="px-4 py-3"
                  [class.text-right]="col.align === 'end'"
                >
                  @if (col.sortable) {
                    <button
                      type="button"
                      class="inline-flex min-h-[44px] items-center gap-1.5 font-extrabold uppercase tracking-wider"
                      [class.text-[var(--text-primary)]]="sort()?.id === col.id"
                      (click)="toggleSort(col.id)"
                    >
                      {{ col.header }}
                      <lmd-icon [name]="sortIcon(col.id)" [size]="14" />
                    </button>
                  } @else {
                    {{ col.header }}
                  }
                </th>
              }
              @if (rowActionsTemplate()) {
                <th scope="col" class="px-4 py-3 text-right">Ações</th>
              }
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border-subtle)]">
            @for (item of pageItems(); track item.key) {
              @if (item.kind === 'group') {
                <tr data-row-kind="group" class="bg-[var(--bg-canvas)]">
                  <th [attr.colspan]="colCount()" scope="colgroup" class="px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                    @if (groupHeaderTemplate(); as gh) {
                      <ng-container [ngTemplateOutlet]="gh.template" [ngTemplateOutletContext]="{ $implicit: item.label }" />
                    } @else {
                      {{ item.label }}
                    }
                  </th>
                </tr>
              } @else {
                <tr data-row-kind="row" class="hover:bg-[var(--bg-canvas)]" [class.bg-[var(--bg-surface-warm)]]="isSelected(item.id)">
                  @if (selectable()) {
                    <td class="px-3 py-3.5">
                      @if (isRowSelectable(item.row)) {
                        <input
                          type="checkbox"
                          class="h-[18px] w-[18px] accent-[var(--brand-accent)]"
                          [attr.aria-label]="'Selecionar ' + primaryLabel(item.row)"
                          [checked]="isSelected(item.id)"
                          (change)="toggleRow(item.id, $any($event.target).checked)"
                        />
                      } @else {
                        <span aria-hidden="true" class="text-[var(--text-muted)]">—</span>
                        <span class="sr-only">Não selecionável</span>
                      }
                    </td>
                  }
                  @for (col of columns(); track col.id) {
                    <td
                      class="min-w-0 break-words px-4 py-3.5 text-[var(--text-primary)]"
                      [class.text-right]="col.align === 'end'"
                      [class.tabular-nums]="col.align === 'end'"
                    >
                      @if (cellTemplateFor(col.id); as cell) {
                        <ng-container [ngTemplateOutlet]="cell.template" [ngTemplateOutletContext]="{ $implicit: item.row }" />
                      } @else {
                        {{ displayValue(col, item.row) }}
                      }
                    </td>
                  }
                  @if (rowActionsTemplate(); as actions) {
                    <td class="px-4 py-3.5">
                      <div class="flex justify-end gap-1">
                        <ng-container [ngTemplateOutlet]="actions.template" [ngTemplateOutletContext]="{ $implicit: item.row }" />
                      </div>
                    </td>
                  }
                </tr>
              }
            }
          </tbody>
        </table>
      </div>

      <ul data-part="cards" class="space-y-3 md:hidden">
        @for (item of pageItems(); track item.key) {
          @if (item.kind === 'group') {
            <li data-row-kind="group" class="px-1 pt-2 text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              @if (groupHeaderTemplate(); as gh) {
                <ng-container [ngTemplateOutlet]="gh.template" [ngTemplateOutletContext]="{ $implicit: item.label }" />
              } @else {
                {{ item.label }}
              }
            </li>
          } @else {
            <li
              data-row-kind="row"
              class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]"
              [class.bg-[var(--bg-surface-warm)]]="isSelected(item.id)"
            >
              <div class="flex items-start gap-3">
                @if (selectable() && isRowSelectable(item.row)) {
                  <input
                    type="checkbox"
                    class="mt-1 h-[18px] w-[18px] shrink-0 accent-[var(--brand-accent)]"
                    [attr.aria-label]="'Selecionar ' + primaryLabel(item.row)"
                    [checked]="isSelected(item.id)"
                    (change)="toggleRow(item.id, $any($event.target).checked)"
                  />
                }
                <div class="min-w-0 flex-1 break-words font-extrabold text-[var(--text-primary)]">
                  @if (cardTitleTemplate(); as title) {
                    <ng-container [ngTemplateOutlet]="title.template" [ngTemplateOutletContext]="{ $implicit: item.row }" />
                  } @else {
                    @if (primaryColumn(); as firstCol) {
                      @if (cellTemplateFor(firstCol.id); as cell) {
                        <ng-container [ngTemplateOutlet]="cell.template" [ngTemplateOutletContext]="{ $implicit: item.row }" />
                      } @else {
                        {{ displayValue(firstCol, item.row) }}
                      }
                    }
                  }
                </div>
              </div>
              @if (cardColumns().length > 0) {
                <dl class="mt-3 grid grid-cols-2 gap-2 text-sm">
                  @for (col of cardColumns(); track col.id) {
                    <div class="min-w-0">
                      <dt class="text-xs font-bold text-[var(--text-muted)]">{{ col.header }}</dt>
                      <dd class="break-words text-[var(--text-primary)]">
                        @if (cellTemplateFor(col.id); as cell) {
                          <ng-container [ngTemplateOutlet]="cell.template" [ngTemplateOutletContext]="{ $implicit: item.row }" />
                        } @else {
                          {{ displayValue(col, item.row) }}
                        }
                      </dd>
                    </div>
                  }
                </dl>
              }
              @if (rowActionsTemplate(); as actions) {
                <div class="mt-3 flex justify-end gap-1">
                  <ng-container [ngTemplateOutlet]="actions.template" [ngTemplateOutletContext]="{ $implicit: item.row }" />
                </div>
              }
            </li>
          }
        }
      </ul>

      @if (paginate() && total() > 0) {
        <div class="mt-3 flex flex-wrap items-center gap-4 px-1 text-sm text-[var(--text-muted)]" data-part="footer">
          <span>{{ rangeLabel() }}</span>

          <label class="flex items-center gap-2">
            Por página
            <select
              class="min-h-[44px] rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 font-bold text-[var(--text-primary)]"
              [value]="pageSize()"
              (change)="setPageSize(+$any($event.target).value)"
            >
              @for (size of pageSizeOptions(); track size) {
                <option [value]="size">{{ size }}</option>
              }
            </select>
          </label>

          <nav aria-label="Paginação" class="ml-auto flex items-center gap-1">
            <button
              type="button"
              aria-label="Página anterior"
              class="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:opacity-40"
              [disabled]="currentPage() <= 1"
              (click)="goToPage(currentPage() - 1)"
            >
              <lmd-icon name="chevron-left" />
            </button>
            @for (n of pageNumbers(); track $index) {
              @if (n === '…') {
                <span class="px-2" aria-hidden="true">…</span>
              } @else {
                <button
                  type="button"
                  class="h-11 min-w-11 rounded-xl border px-3 font-extrabold"
                  [class.border-[var(--border-control)]]="n !== currentPage()"
                  [class.bg-[var(--text-primary)]]="n === currentPage()"
                  [class.text-[var(--bg-surface)]]="n === currentPage()"
                  [attr.aria-current]="n === currentPage() ? 'page' : null"
                  [attr.aria-label]="'Página ' + n"
                  (click)="goToPage(+n)"
                >
                  {{ n }}
                </button>
              }
            }
            <button
              type="button"
              aria-label="Próxima página"
              class="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:opacity-40"
              [disabled]="currentPage() >= pageCount()"
              (click)="goToPage(currentPage() + 1)"
            >
              <lmd-icon name="chevron-right" />
            </button>
          </nav>
        </div>
      }
    </lmd-state-view>
  `,
})
export class LmdDataTableComponent<T> {
  // Entradas
  readonly rows = input.required<readonly T[]>();
  readonly columns = input.required<readonly DataColumn<T>[]>();
  /** Referência estável (método ou constante), nunca arrow inline. */
  readonly rowId = input.required<(row: T) => string>();
  readonly state = input<ViewState>('success');
  readonly selectable = input<boolean>(false);
  /** Predicado opcional para restringir quais linhas podem ser selecionadas em lote. */
  readonly selectableRow = input<((row: T) => boolean) | null>(null);
  /** Mantém a tabela em caixa rolável com cabeçalho sticky; desative se células tiverem dropdowns flutuantes. */
  readonly scrollable = input<boolean>(true);
  readonly paginate = input<boolean>(true);
  readonly pageSizeOptions = input<readonly number[]>([20, 50, 100]);
  /** Quando muda (filtro ou busca), a página volta a 1. Refresh de `rows` não mexe na página. */
  readonly resetKey = input<unknown>(null);
  readonly groupBy = input<((row: T) => string | null) | null>(null);
  readonly emptyTitle = input<string>('Nenhum resultado encontrado');
  readonly emptyDescription = input<string>('');
  readonly emptyActionLabel = input<string | null>(null);

  // Estado controlado pelo componente
  readonly pageSize = model<number>(20);
  readonly sort = model<SortState | null>(null);
  readonly selectedIds = model<readonly string[]>([]);

  // Saídas
  readonly retry = output<void>();
  readonly emptyAction = output<void>();

  // Conteúdo projetado
  private readonly cells = contentChildren(LmdCellDirective);
  readonly rowActionsTemplate = contentChild(LmdRowActionsDirective);
  readonly bulkTemplate = contentChild(LmdBulkDirective);
  readonly cardTitleTemplate = contentChild(LmdCardTitleDirective);
  readonly groupHeaderTemplate = contentChild(LmdGroupHeaderDirective);

  private readonly page = signal(1);

  readonly effectiveState = computed<ViewState>(() => {
    const state = this.state();
    return state === 'success' && this.rows().length === 0 ? 'empty' : state;
  });

  private readonly sortedRows = computed<readonly T[]>(() => {
    const rows = this.rows();
    const sort = this.sort();
    const column = sort ? this.columns().find((c) => c.id === sort.id) : undefined;
    if (!sort || !column) return rows;

    const factor = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = column.value(a);
      const vb = column.value(b);
      // Nulos sempre no fim, independente da direção.
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor;
      return String(va).localeCompare(String(vb), 'pt-BR', { numeric: true, sensitivity: 'base' }) * factor;
    });
  });

  /** Com `groupBy`, linhas de um mesmo grupo ficam contíguas, na ordem de primeira aparição. */
  private readonly orderedRows = computed<readonly T[]>(() => {
    const sorted = this.sortedRows();
    const groupBy = this.groupBy();
    if (!groupBy) return sorted;

    const order: string[] = [];
    const buckets = new Map<string, T[]>();
    for (const row of sorted) {
      const label = groupBy(row) ?? '';
      if (!buckets.has(label)) {
        buckets.set(label, []);
        order.push(label);
      }
      buckets.get(label)!.push(row);
    }
    return order.flatMap((label) => buckets.get(label)!);
  });

  readonly total = computed(() => this.orderedRows().length);
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  readonly currentPage = computed(() => Math.min(this.page(), this.pageCount()));

  readonly pageRows = computed<readonly T[]>(() => {
    const rows = this.orderedRows();
    if (!this.paginate()) return rows;
    const start = (this.currentPage() - 1) * this.pageSize();
    return rows.slice(start, start + this.pageSize());
  });

  /** Itens da página: linhas e, quando há `groupBy`, cabeçalhos (repetidos no topo de cada página). */
  readonly pageItems = computed<readonly ViewItem<T>[]>(() => {
    const groupBy = this.groupBy();
    const items: ViewItem<T>[] = [];
    let lastLabel: string | null = null;

    for (const row of this.pageRows()) {
      const id = this.rowId()(row);
      if (groupBy) {
        const label = groupBy(row) ?? '';
        if (label && label !== lastLabel) {
          items.push({ kind: 'group', key: `group:${label}:${id}`, label });
        }
        lastLabel = label;
      }
      items.push({ kind: 'row', key: `row:${id}`, id, row });
    }
    return items;
  });

  readonly primaryColumn = computed(() => this.columns()[0] ?? null);
  readonly cardColumns = computed(() => this.columns().slice(1).filter((c) => !c.hideInCards));
  readonly colCount = computed(
    () => this.columns().length + (this.selectable() ? 1 : 0) + (this.rowActionsTemplate() ? 1 : 0),
  );

  readonly rangeLabel = computed(() => {
    const size = this.pageSize();
    const start = (this.currentPage() - 1) * size + 1;
    const end = Math.min(this.currentPage() * size, this.total());
    return `${start}–${end} de ${this.total()}`;
  });

  readonly pageNumbers = computed<readonly (number | '…')[]>(() => {
    const count = this.pageCount();
    const current = this.currentPage();
    if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);

    const keep = [...new Set([1, count, current - 1, current, current + 1])]
      .filter((n) => n >= 1 && n <= count)
      .sort((a, b) => a - b);
    const out: (number | '…')[] = [];
    keep.forEach((n, i) => {
      if (i > 0 && n - keep[i - 1] > 1) out.push('…');
      out.push(n);
    });
    return out;
  });

  private readonly selectedSet = computed(() => new Set(this.selectedIds()));
  readonly selectedRows = computed<readonly T[]>(() => {
    const selected = this.selectedSet();
    return this.rows().filter((row) => selected.has(this.rowId()(row)));
  });

  readonly visibleSelectableIds = computed(() => {
    const predicate = this.selectableRow();
    return this.pageRows()
      .filter((row) => !predicate || predicate(row))
      .map((row) => this.rowId()(row));
  });
  readonly allVisibleSelected = computed(() => {
    const selected = this.selectedSet();
    const ids = this.visibleSelectableIds();
    return ids.length > 0 && ids.every((id) => selected.has(id));
  });
  readonly someVisibleSelected = computed(() => {
    const selected = this.selectedSet();
    return this.visibleSelectableIds().some((id) => selected.has(id));
  });

  constructor() {
    // Volta à página 1 só quando o contexto de filtro/busca muda.
    effect(() => {
      this.resetKey();
      untracked(() => this.page.set(1));
    });

    // Remove da seleção os ids que sumiram de `rows` (ex.: excluídos).
    effect(() => {
      const existing = new Set(this.rows().map((row) => this.rowId()(row)));
      const current = this.selectedIds();
      const kept = current.filter((id) => existing.has(id));
      if (kept.length !== current.length) {
        untracked(() => this.selectedIds.set(kept));
      }
    });
  }

  isRowSelectable(row: T): boolean {
    const predicate = this.selectableRow();
    return !predicate || predicate(row);
  }

  cellTemplateFor(columnId: string) {
    return this.cells().find((cell) => cell.columnId() === columnId) ?? null;
  }

  displayValue(col: DataColumn<T>, row: T): string {
    const value = col.value(row);
    return value === null || value === '' ? '—' : String(value);
  }

  primaryLabel(row: T): string {
    const first = this.columns()[0];
    return first ? this.displayValue(first, row) : '';
  }

  isSelected(id: string): boolean {
    return this.selectedSet().has(id);
  }

  ariaSort(columnId: string): 'ascending' | 'descending' | 'none' {
    const sort = this.sort();
    if (!sort || sort.id !== columnId) return 'none';
    return sort.dir === 'asc' ? 'ascending' : 'descending';
  }

  sortIcon(columnId: string): LmdIconName {
    const sort = this.sort();
    if (!sort || sort.id !== columnId) return 'sort';
    return sort.dir === 'asc' ? 'sort-asc' : 'sort-desc';
  }

  toggleSort(columnId: string): void {
    const sort = this.sort();
    if (!sort || sort.id !== columnId) {
      this.sort.set({ id: columnId, dir: 'asc' });
    } else {
      this.sort.set({ id: columnId, dir: sort.dir === 'asc' ? 'desc' : 'asc' });
    }
  }

  goToPage(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.pageCount()));
  }

  setPageSize(size: number): void {
    this.pageSize.set(size);
    this.page.set(1);
  }

  toggleRow(id: string, checked: boolean): void {
    const current = this.selectedIds().filter((x) => x !== id);
    this.selectedIds.set(checked ? [...current, id] : current);
  }

  toggleVisible(checked: boolean): void {
    const visible = new Set(this.visibleSelectableIds());
    const current = this.selectedIds().filter((id) => !visible.has(id));
    this.selectedIds.set(checked ? [...current, ...visible] : current);
  }

  clearSelection(): void {
    this.selectedIds.set([]);
  }
}
