import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { VideoItem, VideoListResponse } from '../../core/services/video.service';
import {
  ModalComponent,
  PaginationComponent,
  PillButtonComponent,
  LmdSelectComponent,
  type LmdSelectOption,
  SearchBarComponent,
  StateViewComponent,
  ToastService,
  ViewState,
} from '../../shared/ui';
import { AdminApiService, AdminVideoListParams } from '../admin-api.service';

const LESSON_KEY_REGEX = /^\d{4}-Q[1-4]-L\d{2}$/;
const PAGE_LIMIT = 24;

interface VideoListExtendedResponse extends VideoListResponse {
  readonly available_quarters?: readonly string[];
}

type VideoTypeFilter = 'all' | 'aulas' | 'shorts';

@Component({
  selector: 'lmd-admin-videos',
  standalone: true,
  imports: [
    LmdSelectComponent,
    PillButtonComponent,
    SearchBarComponent,
    StateViewComponent,
    PaginationComponent,
    ModalComponent,
  ],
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
    <section aria-labelledby="admin-videos-heading" class="space-y-6">
      <header class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1">
          <h1 id="admin-videos-heading" class="text-2xl font-extrabold text-[var(--text-primary)]">
            Gestão de Vídeos &amp; Shorts
          </h1>
          <p class="text-sm text-[var(--text-muted)]">
            Sincronize o canal &#64;Lamed148, vincule lições via
            <code class="font-mono text-xs">lesson_key</code> (YYYY-Q#-L##) e controle a visibilidade.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <lmd-pill-button
            data-testid="sync-youtube-btn"
            variant="amber"
            size="md"
            [loading]="syncing()"
            (clicked)="onSyncIncremental()"
          >
            Sincronizar YouTube
          </lmd-pill-button>

          @if (isAdmin()) {
            <lmd-pill-button
              data-testid="import-history-btn"
              variant="ghost"
              size="md"
              [loading]="importingHistory()"
              (clicked)="historyModalOpen.set(true)"
            >
              Importar Histórico (27 Playlists)
            </lmd-pill-button>
          }
        </div>
      </header>

      <div
        class="grid gap-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 md:grid-cols-[1fr_auto_auto]"
      >
        <lmd-search-bar
          label="Buscar vídeos por título ou lição"
          placeholder="Buscar por título, playlist ou lesson_key..."
          [value]="searchQuery()"
          (searchChange)="onSearchChange($event)"
          (submitted)="onSearchChange($event)"
        />

        <div class="flex flex-col gap-1">
          <label for="quarter-filter" class="text-xs font-bold text-[var(--text-muted)]">
            Trimestre (<code class="font-mono">quarter_key</code>)
          </label>
          <lmd-select
            controlId="quarter-filter"
            data-testid="quarter-filter"
            label="Trimestre (quarter_key)"
            placeholder="Todos os trimestres"
            [options]="quarterSelectOptions()"
            [value]="selectedQuarter()"
            (valueChange)="onQuarterChange($event)"
          />
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-xs font-bold text-[var(--text-muted)]">Tipo (<code class="font-mono">is_short</code>)</span>
          <div role="group" aria-label="Filtrar por formato de vídeo" class="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="type-filter-all"
              [attr.aria-pressed]="typeFilter() === 'all'"
              (click)="onTypeFilterChange('all')"
              class="min-h-[44px] rounded-[var(--pill-radius)] border px-3.5 text-sm font-bold transition-colors"
              [class.bg-[var(--brand-action)]]="typeFilter() === 'all'"
              [class.text-[var(--text-on-action)]]="typeFilter() === 'all'"
              [class.border-[var(--brand-action)]]="typeFilter() === 'all'"
              [class.border-[var(--border-strong)]]="typeFilter() !== 'all'"
              [class.text-[var(--text-primary)]]="typeFilter() !== 'all'"
            >
              Todos
            </button>
            <button
              type="button"
              data-testid="type-filter-aulas"
              [attr.aria-pressed]="typeFilter() === 'aulas'"
              (click)="onTypeFilterChange('aulas')"
              class="min-h-[44px] rounded-[var(--pill-radius)] border px-3.5 text-sm font-bold transition-colors"
              [class.bg-[var(--brand-action)]]="typeFilter() === 'aulas'"
              [class.text-[var(--text-on-action)]]="typeFilter() === 'aulas'"
              [class.border-[var(--brand-action)]]="typeFilter() === 'aulas'"
              [class.border-[var(--border-strong)]]="typeFilter() !== 'aulas'"
              [class.text-[var(--text-primary)]]="typeFilter() !== 'aulas'"
            >
              Aulas
            </button>
            <button
              type="button"
              data-testid="type-filter-shorts"
              [attr.aria-pressed]="typeFilter() === 'shorts'"
              (click)="onTypeFilterChange('shorts')"
              class="min-h-[44px] rounded-[var(--pill-radius)] border px-3.5 text-sm font-bold transition-colors"
              [class.bg-[var(--brand-action)]]="typeFilter() === 'shorts'"
              [class.text-[var(--text-on-action)]]="typeFilter() === 'shorts'"
              [class.border-[var(--brand-action)]]="typeFilter() === 'shorts'"
              [class.border-[var(--border-strong)]]="typeFilter() !== 'shorts'"
              [class.text-[var(--text-primary)]]="typeFilter() !== 'shorts'"
            >
              Shorts
            </button>
          </div>
        </div>
      </div>

      <lmd-state-view
        [state]="viewState()"
        skeletonVariant="line"
        [skeletonCount]="4"
        emptyTitle="Nenhum vídeo encontrado"
        emptyDescription="Tente ajustar o trimestre, formato ou sincronize o canal do YouTube."
        [errorCode]="errorCode()"
        [errorDetail]="errorDetail()"
        (retry)="loadVideos()"
      >
        <div
          class="admin-table-wrap overflow-x-auto rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        >
          <table class="w-full border-collapse text-left text-sm">
            <thead class="sticky top-0 z-[1] bg-[var(--bg-surface-warm)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
              <tr class="border-b border-[var(--border-subtle)]">
                <th scope="col" class="px-4 py-3 text-left font-bold">Vídeo</th>
                <th scope="col" class="px-4 py-3 text-left font-bold">Formato</th>
                <th scope="col" class="px-4 py-3 text-left font-bold">Trimestre</th>
                <th scope="col" class="px-4 py-3 text-left font-bold">Vínculo <code class="font-mono">lesson_key</code></th>
                <th scope="col" class="px-4 py-3 text-right font-bold">Publicado</th>
                <th scope="col" class="px-4 py-3 text-right font-bold">Ativo</th>
              </tr>
            </thead>
            <tbody>
              @for (video of videos(); track video.id) {
                <tr class="border-b border-[var(--border-subtle)] transition-colors hover:bg-[var(--bg-surface-warm)]/60">
                  <td class="px-4 py-3 text-left">
                    <div class="font-bold text-[var(--text-primary)]">{{ video.title }}</div>
                    <div class="tabular-nums text-xs text-[var(--text-muted)]">{{ video.id }}</div>
                  </td>
                  <td class="px-4 py-3 text-left">
                    <span class="inline-flex rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-primary)]">
                      {{ video.is_short ? 'Short' : 'Aula' }}
                    </span>
                  </td>
                  <td class="tabular-nums px-4 py-3 text-left text-[var(--text-body)]">
                    @if (video.quarter_key) {
                      {{ video.quarter_key }}
                    } @else {
                      <span aria-hidden="true">—</span>
                      <span class="sr-only">Sem trimestre</span>
                    }
                  </td>
                  <td class="px-4 py-3 text-left">
                    @if (editingVideoId() === video.id) {
                      <div class="space-y-1.5">
                        <div class="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            [attr.data-testid]="'lesson-input-' + video.id"
                            [attr.aria-label]="'Editar lesson_key de ' + video.title"
                            [attr.aria-invalid]="lessonValidationError() ? 'true' : null"
                            [value]="lessonKeyDraft()"
                            (input)="onLessonDraftInput($event)"
                            placeholder="YYYY-Q#-L##"
                            class="tabular-nums min-h-[44px] w-36 rounded-lg border bg-[var(--bg-surface)] px-3 text-xs font-mono text-[var(--text-primary)]"
                            [class.border-[var(--status-danger)]]="!!lessonValidationError()"
                            [class.border-[var(--border-strong)]]="!lessonValidationError()"
                          />
                          <button
                            type="button"
                            [attr.data-testid]="'save-lesson-' + video.id"
                            [disabled]="savingId() === video.id"
                            (click)="saveLessonKey(video)"
                            class="min-h-[44px] rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-3 text-xs font-bold text-[var(--text-on-action)]"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            (click)="cancelEditLesson()"
                            class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-3 text-xs font-bold text-[var(--text-primary)]"
                          >
                            Cancelar
                          </button>
                        </div>
                        @if (lessonValidationError()) {
                          <p role="alert" class="text-xs font-semibold text-[var(--status-danger)]">
                            {{ lessonValidationError() }}
                          </p>
                        }
                      </div>
                    } @else {
                      <div class="flex items-center gap-2">
                        <span class="tabular-nums font-mono text-xs text-[var(--text-primary)]">
                          @if (video.lesson_key) {
                            {{ video.lesson_key }}
                          } @else {
                            <span aria-hidden="true">—</span>
                            <span class="sr-only">Sem vínculo</span>
                          }
                        </span>
                        <button
                          type="button"
                          [attr.data-testid]="'edit-lesson-' + video.id"
                          [attr.aria-label]="'Editar vínculo lesson_key de ' + video.title"
                          (click)="startEditLesson(video)"
                          class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                        >
                          Editar
                        </button>
                      </div>
                    }
                  </td>
                  <td class="tabular-nums px-4 py-3 text-right text-xs text-[var(--text-muted)]">
                    {{ formatDate(video.published_at) }}
                  </td>
                  <td class="px-4 py-3 text-right">
                    <button
                      type="button"
                      role="switch"
                      [attr.data-testid]="'toggle-active-' + video.id"
                      [attr.aria-checked]="video.is_active"
                      [attr.aria-label]="'Alternar status ativo de ' + video.title"
                      [disabled]="savingId() === video.id"
                      (click)="toggleActive(video)"
                      class="inline-flex min-h-[44px] min-w-[76px] items-center justify-center rounded-[var(--pill-radius)] border px-3 text-xs font-bold transition-colors"
                      [class.bg-[var(--status-success)]]="video.is_active"
                      [class.text-[var(--lamed-white)]]="video.is_active"
                      [class.border-transparent]="video.is_active"
                      [class.border-[var(--border-strong)]]="!video.is_active"
                      [class.text-[var(--text-muted)]]="!video.is_active"
                    >
                      {{ video.is_active ? 'Ativo' : 'Oculto' }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <div class="admin-cards-wrap">
          @for (video of videos(); track video.id) {
            <article
              data-testid="video-mobile-card"
              class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <h2 class="text-base font-extrabold text-[var(--text-primary)]">{{ video.title }}</h2>
                  <p class="tabular-nums text-xs text-[var(--text-muted)]">
                    {{ video.is_short ? 'Short' : 'Aula' }} · {{ video.quarter_key || '—' }} ·
                    {{ formatDate(video.published_at) }}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="video.is_active"
                  [attr.aria-label]="'Alternar ativo para ' + video.title"
                  [disabled]="savingId() === video.id"
                  (click)="toggleActive(video)"
                  class="min-h-[44px] shrink-0 rounded-[var(--pill-radius)] border px-3 text-xs font-bold"
                  [class.bg-[var(--status-success)]]="video.is_active"
                  [class.text-[var(--lamed-white)]]="video.is_active"
                  [class.border-[var(--border-strong)]]="!video.is_active"
                >
                  {{ video.is_active ? 'Ativo' : 'Oculto' }}
                </button>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                <span class="tabular-nums font-mono text-xs text-[var(--text-body)]">
                  Vínculo: {{ video.lesson_key || '—' }}
                </span>
                <button
                  type="button"
                  (click)="startEditLesson(video)"
                  class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-3 text-xs font-bold text-[var(--text-primary)]"
                >
                  Editar lesson_key
                </button>
              </div>
            </article>
          }
        </div>

        <lmd-pagination
          label="Paginação de vídeos"
          [hasPrevious]="cursorStack().length > 0"
          [hasNext]="!!nextCursor()"
          [loading]="loading()"
          [pageInfo]="'Página ' + (cursorStack().length + 1)"
          (previous)="onPreviousPage()"
          (next)="onNextPage()"
        />
      </lmd-state-view>

      <lmd-modal
        [open]="historyModalOpen()"
        (openChange)="historyModalOpen.set($event)"
        title="Importar Histórico das 27 Playlists"
        description="Esta operação administrativa executa lotes idempotentes (<= 400 ops/batch) via YouTube Data API v3."
        size="md"
      >
        <div class="space-y-4">
          <p class="text-sm text-[var(--text-body)]">
            Deseja sincronizar todo o acervo histórico de aulas e shorts das 27 playlists trimestrais?
          </p>
          <div class="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              (click)="historyModalOpen.set(false)"
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-5 text-sm font-bold text-[var(--text-primary)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="confirm-import-history-btn"
              [disabled]="importingHistory()"
              (click)="confirmImportHistory()"
              class="min-h-[44px] rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-5 text-sm font-bold text-[var(--text-on-action)]"
            >
              Confirmar Importação
            </button>
          </div>
        </div>
      </lmd-modal>
    </section>
  `,
})
export class AdminVideosComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly isAdmin = this.adminApi.isAdmin;

  readonly videos = signal<readonly VideoItem[]>([]);
  readonly availableQuarters = signal<readonly string[]>([]);
  readonly loading = signal<boolean>(true);
  readonly errorCode = signal<number | string | null>(null);
  readonly errorDetail = signal<string>('');
  readonly syncing = signal<boolean>(false);
  readonly importingHistory = signal<boolean>(false);
  readonly savingId = signal<string | null>(null);
  readonly historyModalOpen = signal<boolean>(false);

  readonly searchQuery = signal<string>('');
  readonly selectedQuarter = signal<string>('');
  readonly typeFilter = signal<VideoTypeFilter>('all');
  readonly cursorStack = signal<readonly string[]>([]);
  readonly currentCursor = signal<string | undefined>(undefined);
  readonly nextCursor = signal<string | null>(null);

  readonly editingVideoId = signal<string | null>(null);
  readonly lessonKeyDraft = signal<string>('');
  readonly lessonValidationError = signal<string>('');

  readonly viewState = computed<ViewState>(() => {
    if (this.loading()) return 'loading';
    if (this.errorCode() !== null) return 'error';
    if (this.videos().length === 0) return 'empty';
    return 'success';
  });

  ngOnInit(): void {
    this.loadVideos();
  }

  loadVideos(): void {
    this.loading.set(true);
    this.errorCode.set(null);
    this.errorDetail.set('');

    const type = this.typeFilter();
    const params: AdminVideoListParams = {
      limit: PAGE_LIMIT,
      start_after_id: this.currentCursor(),
      quarter_key: this.selectedQuarter() || undefined,
      is_short: type === 'all' ? undefined : type === 'shorts',
      q: this.searchQuery().trim() || undefined,
    };

    this.adminApi.listVideos(params).subscribe({
      next: (res) => {
        const ext = res as VideoListExtendedResponse;
        this.videos.set(ext.items ?? []);
        this.nextCursor.set(ext.next_cursor ?? null);
        if (ext.available_quarters && ext.available_quarters.length > 0) {
          this.availableQuarters.set(ext.available_quarters);
        } else if (this.availableQuarters().length === 0) {
          const derived = Array.from(
            new Set(
              (ext.items ?? [])
                .map((v) => v.quarter_key)
                .filter((q): q is string => Boolean(q)),
            ),
          );
          this.availableQuarters.set(derived);
        }
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const httpErr = err instanceof HttpErrorResponse ? err : null;
        this.errorCode.set(httpErr?.status || 500);
        this.errorDetail.set(
          (httpErr?.error as { detail?: string } | undefined)?.detail ??
            'Não foi possível carregar os vídeos.',
        );
      },
    });
  }

  onSearchChange(query: string): void {
    this.searchQuery.set(query);
    this.resetPaginationAndLoad();
  }

  readonly quarterSelectOptions = computed<readonly LmdSelectOption[]>(() => [
    { value: '', label: 'Todos os trimestres' },
    ...this.availableQuarters().map((q) => ({ value: q, label: q })),
  ]);

  onQuarterChange(input: string | Event): void {
    const value = typeof input === 'string' ? input : (input.target as HTMLSelectElement).value;
    this.selectedQuarter.set(value);
    this.resetPaginationAndLoad();
  }

  onTypeFilterChange(filter: VideoTypeFilter): void {
    this.typeFilter.set(filter);
    this.resetPaginationAndLoad();
  }

  onNextPage(): void {
    const next = this.nextCursor();
    if (!next) return;
    this.cursorStack.update((stack) => [...stack, this.currentCursor() ?? '']);
    this.currentCursor.set(next);
    this.loadVideos();
  }

  onPreviousPage(): void {
    const stack = this.cursorStack();
    if (stack.length === 0) return;
    const prev = stack[stack.length - 1];
    this.cursorStack.set(stack.slice(0, -1));
    this.currentCursor.set(prev || undefined);
    this.loadVideos();
  }

  onSyncIncremental(): void {
    this.syncing.set(true);
    this.adminApi.syncYoutubeIncremental().subscribe({
      next: (res) => {
        this.syncing.set(false);
        this.toast.success(`Sincronização YouTube concluída (${res.synced} vídeo(s)).`);
        this.loadVideos();
      },
      error: () => {
        this.syncing.set(false);
        this.toast.danger('Falha ao sincronizar vídeos com o YouTube.');
      },
    });
  }

  confirmImportHistory(): void {
    this.importingHistory.set(true);
    this.adminApi.importYoutubeHistory().subscribe({
      next: (res) => {
        this.importingHistory.set(false);
        this.historyModalOpen.set(false);
        this.toast.success(`Importação histórica concluída (${res.synced} vídeo(s)).`);
        this.loadVideos();
      },
      error: () => {
        this.importingHistory.set(false);
        this.toast.danger('Erro ao importar o histórico das 27 playlists.');
      },
    });
  }

  startEditLesson(video: VideoItem): void {
    this.editingVideoId.set(video.id);
    this.lessonKeyDraft.set(video.lesson_key ?? '');
    this.lessonValidationError.set('');
  }

  cancelEditLesson(): void {
    this.editingVideoId.set(null);
    this.lessonKeyDraft.set('');
    this.lessonValidationError.set('');
  }

  onLessonDraftInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value.toUpperCase();
    this.lessonKeyDraft.set(val);
    this.lessonValidationError.set('');
  }

  saveLessonKey(video: VideoItem): void {
    const trimmed = this.lessonKeyDraft().trim();
    if (trimmed !== '' && !LESSON_KEY_REGEX.test(trimmed)) {
      this.lessonValidationError.set('Formato inválido. Use YYYY-Q#-L## (ex.: 2026-Q4-L10).');
      return;
    }

    const nextLessonKey = trimmed === '' ? null : trimmed;
    this.savingId.set(video.id);
    this.adminApi.updateVideo(video.id, { lesson_key: nextLessonKey }).subscribe({
      next: (updated) => {
        this.savingId.set(null);
        this.editingVideoId.set(null);
        this.videos.update((list) =>
          list.map((item) => (item.id === video.id ? { ...item, ...updated } : item)),
        );
        this.toast.success('Vínculo lesson_key atualizado.');
      },
      error: () => {
        this.savingId.set(null);
        this.toast.danger('Não foi possível salvar o vínculo lesson_key.');
      },
    });
  }

  toggleActive(video: VideoItem): void {
    const nextState = !video.is_active;
    this.savingId.set(video.id);
    this.adminApi.updateVideo(video.id, { is_active: nextState }).subscribe({
      next: (updated) => {
        this.savingId.set(null);
        this.videos.update((list) =>
          list.map((item) => (item.id === video.id ? { ...item, ...updated } : item)),
        );
        this.toast.success(nextState ? 'Vídeo ativado no catálogo.' : 'Vídeo ocultado do catálogo.');
      },
      error: () => {
        this.savingId.set(null);
        this.toast.danger('Erro ao alterar status do vídeo.');
      },
    });
  }

  formatDate(iso: string): string {
    if (!iso) return '—';
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleDateString('pt-BR');
  }

  private resetPaginationAndLoad(): void {
    this.cursorStack.set([]);
    this.currentCursor.set(undefined);
    this.loadVideos();
  }
}
