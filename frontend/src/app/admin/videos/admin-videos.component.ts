import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { VideoItem, VideoListResponse } from '../../core/services/video.service';
import {
  DataColumn,
  LmdCellDirective,
  LmdDataTableComponent,
  LmdIconComponent,
  LmdPageHeaderComponent,
  LmdSelectComponent,
  type LmdSelectOption,
  ModalComponent,
  PaginationComponent,
  PillButtonComponent,
  SearchBarComponent,
  SortState,
  StateViewComponent,
  ToastService,
  ViewState,
} from '../../shared/ui';
import { AdminApiService, AdminVideoListParams } from '../admin-api.service';
import {
  AdminVerticalFilter,
  getVerticalLabel,
  resolveVertical,
  VERTICAL_FILTER_OPTIONS,
  VERTICAL_SELECT_OPTIONS,
} from '../admin-vertical.utils';
import { type Vertical } from '../../core/models/vertical.model';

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
    LmdPageHeaderComponent,
    LmdSelectComponent,
    LmdIconComponent,
    PillButtonComponent,
    SearchBarComponent,
    StateViewComponent,
    PaginationComponent,
    ModalComponent,
    LmdDataTableComponent,
    LmdCellDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="admin-videos-heading" class="space-y-6">
      <lmd-page-header
        title="Gestão de Vídeos & Shorts"
        headingId="admin-videos-heading"
        subtitle="Sincronize o canal &#64;Lamed148, vincule lições (YYYY-Q#-L##) e controle a visibilidade."
      >
        <div actions class="flex flex-wrap items-center gap-3">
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
      </lmd-page-header>

      <div
        class="grid gap-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 md:grid-cols-[1fr_auto_auto_auto]"
      >
        <lmd-search-bar
          label="Buscar vídeos por título ou lição"
          placeholder="Buscar por título, playlist ou código da lição..."
          [value]="searchQuery()"
          (searchChange)="onSearchChange($event)"
          (submitted)="onSearchChange($event)"
        />

        <div class="flex flex-col gap-1">
          <label for="quarter-filter" class="text-xs font-bold text-[var(--text-muted)]">
            Trimestre
          </label>
          <lmd-select
            controlId="quarter-filter"
            data-testid="quarter-filter"
            label="Trimestre"
            placeholder="Todos os trimestres"
            [options]="quarterSelectOptions()"
            [value]="selectedQuarter()"
            (valueChange)="onQuarterChange($event)"
          />
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-xs font-bold text-[var(--text-muted)]">Público</span>
          <div role="group" aria-label="Filtrar por vertical" class="flex flex-wrap gap-1">
            @for (vf of verticalFilters; track vf.id) {
              <button
                type="button"
                [attr.data-testid]="'vertical-filter-' + vf.id"
                [attr.aria-pressed]="verticalFilter() === vf.id"
                (click)="onVerticalFilterChange(vf.id)"
                class="min-h-[44px] rounded-[var(--pill-radius)] border px-3 text-xs font-bold transition-colors"
                [class.bg-[var(--brand-action)]]="verticalFilter() === vf.id"
                [class.text-[var(--text-on-action)]]="verticalFilter() === vf.id"
                [class.border-[var(--brand-action)]]="verticalFilter() === vf.id"
                [class.border-[var(--border-control)]]="verticalFilter() !== vf.id"
                [class.text-[var(--text-primary)]]="verticalFilter() !== vf.id"
              >
                {{ vf.label }}
              </button>
            }
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-xs font-bold text-[var(--text-muted)]">Formato</span>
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
              [class.border-[var(--border-control)]]="typeFilter() !== 'all'"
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
              [class.border-[var(--border-control)]]="typeFilter() !== 'aulas'"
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
              [class.border-[var(--border-control)]]="typeFilter() !== 'shorts'"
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
        <lmd-data-table
          [rows]="videos()"
          [columns]="columns"
          [rowId]="rowId"
          [(sort)]="sort"
          state="success"
          [paginate]="false"
          emptyTitle="Nenhum vídeo encontrado"
          emptyDescription="Tente ajustar o trimestre, formato ou sincronize o canal do YouTube."
        >
          <ng-template lmdCell="video" let-video>
            <div class="flex min-w-[260px] items-start gap-3">
              <img
                [src]="video.thumbnail_url || 'https://i.ytimg.com/vi/' + video.id + '/mqdefault.jpg'"
                [alt]="video.title"
                loading="lazy"
                class="mt-0.5 h-10 w-16 shrink-0 rounded-lg border border-[var(--border-subtle)] object-cover"
              />
              <div class="min-w-0">
                <div class="line-clamp-2 font-bold leading-snug text-[var(--text-primary)]">{{ video.title }}</div>
                <a
                  [href]="'https://www.youtube.com/watch?v=' + video.id"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="tabular-nums mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--brand-accent)] hover:underline"
                >
                  {{ video.id }} ↗
                </a>
              </div>
            </div>
          </ng-template>

          <ng-template lmdCell="format" let-video>
            <span class="inline-flex whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]/60 px-2.5 py-0.5 text-xs font-bold text-[var(--text-primary)]">
              {{ video.is_short ? 'Short' : 'Aula' }}
            </span>
          </ng-template>

          <ng-template lmdCell="vertical" let-video>
            @if (editingVerticalId() === video.id) {
              <div class="flex items-center gap-1 whitespace-nowrap">
                <select
                  [attr.data-testid]="'vertical-select-' + video.id"
                  [attr.aria-label]="'Público / Vertical de ' + video.title"
                  [value]="resolveVerticalValue(video.vertical)"
                  [disabled]="savingId() === video.id"
                  (change)="saveVideoVertical(video, $event)"
                  class="h-8 rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2 text-xs font-bold text-[var(--text-primary)]"
                >
                  @for (opt of verticalSelectOptions; track opt.value) {
                    <option [value]="opt.value" [selected]="resolveVerticalValue(video.vertical) === opt.value">
                      {{ opt.label }}
                    </option>
                  }
                </select>
                <button
                  type="button"
                  (click)="editingVerticalId.set(null)"
                  aria-label="Cancelar edição de público"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-surface-warm)]"
                >
                  <lmd-icon name="close" [size]="13" />
                </button>
              </div>
            } @else {
              <div class="flex items-center gap-1.5 whitespace-nowrap">
                <span
                  class="inline-flex rounded-full border bg-[var(--bg-surface-warm)] px-2.5 py-0.5 text-[11px] font-bold"
                  [class.border-[var(--border-strong)]]="video.vertical === 'exploradores'"
                  [class.text-[var(--text-primary)]]="video.vertical === 'exploradores'"
                  [class.border-[var(--border-subtle)]]="video.vertical !== 'exploradores'"
                  [class.text-[var(--text-muted)]]="video.vertical !== 'exploradores'"
                >
                  {{ resolveVerticalLabel(video.vertical) }}
                </span>
                <button
                  type="button"
                  [attr.data-testid]="'edit-vertical-' + video.id"
                  [attr.aria-label]="'Alterar público / vertical de ' + video.title"
                  title="Alterar público / vertical"
                  (click)="editingVerticalId.set(video.id)"
                  class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-transparent text-[var(--text-muted)] transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface-warm)] hover:text-[var(--brand-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]"
                >
                  <lmd-icon name="edit" [size]="14" />
                </button>
              </div>
            }
          </ng-template>

          <ng-template lmdCell="quarter" let-video>
            @if (video.quarter_key) {
              <span class="tabular-nums inline-flex whitespace-nowrap rounded-full bg-[var(--accent-wine-tint)] px-2.5 py-0.5 text-xs font-bold text-[var(--brand-accent)]">
                {{ video.quarter_key }}
              </span>
            } @else {
              <span class="text-xs text-[var(--text-muted)]" aria-hidden="true">—</span>
              <span class="sr-only">Sem trimestre</span>
            }
          </ng-template>

          <ng-template lmdCell="lesson" let-video>
            @if (editingVideoId() === video.id) {
              <div
                class="flex flex-col gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 shadow-[var(--shadow-card)]"
                [attr.data-testid]="'lesson-picker-' + video.id"
              >
                <div class="flex flex-wrap items-center gap-1.5">
                  <select
                    [attr.data-testid]="'lesson-year-' + video.id"
                    aria-label="Ano da lição"
                    [value]="lessonYearDraft()"
                    (change)="onLessonYearChange($event)"
                    class="tabular-nums h-8 rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2 text-xs font-bold text-[var(--text-primary)]"
                  >
                    @for (year of yearOptions; track year) {
                      <option [value]="year" [selected]="lessonYearDraft() === year">{{ year }}</option>
                    }
                  </select>

                  <select
                    [attr.data-testid]="'lesson-quarter-' + video.id"
                    aria-label="Trimestre da lição"
                    [value]="lessonQuarterDraft()"
                    (change)="onLessonQuarterChange($event)"
                    class="tabular-nums h-8 rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2 text-xs font-bold text-[var(--text-primary)]"
                  >
                    @for (q of quarterOptions; track q.value) {
                      <option [value]="q.value" [selected]="lessonQuarterDraft() === q.value">{{ q.label }}</option>
                    }
                  </select>

                  <select
                    [attr.data-testid]="'lesson-week-' + video.id"
                    aria-label="Número da lição"
                    [value]="lessonWeekDraft()"
                    (change)="onLessonWeekChange($event)"
                    class="tabular-nums h-8 rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2 text-xs font-bold text-[var(--text-primary)]"
                  >
                    @for (l of lessonOptions; track l) {
                      <option [value]="l" [selected]="lessonWeekDraft() === l">L{{ l }}</option>
                    }
                  </select>
                </div>

                <div class="flex items-center justify-between gap-2">
                  <span class="tabular-nums rounded-md bg-[var(--accent-amber-tint)] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[var(--brand-action)]">
                    {{ composedLessonKey() }}
                  </span>

                  <div class="flex items-center gap-1">
                    <button
                      type="button"
                      [attr.data-testid]="'save-lesson-' + video.id"
                      [disabled]="savingId() === video.id"
                      (click)="saveLessonKey(video)"
                      title="Salvar vínculo"
                      class="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--brand-action)] px-2.5 text-[11px] font-bold text-[var(--text-on-action)] hover:bg-[var(--brand-action-hover)] disabled:opacity-50"
                    >
                      <lmd-icon name="check" [size]="13" />
                      Salvar
                    </button>
                    @if (video.lesson_key) {
                      <button
                        type="button"
                        [attr.data-testid]="'clear-lesson-' + video.id"
                        [disabled]="savingId() === video.id"
                        (click)="clearLessonKey(video)"
                        title="Remover código da lição"
                        aria-label="Remover vínculo de lição"
                        class="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--status-danger)] hover:bg-[var(--accent-wine-tint)] disabled:opacity-50"
                      >
                        <lmd-icon name="trash" [size]="13" />
                      </button>
                    }
                    <button
                      type="button"
                      (click)="cancelEditLesson()"
                      title="Cancelar"
                      aria-label="Cancelar edição"
                      class="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-surface-warm)] hover:text-[var(--text-primary)]"
                    >
                      <lmd-icon name="close" [size]="13" />
                    </button>
                  </div>
                </div>
              </div>
            } @else {
              <div class="flex items-center gap-1.5 whitespace-nowrap">
                @if (video.lesson_key) {
                  <span class="tabular-nums rounded-md bg-[var(--accent-amber-tint)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">
                    {{ video.lesson_key }}
                  </span>
                } @else {
                  <span class="text-xs text-[var(--text-muted)]" aria-hidden="true">—</span>
                  <span class="sr-only">Sem vínculo</span>
                }
                <button
                  type="button"
                  [attr.data-testid]="'edit-lesson-' + video.id"
                  [attr.aria-label]="'Editar vínculo de lição de ' + video.title"
                  [title]="video.lesson_key ? 'Alterar código da lição' : 'Definir código da lição'"
                  (click)="startEditLesson(video)"
                  class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-transparent text-[var(--text-muted)] transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface-warm)] hover:text-[var(--brand-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]"
                >
                  <lmd-icon name="edit" [size]="14" />
                </button>
              </div>
            }
          </ng-template>

          <ng-template lmdCell="published" let-video>
            <span class="tabular-nums whitespace-nowrap text-xs text-[var(--text-muted)]">{{ formatDate(video.published_at) }}</span>
          </ng-template>

          <ng-template lmdCell="active" let-video>
            <button
              type="button"
              role="switch"
              [attr.data-testid]="'toggle-active-' + video.id"
              [attr.aria-checked]="video.is_active"
              [attr.aria-label]="'Alternar status ativo de ' + video.title"
              [disabled]="savingId() === video.id"
              (click)="toggleActive(video)"
              class="inline-flex min-h-[40px] min-w-[76px] items-center justify-center whitespace-nowrap rounded-[var(--pill-radius)] border px-3 text-xs font-bold transition-colors"
              [class.bg-[var(--bg-surface)]]="video.is_active"
              [class.text-[var(--status-success)]]="video.is_active"
              [class.border-[var(--status-success)]]="video.is_active"
              [class.border-[var(--border-control)]]="!video.is_active"
              [class.text-[var(--text-muted)]]="!video.is_active"
            >
              {{ video.is_active ? 'Ativo' : 'Oculto' }}
            </button>
          </ng-template>
        </lmd-data-table>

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
        description="Sincroniza o acervo histórico das 27 playlists trimestrais do canal no YouTube sem duplicar registros."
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
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-control)] px-5 text-sm font-bold text-[var(--text-primary)]"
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
  private readonly destroyRef = inject(DestroyRef);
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
  private listSubscription?: Subscription;
  readonly selectedQuarter = signal<string>('');
  readonly verticalFilter = signal<AdminVerticalFilter>('all');
  readonly verticalFilters = VERTICAL_FILTER_OPTIONS;
  readonly verticalSelectOptions = VERTICAL_SELECT_OPTIONS;
  readonly editingVerticalId = signal<string | null>(null);
  readonly typeFilter = signal<VideoTypeFilter>('all');
  readonly cursorStack = signal<readonly string[]>([]);
  readonly currentCursor = signal<string | undefined>(undefined);
  readonly nextCursor = signal<string | null>(null);
  readonly sort = signal<SortState | null>(null);

  readonly editingVideoId = signal<string | null>(null);
  readonly lessonYearDraft = signal<number>(new Date().getFullYear());
  readonly lessonQuarterDraft = signal<number>(Math.floor(new Date().getMonth() / 3) + 1);
  readonly lessonWeekDraft = signal<string>('01');

  readonly yearOptions: readonly number[] = (() => {
    const current = new Date().getFullYear();
    const years: number[] = [];
    for (let y = current + 1; y >= 2020; y--) {
      years.push(y);
    }
    return years;
  })();
  readonly quarterOptions: readonly { value: number; label: string }[] = [
    { value: 1, label: '1º Trim (Q1)' },
    { value: 2, label: '2º Trim (Q2)' },
    { value: 3, label: '3º Trim (Q3)' },
    { value: 4, label: '4º Trim (Q4)' },
  ];
  readonly lessonOptions: readonly string[] = Array.from({ length: 14 }, (_, i) =>
    String(i + 1).padStart(2, '0'),
  );
  readonly composedLessonKey = computed(
    () => `${this.lessonYearDraft()}-Q${this.lessonQuarterDraft()}-L${this.lessonWeekDraft()}`,
  );
  readonly composedQuarterKey = computed(
    () => `${this.lessonYearDraft()}-Q${this.lessonQuarterDraft()}`,
  );
  readonly columns: readonly DataColumn<VideoItem>[] = [
    { id: 'video', header: 'Vídeo', sortable: true, value: (v) => v.title },
    { id: 'format', header: 'Formato', sortable: true, value: (v) => (v.is_short ? 'Short' : 'Aula') },
    { id: 'vertical', header: 'Público', sortable: true, value: (v) => getVerticalLabel(v.vertical) },
    { id: 'quarter', header: 'Trimestre', sortable: true, value: (v) => v.quarter_key ?? null },
    { id: 'lesson', header: 'Código da lição', sortable: true, value: (v) => v.lesson_key ?? null },
    { id: 'published', header: 'Publicado', sortable: true, align: 'end', value: (v) => v.published_at },
    { id: 'active', header: 'Status', sortable: true, align: 'end', value: (v) => (v.is_active ? 'Ativo' : 'Oculto') },
  ];
  readonly rowId = (video: VideoItem): string => video.id;

  readonly viewState = computed<ViewState>(() => {
    if (this.loading()) return 'loading';
    if (this.errorCode() !== null) return 'error';
    if (this.videos().length === 0) return 'empty';
    return 'success';
  });

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.listSubscription?.unsubscribe());
    this.loadVideos();
  }

  loadVideos(): void {
    this.loading.set(true);
    this.errorCode.set(null);
    this.errorDetail.set('');

    const type = this.typeFilter();
    const vertical = this.verticalFilter();
    const params: AdminVideoListParams = {
      limit: PAGE_LIMIT,
      start_after_id: this.currentCursor(),
      quarter_key: this.selectedQuarter() || undefined,
      is_short: type === 'all' ? undefined : type === 'shorts',
      vertical: vertical === 'all' ? undefined : vertical,
      q: this.searchQuery().trim() || undefined,
    };

    // Cancela a busca anterior para que uma resposta antiga não sobrescreva a lista atual.
    this.listSubscription?.unsubscribe();
    this.listSubscription = this.adminApi.listVideos(params).subscribe({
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

  onVerticalFilterChange(filter: AdminVerticalFilter): void {
    this.verticalFilter.set(filter);
    this.resetPaginationAndLoad();
  }

  resolveVerticalValue(vertical?: Vertical | null): Vertical {
    return resolveVertical(vertical);
  }

  resolveVerticalLabel(vertical?: Vertical | null): string {
    return getVerticalLabel(vertical);
  }

  saveVideoVertical(video: VideoItem, event: Event): void {
    const vertical = resolveVertical((event.target as HTMLSelectElement).value as Vertical);
    this.savingId.set(video.id);
    this.adminApi.updateVideo(video.id, { vertical }).subscribe({
      next: (updated) => {
        const resolved = resolveVertical(updated.vertical ?? vertical);
        this.savingId.set(null);
        this.editingVerticalId.set(null);
        const activeFilter = this.verticalFilter();
        if (activeFilter !== 'all' && resolved !== activeFilter) {
          this.videos.update((list) => list.filter((item) => item.id !== video.id));
        } else {
          this.videos.update((list) =>
            list.map((item) =>
              item.id === video.id ? { ...item, ...updated, vertical: resolved } : item,
            ),
          );
        }
        this.toast.success(`Público atualizado para ${getVerticalLabel(resolved)}.`);
      },
      error: (err: unknown) => {
        this.savingId.set(null);
        const detail =
          err instanceof HttpErrorResponse
            ? (err.error as { detail?: string } | undefined)?.detail
            : (err as { error?: { detail?: string } } | undefined)?.error?.detail;
        const message =
          typeof detail === 'string' && detail.trim()
            ? detail
            : 'Não foi possível atualizar o público do vídeo.';
        this.toast.danger(message, { durationMs: 0 });
      },
    });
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
        const synced = res.synced_count ?? res.synced ?? 0;
        const drafts = res.created_draft_bundles ?? 0;
        const suffix = drafts > 0 ? ` · ${drafts} rascunho(s) de material criado(s)` : '';
        this.toast.success(`Sincronização YouTube concluída (${synced} vídeo(s)${suffix}).`);
        this.loadVideos();
      },
      error: () => {
        this.syncing.set(false);
        this.toast.danger('Falha ao sincronizar vídeos com o YouTube.', { durationMs: 0 });
      },
    });
  }

  confirmImportHistory(): void {
    this.importingHistory.set(true);
    this.adminApi.importYoutubeHistory().subscribe({
      next: (res) => {
        this.importingHistory.set(false);
        this.historyModalOpen.set(false);
        const synced = res.synced_count ?? res.synced ?? 0;
        this.toast.success(`Importação histórica concluída (${synced} vídeo(s)).`);
        this.loadVideos();
      },
      error: () => {
        this.importingHistory.set(false);
        this.toast.danger('Erro ao importar o histórico das 27 playlists.', { durationMs: 0 });
      },
    });
  }

  startEditLesson(video: VideoItem): void {
    this.editingVideoId.set(video.id);
    if (video.lesson_key && LESSON_KEY_REGEX.test(video.lesson_key)) {
      const [yStr, qStr, lStr] = video.lesson_key.split('-');
      this.lessonYearDraft.set(Number(yStr));
      this.lessonQuarterDraft.set(Number(qStr.slice(1)));
      this.lessonWeekDraft.set(lStr.slice(1));
      return;
    }

    const published = video.published_at ? new Date(video.published_at) : new Date();
    const validDate = Number.isNaN(published.getTime()) ? new Date() : published;
    const defaultYear = validDate.getFullYear();
    const defaultQuarter = Math.floor(validDate.getMonth() / 3) + 1;
    const titleLessonMatch = /li[çc][ãa]o\s*(\d{1,2})/i.exec(video.title); // nosec: RegExp.exec, não é child_process
    const parsedWeek = titleLessonMatch
      ? Math.min(14, Math.max(1, Number(titleLessonMatch[1])))
      : 1;

    this.lessonYearDraft.set(
      this.yearOptions.includes(defaultYear) ? defaultYear : this.yearOptions[0],
    );
    this.lessonQuarterDraft.set(defaultQuarter);
    this.lessonWeekDraft.set(String(parsedWeek).padStart(2, '0'));
  }

  cancelEditLesson(): void {
    this.editingVideoId.set(null);
  }

  onLessonYearChange(event: Event): void {
    this.lessonYearDraft.set(Number((event.target as HTMLSelectElement).value));
  }

  onLessonQuarterChange(event: Event): void {
    this.lessonQuarterDraft.set(Number((event.target as HTMLSelectElement).value));
  }

  onLessonWeekChange(event: Event): void {
    this.lessonWeekDraft.set((event.target as HTMLSelectElement).value);
  }

  saveLessonKey(video: VideoItem): void {
    const nextLessonKey = this.composedLessonKey();
    const nextQuarterKey = this.composedQuarterKey();
    this.savingId.set(video.id);
    this.adminApi
      .updateVideo(video.id, { lesson_key: nextLessonKey, quarter_key: nextQuarterKey })
      .subscribe({
        next: (updated) => {
          this.savingId.set(null);
          this.editingVideoId.set(null);
          const resolvedQuarter = updated.quarter_key ?? nextQuarterKey;
          this.videos.update((list) =>
            list.map((item) =>
              item.id === video.id
                ? { ...item, ...updated, quarter_key: resolvedQuarter }
                : item,
            ),
          );
          if (resolvedQuarter && !this.availableQuarters().includes(resolvedQuarter)) {
            this.availableQuarters.update((qs) => [...qs, resolvedQuarter].sort().reverse());
          }
          this.toast.success(`Vínculo atualizado (${nextLessonKey}).`);
        },
        error: () => {
          this.savingId.set(null);
          this.toast.danger('Não foi possível salvar o vínculo da lição.', { durationMs: 0 });
        },
      });
  }

  clearLessonKey(video: VideoItem): void {
    this.savingId.set(video.id);
    this.adminApi.updateVideo(video.id, { lesson_key: null }).subscribe({
      next: (updated) => {
        this.savingId.set(null);
        this.editingVideoId.set(null);
        this.videos.update((list) =>
          list.map((item) => (item.id === video.id ? { ...item, ...updated } : item)),
        );
        this.toast.success('Vínculo da lição removido.');
      },
      error: () => {
        this.savingId.set(null);
        this.toast.danger('Não foi possível remover o vínculo da lição.', { durationMs: 0 });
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
        this.toast.danger('Erro ao alterar status do vídeo.', { durationMs: 0 });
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
