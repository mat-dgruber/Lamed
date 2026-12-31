import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  Injector,
  OnInit,
  SecurityContext,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, firstValueFrom, skip, Subscription } from 'rxjs';
import { ArticlePillar, ArticleSummary } from '../../core/services/article.service';
import { ARTICLE_PILLARS, getPillarLabel } from '../../features/articles/article-content.utils';
import { ArticleRichTextComponent } from '../../features/articles/article-rich-text.component';
import {
  BulkResult,
  DataColumn,
  FormSection,
  LmdBulkDirective,
  LmdCellDirective,
  LmdDataTableComponent,
  LmdFormLayoutComponent,
  LmdIconComponent,
  LmdPageHeaderComponent,
  LmdRowActionsDirective,
  LmdSelectComponent,
  type LmdSelectOption,
  LmdStatusPillComponent,
  ModalComponent,
  PillButtonComponent,
  runBulk,
  SearchBarComponent,
  SortState,
  ToastService,
  ViewState,
} from '../../shared/ui';
import {
  AdminApiService,
  AdminArticleUpsertPayload,
  AdminPublishFilter,
} from '../admin-api.service';
import {
  AdminVerticalFilter,
  getVerticalLabel,
  resolveVertical,
  VERTICAL_FILTER_OPTIONS,
  VERTICAL_SELECT_OPTIONS,
} from '../admin-vertical.utils';
import { DEFAULT_VERTICAL, type Vertical } from '../../core/models/vertical.model';
import { IMAGE_WEBP_CONVERTER, WebpConversionResult } from './image-webp.utils';

interface ArticleFormState {
  id: string | null;
  title: string;
  subtitle: string;
  slug: string;
  summary: string;
  content: string;
  cover_image: string;
  author: string;
  pillar: ArticlePillar | string;
  vertical: Vertical;
  series_id: string;
  lesson_key: string;
  video_url: string;
  highlights: string[];
  is_active: boolean;
}

function createEmptyArticleForm(): ArticleFormState {
  return {
    id: null,
    title: '',
    subtitle: '',
    slug: '',
    summary: '',
    content: '',
    cover_image: '',
    author: 'Equipe Lamed',
    pillar: 'exegese',
    vertical: DEFAULT_VERTICAL,
    series_id: '',
    lesson_key: '',
    video_url: '',
    highlights: [],
    is_active: false,
  };
}

function slugifyTitle(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function splitCsvField(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0),
    ),
  );
}

@Component({
  selector: 'lmd-admin-articles',
  standalone: true,
  imports: [
    LmdPageHeaderComponent,
    FormsModule,
    LmdSelectComponent,
    LmdStatusPillComponent,
    PillButtonComponent,
    SearchBarComponent,
    LmdDataTableComponent,
    LmdFormLayoutComponent,
    LmdCellDirective,
    LmdRowActionsDirective,
    LmdBulkDirective,
    LmdIconComponent,
    ModalComponent,
    ArticleRichTextComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-editor-shell {
      border: 1px solid var(--border-control);
      border-radius: 0.875rem;
      overflow: hidden;
      background-color: var(--bg-surface);
      transition: border-color 140ms ease, box-shadow 140ms ease;
    }
    .lmd-editor-shell:focus-within {
      border-color: var(--brand-accent);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand-accent) 18%, transparent);
    }
    .lmd-editor-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.125rem;
      padding: 0.4rem 0.6rem;
      background-color: var(--bg-surface-warm);
      border-bottom: 1px solid var(--border-subtle);
    }
    .lmd-editor-tool {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      height: 2rem;
      padding: 0 0.55rem;
      border-radius: 0.5rem;
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--text-primary);
      transition: background-color 120ms ease, color 120ms ease;
    }
    .lmd-editor-tool:hover {
      background-color: var(--accent-amber-tint);
      color: var(--brand-accent);
    }
    .lmd-editor-sep {
      width: 1px;
      height: 1.25rem;
      margin: 0 0.25rem;
      background-color: var(--border-subtle);
    }
    .lmd-visual-editor {
      min-height: 22rem;
      max-height: 34rem;
      overflow-y: auto;
      outline: none;
      background-color: var(--bg-surface);
    }
    .lmd-visual-editor:empty::before {
      content: attr(data-placeholder);
      color: var(--text-muted);
      pointer-events: none;
    }
    .lmd-visual-editor h1 { font-size: 1.5rem; font-weight: 800; margin: 0.85rem 0 0.5rem; line-height: 1.25; color: var(--text-primary); }
    .lmd-visual-editor h2 { font-size: 1.25rem; font-weight: 800; margin: 1.1rem 0 0.4rem; line-height: 1.3; color: var(--text-primary); }
    .lmd-visual-editor h3 { font-size: 1.05rem; font-weight: 700; margin: 0.9rem 0 0.35rem; color: var(--text-primary); }
    .lmd-visual-editor p { margin: 0.55rem 0; line-height: 1.7; }
    .lmd-visual-editor blockquote { border-left: 3px solid var(--brand-accent); background-color: var(--accent-wine-tint); padding: 0.4rem 0.85rem; margin: 0.75rem 0; border-radius: 0 0.5rem 0.5rem 0; font-style: italic; color: var(--text-primary); }
    .lmd-visual-editor ul { list-style: disc; padding-left: 1.5rem; margin: 0.5rem 0; }
    .lmd-visual-editor ol { list-style: decimal; padding-left: 1.5rem; margin: 0.5rem 0; }
    .lmd-visual-editor mark { background-color: var(--accent-amber-tint); color: var(--text-primary); padding: 0.05rem 0.25rem; border-radius: 0.25rem; }
  `,
  template: `
    <div class="space-y-6">
      <lmd-page-header
        eyebrow="Gestão Editorial de Artigos"
        [title]="mode() === 'list' ? 'Artigos & Estudos' : loadingArticle() ? 'Carregando artigo…' : form().id ? 'Editar Artigo' : 'Novo Artigo'"
      >
        <div actions class="flex flex-wrap items-center gap-2.5">
          @if (mode() === 'list') {
            <lmd-pill-button variant="amber" size="md" (clicked)="openCreateForm()">
              Novo Artigo
            </lmd-pill-button>
          } @else {
            <lmd-pill-button variant="ghost" size="sm" (clicked)="requestBackToList()">
              Voltar para listagem
            </lmd-pill-button>
          }
        </div>
      </lmd-page-header>

      @if (mode() === 'list') {
        <section
          aria-label="Filtros de artigos"
          class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <div class="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <div class="w-full max-w-sm">
              <lmd-search-bar
                label="Buscar artigos"
                placeholder="Buscar por título, livro bíblico ou código da lição..."
                [(value)]="searchQuery"
                (searchChange)="onSearchChange($event)"
              />
            </div>

            <div>
              <label for="filter-article-pillar" class="sr-only">Filtrar por pilar</label>
              <lmd-select
                controlId="filter-article-pillar"
                label="Filtrar por pilar"
                placeholder="Todos os pilares"
                [options]="pillarFilterSelectOptions"
                [ngModel]="pillarFilter()"
                (ngModelChange)="onPillarFilterChange($event)"
              />
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <div class="flex flex-wrap items-center gap-1" role="group" aria-label="Filtrar por vertical">
              @for (vf of verticalFilters; track vf.id) {
                <button
                  type="button"
                  [attr.aria-pressed]="verticalFilter() === vf.id"
                  (click)="setVerticalFilter(vf.id)"
                  class="min-h-[38px] rounded-full border px-3 text-xs font-extrabold transition-colors"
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

            <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por status">
              @for (filter of statusFilters(); track filter.id) {
                <button
                  type="button"
                  [attr.aria-pressed]="statusFilter() === filter.id"
                  (click)="setStatusFilter(filter.id)"
                  class="min-h-[44px] rounded-full border px-4 text-xs font-extrabold tabular-nums transition-colors"
                  [class.bg-[var(--brand-action)]]="statusFilter() === filter.id"
                  [class.text-[var(--text-on-action)]]="statusFilter() === filter.id"
                  [class.border-[var(--brand-action)]]="statusFilter() === filter.id"
                  [class.border-[var(--border-control)]]="statusFilter() !== filter.id"
                  [class.text-[var(--text-primary)]]="statusFilter() !== filter.id"
                >
                  {{ filter.label }} {{ filter.count }}
                </button>
              }
            </div>
          </div>
        </section>

        <lmd-data-table
          [rows]="visibleArticles()"
          [columns]="columns"
          [rowId]="rowId"
          [state]="viewState()"
          [selectable]="true"
          [resetKey]="resetKey()"
          [(selectedIds)]="selectedIds"
          [(sort)]="sort"
          emptyTitle="Nenhum artigo encontrado"
          emptyDescription="Crie um novo estudo bíblico ou ajuste os filtros selecionados."
          emptyActionLabel="Criar Novo Artigo"
          (emptyAction)="openCreateForm()"
          (retry)="loadArticles()"
        >
          <ng-template lmdCell="title" let-article>
            <p class="font-extrabold text-[var(--text-primary)]">{{ article.title }}</p>
            <p class="text-xs text-[var(--text-muted)]">
              {{ article.author }}
              @if (article.books?.length) {
                · {{ article.books!.join(', ') }}
              }
            </p>
          </ng-template>

          <ng-template lmdCell="vertical" let-article>
            <span
              class="inline-flex rounded-full border bg-[var(--bg-surface-warm)] px-2.5 py-0.5 text-[11px] font-bold"
              [class.border-[var(--border-strong)]]="article.vertical === 'exploradores'"
              [class.text-[var(--text-primary)]]="article.vertical === 'exploradores'"
              [class.border-[var(--border-subtle)]]="article.vertical !== 'exploradores'"
              [class.text-[var(--text-muted)]]="article.vertical !== 'exploradores'"
            >
              {{ resolveVerticalLabel(article.vertical) }}
            </span>
          </ng-template>

          <ng-template lmdCell="pillar" let-article>
            <span class="inline-flex rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)]">
              {{ resolvePillarLabel(article.pillar) }}
            </span>
          </ng-template>

          <ng-template lmdCell="lesson" let-article>
            <span class="tabular-nums text-xs font-bold text-[var(--text-muted)]">{{ article.lesson_key || '—' }}</span>
          </ng-template>

          <ng-template lmdCell="status" let-article>
            <button
              type="button"
              [disabled]="togglingId() === article.id"
              [attr.aria-label]="(article.is_active ? 'Mover para rascunho: ' : 'Publicar artigo: ') + article.title"
              (click)="onToggleStatus(article)"
              class="inline-flex min-h-[44px] items-center rounded-full px-1 transition-opacity hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)] disabled:opacity-50"
            >
              <lmd-status-pill [tone]="article.is_active ? 'success' : 'neutral'">
                {{ article.is_active ? 'Publicado' : 'Rascunho' }}
              </lmd-status-pill>
            </button>
          </ng-template>

          <ng-template lmdCell="updated" let-article>
            <span class="tabular-nums text-xs text-[var(--text-muted)]">{{ formatUpdated(article.updated_at) }}</span>
          </ng-template>

          <ng-template lmdRowActions let-article>
            <div class="flex justify-end gap-1">
              <button
                type="button"
                [attr.aria-label]="'Editar artigo ' + article.title"
                (click)="openEditForm(article.id)"
                class="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]"
              >
                <lmd-icon name="edit" [size]="18" />
              </button>
              @if (isAdmin()) {
                <button
                  type="button"
                  [attr.aria-label]="'Excluir artigo ' + article.title"
                  (click)="openDeleteModal(article)"
                  class="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]"
                >
                  <lmd-icon name="trash" [size]="18" />
                </button>
              }
            </div>
          </ng-template>

          <ng-template lmdBulk let-ids>
            <lmd-pill-button variant="amber" size="sm" (clicked)="bulkSetActive(true, ids)">
              Publicar ({{ ids.length }})
            </lmd-pill-button>
            <lmd-pill-button variant="inverse" size="sm" (clicked)="bulkSetActive(false, ids)">
              Mover para rascunho
            </lmd-pill-button>
            @if (bulkResult(); as result) {
              @if (result.failed.length) {
                <p role="status" class="text-xs font-bold text-[var(--text-on-sculpt)]">
                  {{ result.failed.length }} falharam.
                </p>
                <lmd-pill-button variant="inverse" size="sm" (clicked)="retryFailedBulk()">
                  Tentar novamente
                </lmd-pill-button>
              }
            }
          </ng-template>
        </lmd-data-table>
      } @else {
        <form (ngSubmit)="onSaveArticle()" (keydown.enter)="blockImplicitSubmit($event)" [attr.aria-busy]="loadingArticle()" class="space-y-6">
          <lmd-form-layout [sections]="formSections">
            <div class="space-y-5">
            <section id="dados" class="scroll-mt-20 space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <h2 class="text-lg font-extrabold text-[var(--text-primary)]">Dados Editoriais & Taxonomia</h2>

              <div class="grid gap-3 sm:grid-cols-2">
                <div>
                  <label for="art-title" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Título *
                  </label>
                  <input
                    id="art-title"
                    name="title"
                    type="text"
                    required
                    [ngModel]="form().title"
                    (ngModelChange)="onTitleChange($event)"
                    class="h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <div class="mb-1 flex items-center justify-between gap-2">
                    <label for="art-slug" class="block text-xs font-bold text-[var(--text-primary)]">
                      Slug URL <span class="font-normal text-[var(--text-muted)]">(automático)</span>
                    </label>
                    @if (slugManuallyEdited()) {
                      <button
                        type="button"
                        (click)="regenerateSlug()"
                        class="text-[11px] font-bold text-[var(--brand-accent)] hover:underline"
                      >
                        Gerar do título
                      </button>
                    }
                  </div>
                  <input
                    id="art-slug"
                    name="slug"
                    type="text"
                    [ngModel]="form().slug"
                    (ngModelChange)="onSlugChange($event)"
                    placeholder="gerado-automaticamente-do-titulo"
                    class="h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div class="grid gap-3 sm:grid-cols-2">
                <div>
                  <label for="art-subtitle" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Subtítulo
                  </label>
                  <input
                    id="art-subtitle"
                    name="subtitle"
                    type="text"
                    [ngModel]="form().subtitle"
                    (ngModelChange)="patchForm('subtitle', $event)"
                    class="h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label for="art-tags" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Tags (separadas por vírgula)
                  </label>
                  <input
                    id="art-tags"
                    name="tags"
                    type="text"
                    [ngModel]="tagsText()"
                    (ngModelChange)="tagsText.set($event)"
                    placeholder="exegese, santuário, esperança"
                    class="h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label for="art-summary" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                  Resumo (SEO / Open Graph) *
                </label>
                <textarea
                  id="art-summary"
                  name="summary"
                  rows="2"
                  required
                  [ngModel]="form().summary"
                  (ngModelChange)="patchForm('summary', $event)"
                  class="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
                ></textarea>
              </div>

              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label for="art-vertical" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Público / Vertical *
                  </label>
                  <lmd-select
                    controlId="art-vertical"
                    name="vertical"
                    label="Público / Vertical"
                    [options]="verticalSelectOptions"
                    [ngModel]="form().vertical"
                    (ngModelChange)="patchForm('vertical', $event)"
                  />
                </div>

                <div>
                  <label for="art-pillar" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Pilar *
                  </label>
                  <lmd-select
                    controlId="art-pillar"
                    name="pillar"
                    label="Pilar"
                    [options]="pillarFormSelectOptions"
                    [ngModel]="form().pillar"
                    (ngModelChange)="patchForm('pillar', $event)"
                  />
                </div>

                <div>
                  <label for="art-author" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Autor *
                  </label>
                  <input
                    id="art-author"
                    name="author"
                    type="text"
                    required
                    [ngModel]="form().author"
                    (ngModelChange)="patchForm('author', $event)"
                    class="h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label for="art-series" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Série
                  </label>
                  <input
                    id="art-series"
                    name="series_id"
                    type="text"
                    [ngModel]="form().series_id"
                    (ngModelChange)="patchForm('series_id', $event)"
                    placeholder="profecias-daniel"
                    class="h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div class="grid gap-3 sm:grid-cols-3">
                <div>
                  <label for="art-books" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Livros bíblicos
                  </label>
                  <input
                    id="art-books"
                    name="books"
                    type="text"
                    [ngModel]="booksText()"
                    (ngModelChange)="booksText.set($event)"
                    placeholder="Salmos, Daniel"
                    class="h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label for="art-lesson-key" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Código da lição
                  </label>
                  <input
                    id="art-lesson-key"
                    name="lesson_key"
                    type="text"
                    [ngModel]="form().lesson_key"
                    (ngModelChange)="patchForm('lesson_key', $event)"
                    placeholder="2026-Q4-L10"
                    class="tabular-nums h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono text-xs text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label for="art-video-url" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    URL do vídeo (opcional)
                  </label>
                  <input
                    id="art-video-url"
                    name="video_url"
                    type="url"
                    [ngModel]="form().video_url"
                    (ngModelChange)="patchForm('video_url', $event)"
                    placeholder="https://www.youtube.com/watch?v=..."
                    class="h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <!-- Highlights -->
              <div class="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                <div class="flex items-center justify-between gap-2">
                  <label for="art-highlight-input" class="block text-xs font-bold text-[var(--text-primary)]">
                    Destaques do estudo
                  </label>
                  @if (form().highlights.length > 0) {
                    <span class="rounded-full bg-[var(--accent-wine-tint)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand-accent)]">
                      {{ form().highlights.length }}
                    </span>
                  }
                </div>
                <div class="flex gap-2">
                  <input
                    id="art-highlight-input"
                    type="text"
                    [ngModel]="highlightsInput()"
                    (ngModelChange)="highlightsInput.set($event)"
                    [ngModelOptions]="{ standalone: true }"
                    (keydown.enter)="$event.preventDefault(); addHighlight()"
                    placeholder="Adicionar frase-chave ou destaque..."
                    class="h-9 flex-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    (click)="addHighlight()"
                    class="inline-flex h-9 items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--accent-amber-tint)] hover:text-[var(--brand-accent)]"
                  >
                    <lmd-icon name="plus" [size]="14" />
                    Adicionar
                  </button>
                </div>

                @if (form().highlights.length > 0) {
                  <ul class="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    @for (hl of form().highlights; track $index; let idx = $index) {
                      <li class="flex items-center justify-between gap-2 px-3 py-1.5 text-xs">
                        <span class="flex items-center gap-2 text-[var(--text-primary)]">
                          <span class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-amber-tint)] text-[10px] font-extrabold text-[var(--brand-action)]">{{ idx + 1 }}</span>
                          <span>{{ hl }}</span>
                        </span>
                        <button
                          type="button"
                          aria-label="Remover destaque"
                          (click)="removeHighlight(idx)"
                          class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--status-danger)] hover:bg-[var(--accent-wine-tint)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]"
                        >
                          <lmd-icon name="close" [size]="14" />
                        </button>
                      </li>
                    }
                  </ul>
                }
              </div>
            </section>

            <!-- Editor Rich Text -->
            <section id="conteudo" class="scroll-mt-20 space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="text-lg font-extrabold text-[var(--text-primary)]">Conteúdo do Artigo</h2>
                  <p class="text-xs font-semibold text-[var(--text-muted)]">
                    HTML seguro · referências bíblicas destacadas automaticamente
                  </p>
                </div>

                <div class="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-control)] bg-[var(--bg-canvas)] p-1" role="group" aria-label="Modo do editor">
                  <button
                    type="button"
                    [attr.aria-pressed]="editorView() === 'visual'"
                    (click)="setEditorView('visual')"
                    class="inline-flex h-8 items-center rounded-full px-3 text-xs font-bold leading-none transition-colors"
                    [class.bg-[var(--brand-action)]]="editorView() === 'visual'"
                    [class.text-[var(--text-on-action)]]="editorView() === 'visual'"
                    [class.text-[var(--text-primary)]]="editorView() !== 'visual'"
                  >
                    Visual
                  </button>
                  <button
                    type="button"
                    [attr.aria-pressed]="editorView() === 'html'"
                    (click)="setEditorView('html')"
                    class="inline-flex h-8 items-center rounded-full px-3 text-xs font-bold leading-none transition-colors"
                    [class.bg-[var(--brand-action)]]="editorView() === 'html'"
                    [class.text-[var(--text-on-action)]]="editorView() === 'html'"
                    [class.text-[var(--text-primary)]]="editorView() !== 'html'"
                  >
                    HTML
                  </button>
                  <button
                    type="button"
                    [attr.aria-pressed]="editorView() === 'preview'"
                    (click)="setEditorView('preview')"
                    class="inline-flex h-8 items-center rounded-full px-3 text-xs font-bold leading-none transition-colors"
                    [class.bg-[var(--brand-action)]]="editorView() === 'preview'"
                    [class.text-[var(--text-on-action)]]="editorView() === 'preview'"
                    [class.text-[var(--text-primary)]]="editorView() !== 'preview'"
                  >
                    Pré-visualizar
                  </button>
                </div>
              </div>

              @if (editorView() !== 'preview') {
                <div class="lmd-editor-shell">
                  <div class="lmd-editor-toolbar" role="toolbar" aria-label="Formatação Rich Text">
                    <button
                      type="button"
                      title="Título de seção (H2)"
                      (mousedown)="$event.preventDefault()"
                      (click)="wrapSelection('<h2>', '</h2>')"
                      class="lmd-editor-tool"
                    >
                      <lmd-icon name="heading-2" [size]="15" />
                      <span>H2</span>
                    </button>
                    <button
                      type="button"
                      title="Subtítulo (H3)"
                      (mousedown)="$event.preventDefault()"
                      (click)="wrapSelection('<h3>', '</h3>')"
                      class="lmd-editor-tool"
                    >
                      <lmd-icon name="heading-3" [size]="15" />
                      <span>H3</span>
                    </button>

                    <span class="lmd-editor-sep" aria-hidden="true"></span>

                    <button
                      type="button"
                      title="Negrito"
                      (mousedown)="$event.preventDefault()"
                      (click)="wrapSelection('<strong>', '</strong>')"
                      class="lmd-editor-tool"
                    >
                      <lmd-icon name="bold" [size]="15" />
                      <span>Negrito</span>
                    </button>
                    <button
                      type="button"
                      title="Itálico"
                      (mousedown)="$event.preventDefault()"
                      (click)="wrapSelection('<em>', '</em>')"
                      class="lmd-editor-tool"
                    >
                      <lmd-icon name="italic" [size]="15" />
                      <span>Itálico</span>
                    </button>
                    <button
                      type="button"
                      title="Destaque de texto"
                      (mousedown)="$event.preventDefault()"
                      (click)="wrapSelection('<mark>', '</mark>')"
                      class="lmd-editor-tool"
                    >
                      <lmd-icon name="highlighter" [size]="15" />
                      <span>Destaque</span>
                    </button>

                    <span class="lmd-editor-sep" aria-hidden="true"></span>

                    <button
                      type="button"
                      title="Bloco de citação"
                      (mousedown)="$event.preventDefault()"
                      (click)="wrapSelection('<blockquote>', '</blockquote>')"
                      class="lmd-editor-tool"
                    >
                      <lmd-icon name="quote" [size]="15" />
                      <span>Citação</span>
                    </button>
                    <button
                      type="button"
                      title="Lista com marcadores"
                      (mousedown)="$event.preventDefault()"
                      (click)="wrapSelection('<ul><li>', '</li></ul>')"
                      class="lmd-editor-tool"
                    >
                      <lmd-icon name="list" [size]="15" />
                      <span>Lista</span>
                    </button>
                    <button
                      type="button"
                      title="Lista numerada"
                      (mousedown)="$event.preventDefault()"
                      (click)="wrapSelection('<ol><li>', '</li></ol>')"
                      class="lmd-editor-tool"
                    >
                      <lmd-icon name="list-ordered" [size]="15" />
                      <span>Numerada</span>
                    </button>
                  </div>

                  @if (editorView() === 'visual') {
                    <div
                      #visualEditor
                      id="art-content-visual"
                      contenteditable="true"
                      role="textbox"
                      aria-multiline="true"
                      aria-label="Conteúdo do artigo"
                      data-placeholder="Escreva o estudo aqui. Use a barra acima para títulos, negrito, citações e listas..."
                      (input)="onVisualEditorInput($event)"
                      class="lmd-visual-editor w-full p-5 text-[15px] text-[var(--text-primary)]"
                    ></div>
                  } @else {
                    <div>
                      <label for="art-content" class="sr-only">Conteúdo do artigo em HTML</label>
                      <textarea
                        #contentEditor
                        id="art-content"
                        name="content"
                        rows="16"
                        [ngModel]="form().content"
                        (ngModelChange)="patchForm('content', $event)"
                        placeholder="<p>Escreva o estudo aqui. Referências como Salmos 119:105 serão destacadas automaticamente...</p>"
                        class="block w-full bg-[var(--bg-surface)] p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none"
                      ></textarea>
                    </div>
                  }
                </div>
              } @else {
                <div class="min-h-[22rem] max-h-[34rem] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5">
                  @if (form().content.trim()) {
                    <lmd-article-rich-text [content]="form().content" [fontSizeRem]="0.98" />
                  } @else {
                    <p class="text-xs text-[var(--text-muted)]">
                      Digite no editor para visualizar o texto formatado e as referências bíblicas destacadas.
                    </p>
                  }
                </div>
              }

            </section>
            </div>

            <div aside class="space-y-5">
              <section class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
                <h2 class="text-base font-extrabold text-[var(--text-primary)]">Publicação</h2>
                <div class="flex flex-wrap items-center justify-between gap-4">
                <label class="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-bold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    name="is_active"
                    [ngModel]="form().is_active"
                    (ngModelChange)="patchForm('is_active', $event)"
                    class="h-5 w-5 accent-[var(--brand-action)]"
                  />
                  Publicar artigo imediatamente
                </label>

                </div>
              </section>

            <!-- Capa WebP client-side -->
            <section id="midia" class="scroll-mt-20 space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <h2 class="text-base font-extrabold text-[var(--text-primary)]">
                Capa & Otimização WebP
              </h2>
              <p class="text-xs text-[var(--text-muted)]">
                Imagens são redimensionadas (máx. 1600×900) e convertidas para WebP no navegador antes do envio.
              </p>

              <div>
                <label
                  for="art-cover-file"
                  class="mb-1.5 block text-xs font-bold text-[var(--text-primary)]"
                >
                  Selecionar imagem de capa
                </label>
                <input
                  id="art-cover-file"
                  type="file"
                  accept="image/*"
                  [disabled]="uploadingCover()"
                  (change)="onCoverFileSelected($event)"
                  class="block w-full text-xs text-[var(--text-primary)] file:mr-3 file:min-h-[40px] file:rounded-full file:border-0 file:bg-[var(--brand-action)] file:px-4 file:text-xs file:font-extrabold file:text-[var(--text-on-action)]"
                />
              </div>

              @if (lastWebpStats(); as stats) {
                <p class="tabular-nums rounded-xl bg-[var(--bg-surface-warm)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]">
                  {{ stats.width }}×{{ stats.height }} WebP ·
                  {{ formatKilobytes(stats.originalSizeBytes) }} → {{ formatKilobytes(stats.webpSizeBytes) }}
                </p>
              }

              <div>
                <label for="art-cover-url" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                  URL da capa
                </label>
                <input
                  id="art-cover-url"
                  name="cover_image"
                  type="url"
                  [ngModel]="form().cover_image"
                  (ngModelChange)="patchForm('cover_image', $event)"
                  class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
                />
              </div>
            </section>

            <!-- Preview Open Graph -->
            <section
              data-testid="og-preview"
              class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
            >
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-base font-extrabold text-[var(--text-primary)]">
                  Preview de Compartilhamento
                </h2>
                <span class="tabular-nums text-xs text-[var(--text-muted)]">
                  {{ form().title.length }}/60 · {{ form().summary.length }}/155
                </span>
              </div>

              <div class="overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]">
                @if (form().cover_image) {
                  <img
                    [src]="form().cover_image"
                    [alt]="form().title || 'Capa do artigo'"
                    class="aspect-video w-full object-cover"
                  />
                } @else {
                  <div class="flex aspect-video w-full items-center justify-center bg-[var(--bg-surface-warm)] text-xs font-bold text-[var(--text-muted)]">
                    Capa Open Graph (16:9 WebP)
                  </div>
                }

                <div class="space-y-1 p-3.5">
                  <p class="truncate text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    lamed148.com.br/article/{{ form().slug || 'novo-artigo' }}
                  </p>
                  <p class="line-clamp-2 text-sm font-extrabold text-[var(--text-primary)]">
                    {{ form().title || 'Título do artigo aparecerá aqui' }}
                  </p>
                  <p class="line-clamp-2 text-xs text-[var(--text-body)]">
                    {{ form().summary || 'Resumo otimizado para compartilhamento no WhatsApp, X e buscadores.' }}
                  </p>
                </div>
              </div>
            </section>
            </div>

            <div actions class="flex items-center justify-end gap-2.5">
              <lmd-pill-button variant="ghost" size="md" (clicked)="requestBackToList()">
                Cancelar
              </lmd-pill-button>
              <lmd-pill-button type="submit" variant="amber" size="md" [loading]="saving() || loadingArticle()">
                Salvar Artigo
              </lmd-pill-button>
            </div>

            <section id="perigo" class="scroll-mt-20 space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <h2 class="text-base font-extrabold text-[var(--text-primary)]">Zona de perigo</h2>
              @if (isAdmin() && form().id) {
                <p class="text-xs text-[var(--text-muted)]">
                  A exclusão é permanente. Você precisará digitar EXCLUIR para confirmar.
                </p>
                <div>
                  <lmd-pill-button variant="wine" size="md" (clicked)="openDeleteFromForm()">
                    Excluir artigo
                  </lmd-pill-button>
                </div>
              } @else if (isAdmin()) {
                <p class="text-xs text-[var(--text-muted)]">A exclusão fica disponível após salvar o artigo.</p>
              } @else {
                <p class="text-xs text-[var(--text-muted)]">Apenas administradores podem excluir artigos.</p>
              }
            </section>
          </lmd-form-layout>
        </form>
      }

      <!-- Modal Seguro de Exclusão (admin) -->
      <lmd-modal
        [(open)]="deleteModalOpen"
        title="Confirmar exclusão de artigo"
        description="Esta ação remove o artigo permanentemente."
        size="sm"
      >
        @if (articleToDelete(); as target) {
          <div class="space-y-4">
            <p class="rounded-xl bg-[var(--bg-surface-warm)] p-3 text-sm font-bold text-[var(--text-primary)]">
              {{ target.title }}
            </p>
            <div>
              <label for="confirm-delete-article" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                Digite <span class="font-extrabold text-[var(--status-danger)]">EXCLUIR</span> para confirmar
              </label>
              <input
                id="confirm-delete-article"
                type="text"
                [ngModel]="deleteConfirmationText()"
                (ngModelChange)="deleteConfirmationText.set($event)"
                placeholder="EXCLUIR"
                class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div class="flex justify-end gap-2">
              <lmd-pill-button variant="ghost" size="sm" (clicked)="deleteModalOpen.set(false)">
                Cancelar
              </lmd-pill-button>
              <lmd-pill-button
                variant="wine"
                size="sm"
                [disabled]="!canConfirmDelete()"
                [loading]="deleting()"
                (clicked)="confirmDelete()"
              >
                Excluir definitivamente
              </lmd-pill-button>
            </div>
          </div>
        }
      </lmd-modal>
    </div>
  `,
})
export class AdminArticlesComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly convertToWebp = inject(IMAGE_WEBP_CONVERTER);
  private readonly contentEditor = viewChild<ElementRef<HTMLTextAreaElement>>('contentEditor');
  private readonly visualEditor = viewChild<ElementRef<HTMLDivElement>>('visualEditor');

  readonly pillars = ARTICLE_PILLARS;
  readonly pillarFilterSelectOptions: readonly LmdSelectOption[] = [
    { value: '', label: 'Todos os pilares' },
    ...ARTICLE_PILLARS.map((p) => ({ value: p.id, label: p.label })),
  ];
  readonly pillarFormSelectOptions: readonly LmdSelectOption[] = ARTICLE_PILLARS.map((p) => ({
    value: p.id,
    label: p.label,
  }));
  readonly verticalFilters = VERTICAL_FILTER_OPTIONS;
  readonly verticalSelectOptions = VERTICAL_SELECT_OPTIONS;
  readonly statusFilters = computed(() => {
    const items = this.articles();
    return [
      { id: 'all' as AdminPublishFilter, label: 'Todos', count: items.length },
      { id: 'active' as AdminPublishFilter, label: 'Publicados', count: items.filter((a) => a.is_active).length },
      { id: 'draft' as AdminPublishFilter, label: 'Rascunhos', count: items.filter((a) => !a.is_active).length },
    ];
  });

  readonly visibleArticles = computed(() => {
    const items = this.articles();
    const filter = this.statusFilter();
    if (filter === 'active') return items.filter((a) => a.is_active);
    if (filter === 'draft') return items.filter((a) => !a.is_active);
    return items;
  });

  readonly columns: readonly DataColumn<ArticleSummary>[] = [
    { id: 'title', header: 'Título', sortable: true, value: (a) => a.title },
    { id: 'vertical', header: 'Público', sortable: true, value: (a) => getVerticalLabel(a.vertical) },
    { id: 'pillar', header: 'Pilar', sortable: true, value: (a) => this.resolvePillarLabel(a.pillar) },
    { id: 'lesson', header: 'Lição', sortable: true, value: (a) => a.lesson_key ?? null, hideInCards: true },
    { id: 'status', header: 'Status', sortable: true, value: (a) => (a.is_active ? 'Publicado' : 'Rascunho') },
    { id: 'updated', header: 'Atualizado', sortable: true, hideInCards: true, value: (a) => a.updated_at ?? null },
  ];
  readonly rowId = (article: ArticleSummary): string => article.id;
  readonly selectedIds = signal<readonly string[]>([]);
  readonly sort = signal<SortState | null>(null);
  readonly resetKey = computed(
    () => `${this.searchQuery()}|${this.pillarFilter()}|${this.verticalFilter()}|${this.statusFilter()}`,
  );
  readonly bulkResult = signal<BulkResult | null>(null);
  private lastBulkActive = true;
  private bulkBusy = false;

  readonly isAdmin = computed(() => this.adminApi.isAdmin());
  readonly mode = signal<'list' | 'form'>('list');
  readonly editorView = signal<'visual' | 'html' | 'preview'>('visual');
  readonly slugManuallyEdited = signal(false);
  readonly loadingArticle = signal(false);
  readonly togglingId = signal<string | null>(null);
  private readonly savedSnapshot = signal('');
  private readonly currentSnapshot = computed(() =>
    JSON.stringify([this.form(), this.booksText(), this.tagsText(), this.highlightsInput()]),
  );
  readonly hasUnsavedChanges = computed(
    () => this.mode() === 'form' && this.currentSnapshot() !== this.savedSnapshot(),
  );
  readonly viewState = signal<ViewState>('loading');
  readonly articles = signal<readonly ArticleSummary[]>([]);
  readonly searchQuery = signal('');
  private listSubscription?: Subscription;
  private detailSubscription?: Subscription;
  readonly pillarFilter = signal('');
  readonly verticalFilter = signal<AdminVerticalFilter>('all');
  readonly statusFilter = signal<AdminPublishFilter>('all');

  readonly form = signal<ArticleFormState>(createEmptyArticleForm());
  readonly booksText = signal('');
  readonly tagsText = signal('');
  readonly highlightsInput = signal('');
  readonly saving = signal(false);
  readonly uploadingCover = signal(false);
  readonly lastWebpStats = signal<WebpConversionResult | null>(null);

  readonly deleteModalOpen = signal(false);
  readonly articleToDelete = signal<Pick<ArticleSummary, 'id' | 'title'> | null>(null);
  readonly formSections: readonly FormSection[] = [
    { id: 'dados', label: 'Dados editoriais' },
    { id: 'conteudo', label: 'Conteúdo' },
    { id: 'midia', label: 'Capa e mídia' },
    { id: 'perigo', label: 'Zona de perigo' },
  ];
  readonly deleteConfirmationText = signal('');
  readonly deleting = signal(false);
  readonly canConfirmDelete = computed(
    () => this.deleteConfirmationText().trim().toUpperCase() === 'EXCLUIR',
  );

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
    }
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.listSubscription?.unsubscribe();
      this.detailSubscription?.unsubscribe();
    });

    const idParam = this.route.snapshot.paramMap.get('id');
    const query = this.route.snapshot.queryParams;
    const isNewPath = this.route.snapshot.url.some((segment) => segment.path === 'new');

    this.route.queryParamMap
      ?.pipe(skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        if (params.get('action') === 'new') {
          this.openCreateForm();
          return;
        }
        const q = params.get('q')?.trim() ?? '';
        if (q !== this.searchQuery()) {
          this.searchQuery.set(q);
          this.mode.set('list');
          this.loadArticles();
        }
      });

    if (idParam && idParam !== 'new') {
      this.openEditForm(idParam);
      return;
    }

    if (isNewPath || query['action'] === 'new') {
      this.openCreateForm();
      return;
    }

    if (typeof query['q'] === 'string' && query['q'].trim()) {
      this.searchQuery.set(query['q'].trim());
    }

    this.loadArticles();
  }

  loadArticles(): void {
    this.viewState.set('loading');
    // Cancela a busca anterior para que uma resposta antiga não sobrescreva a lista atual.
    this.listSubscription?.unsubscribe();
    const vertical = this.verticalFilter();
    this.listSubscription = this.adminApi
      .listArticles({
        q: this.searchQuery().trim() || undefined,
        pillar: this.pillarFilter() || undefined,
        vertical: vertical === 'all' ? undefined : vertical,
        status: 'all',
        limit: 200,
      })
      .subscribe({
        next: (res) => {
          this.articles.set(res.items);
          this.viewState.set(res.items.length === 0 ? 'empty' : 'success');
        },
        error: () => {
          this.viewState.set('error');
        },
      });
  }

  onSearchChange(term: string): void {
    this.searchQuery.set(term);
    this.loadArticles();
  }

  onPillarFilterChange(pillar: string): void {
    this.pillarFilter.set(pillar);
    this.loadArticles();
  }

  setVerticalFilter(filter: AdminVerticalFilter): void {
    this.verticalFilter.set(filter);
    this.loadArticles();
  }

  setStatusFilter(filter: AdminPublishFilter): void {
    this.statusFilter.set(filter);
  }

  formatUpdated(value?: string | null): string {
    return value ? new Date(value).toLocaleDateString('pt-BR') : '—';
  }

  async bulkSetActive(isActive: boolean, ids: readonly string[]): Promise<void> {
    if (this.bulkBusy || ids.length === 0) return;
    this.bulkBusy = true;
    this.lastBulkActive = isActive;
    try {
      const result = await runBulk(ids, (id) =>
        firstValueFrom(this.adminApi.toggleArticleStatus(id, isActive)),
      );
      const okIds = new Set(result.ok);
      this.articles.update((items) =>
        items.map((item) => (okIds.has(item.id) ? { ...item, is_active: isActive } : item)),
      );
      const failedIds = result.failed.map((f) => f.id);
      const total = new Set(ids).size;
      this.bulkResult.set(result);
      this.selectedIds.set(failedIds);
      if (failedIds.length === 0) {
        this.toast.success(`${result.ok.length} de ${total} concluídos.`);
      } else {
        this.toast.danger(`${result.ok.length} de ${total} concluídos. ${failedIds.length} falharam.`, { durationMs: 0 });
      }
    } finally {
      this.bulkBusy = false;
    }
  }

  async retryFailedBulk(): Promise<void> {
    const failedIds = this.bulkResult()?.failed.map((f) => f.id) ?? [];
    await this.bulkSetActive(this.lastBulkActive, failedIds);
  }

  openCreateForm(): void {
    this.detailSubscription?.unsubscribe();
    this.loadingArticle.set(false);
    this.slugManuallyEdited.set(false);
    this.form.set(createEmptyArticleForm());
    this.booksText.set('');
    this.tagsText.set('');
    this.highlightsInput.set('');
    this.lastWebpStats.set(null);
    this.savedSnapshot.set(this.currentSnapshot());
    this.mode.set('form');
    this.syncUrl(['/admin/articles/new']);
    this.syncVisualEditorContent();
  }

  openEditForm(id: string): void {
    this.detailSubscription?.unsubscribe();
    this.slugManuallyEdited.set(false);
    this.form.set(createEmptyArticleForm());
    this.booksText.set('');
    this.tagsText.set('');
    this.highlightsInput.set('');
    this.lastWebpStats.set(null);
    this.savedSnapshot.set(this.currentSnapshot());
    this.loadingArticle.set(true);
    this.mode.set('form');
    this.syncUrl(['/admin/articles', id]);
    this.detailSubscription = this.adminApi
      .getArticle(id)
      .pipe(finalize(() => this.loadingArticle.set(false)))
      .subscribe({
        next: (detail) => {
          this.form.set({
            id: detail.id,
            title: detail.title,
            subtitle: detail.subtitle ?? '',
            slug: detail.slug ?? '',
            summary: detail.summary,
            content: detail.content,
            cover_image: detail.cover_image ?? '',
            author: detail.author,
            pillar: detail.pillar ?? 'exegese',
            vertical: resolveVertical(detail.vertical),
            series_id: detail.series_id ?? '',
            lesson_key: detail.lesson_key ?? '',
            video_url: detail.video_url ?? '',
            highlights: [...(detail.highlights ?? [])],
            is_active: detail.is_active,
          });
          this.slugManuallyEdited.set(Boolean(detail.slug));
          this.booksText.set((detail.books ?? []).join(', '));
          this.tagsText.set(detail.tags.join(', '));
          this.lastWebpStats.set(null);
          this.savedSnapshot.set(this.currentSnapshot());
          this.syncVisualEditorContent();
        },
        error: () => {
          this.toast.danger('Não foi possível carregar o artigo selecionado.', { durationMs: 0 });
          this.backToList();
        },
      });
  }

  /** Sai do formulário pedindo confirmação se houver alterações não salvas. */
  requestBackToList(): void {
    if (this.hasUnsavedChanges() && !window.confirm('Há alterações não salvas. Descartar e voltar à lista?')) {
      return;
    }
    this.backToList();
  }

  backToList(): void {
    this.detailSubscription?.unsubscribe();
    this.loadingArticle.set(false);
    this.mode.set('list');
    this.syncUrl(['/admin/articles']);
    this.loadArticles();
  }

  private syncUrl(commands: readonly string[]): void {
    const target = commands.join('/');
    if (this.router.url.split('?')[0] === target) {
      return;
    }
    void this.router.navigate([...commands], { replaceUrl: true }).catch(() => undefined);
  }

  onTitleChange(value: string): void {
    this.form.update((prev) => ({
      ...prev,
      title: value,
      slug: this.slugManuallyEdited() ? prev.slug : slugifyTitle(value),
    }));
  }

  onSlugChange(value: string): void {
    this.slugManuallyEdited.set(value.trim().length > 0);
    this.patchForm('slug', value);
  }

  regenerateSlug(): void {
    this.slugManuallyEdited.set(false);
    this.patchForm('slug', slugifyTitle(this.form().title));
  }

  private readonly injector = inject(Injector);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly syncVisualEffect = effect(() => {
    const view = this.editorView();
    const el = this.visualEditor()?.nativeElement;
    if (view !== 'visual' || !el) return;
    const safeContent = this.sanitizeVisualHtml(untracked(() => this.form().content));
    if (el.innerHTML !== safeContent) {
      el.innerHTML = safeContent;
    }
  });

  setEditorView(view: 'visual' | 'html' | 'preview'): void {
    this.editorView.set(view);
    if (view === 'visual') {
      this.syncVisualEditorContent();
    }
  }

  onVisualEditorInput(event: Event): void {
    const html = (event.target as HTMLElement).innerHTML;
    this.patchForm('content', html);
  }

  private sanitizeVisualHtml(html: string): string {
    return this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '';
  }

  private syncVisualEditorContent(): void {
    const apply = () => {
      const el = this.visualEditor()?.nativeElement;
      if (!el) return;
      const safeContent = this.sanitizeVisualHtml(this.form().content);
      if (el.innerHTML !== safeContent) {
        el.innerHTML = safeContent;
      }
    };
    apply();
    afterNextRender(apply, { injector: this.injector });
  }

  wrapSelection(prefix: string, suffix: string): void {
    if (this.editorView() === 'visual') {
      const visualEl = this.visualEditor()?.nativeElement;
      if (visualEl && typeof document !== 'undefined' && typeof document.execCommand === 'function') {
        visualEl.focus();
        let applied = false;
        if (prefix === '<h2>') applied = document.execCommand('formatBlock', false, 'h2');
        else if (prefix === '<h3>') applied = document.execCommand('formatBlock', false, 'h3');
        else if (prefix === '<strong>') applied = document.execCommand('bold');
        else if (prefix === '<em>') applied = document.execCommand('italic');
        else if (prefix === '<blockquote>') applied = document.execCommand('formatBlock', false, 'blockquote');
        else if (prefix === '<ul><li>') applied = document.execCommand('insertUnorderedList');
        else if (prefix === '<ol><li>') applied = document.execCommand('insertOrderedList');
        else if (prefix === '<mark>') {
          const selection = window.getSelection()?.toString() || 'Texto';
          applied = document.execCommand('insertHTML', false, `<mark>${selection}</mark>`);
        }
        if (applied) {
          this.patchForm('content', visualEl.innerHTML);
          return;
        }
      }
      const next = `${this.form().content}${prefix}Texto${suffix}`;
      this.patchForm('content', next);
      this.syncVisualEditorContent();
      return;
    }

    const textarea = this.contentEditor()?.nativeElement;
    const currentContent = this.form().content;

    if (!textarea) {
      this.patchForm('content', `${currentContent}${prefix}Texto${suffix}`);
      return;
    }

    const start = textarea.selectionStart ?? currentContent.length;
    const end = textarea.selectionEnd ?? currentContent.length;
    const selected = currentContent.slice(start, end) || 'Texto';
    const nextContent =
      currentContent.slice(0, start) + prefix + selected + suffix + currentContent.slice(end);
    this.patchForm('content', nextContent);
    const nextStart = start + prefix.length;
    const nextEnd = nextStart + selected.length;
    queueMicrotask(() => {
      textarea.focus();
      textarea.setSelectionRange(nextStart, nextEnd);
    });
  }

  /** Enter em campos de uma linha não deve enviar o formulário inteiro. */
  blockImplicitSubmit(event: Event): void {
    const target = event.target;
    if (
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLButtonElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
  }

  addHighlight(): void {
    const text = this.highlightsInput().trim();
    if (!text) {
      return;
    }
    this.form.update((prev) => ({
      ...prev,
      highlights: [...prev.highlights, text],
    }));
    this.highlightsInput.set('');
  }

  removeHighlight(index: number): void {
    this.form.update((prev) => ({
      ...prev,
      highlights: prev.highlights.filter((_, idx) => idx !== index),
    }));
  }

  async onCoverFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    await this.processAndUploadCover(file);
    input.value = '';
  }

  async processAndUploadCover(file: File): Promise<void> {
    this.uploadingCover.set(true);
    try {
      const converted = await this.convertToWebp(file);
      this.lastWebpStats.set(converted);
      const uploaded = await firstValueFrom(
        this.adminApi.uploadCoverImage(converted.blob, converted.filename, 'covers'),
      );
      this.patchForm('cover_image', uploaded.url);
      this.toast.success('Capa convertida para WebP e enviada ao Storage.');
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Falha ao converter ou enviar a imagem de capa.';
      this.toast.danger(message, { durationMs: 0 });
    } finally {
      this.uploadingCover.set(false);
    }
  }

  onSaveArticle(): void {
    const current = this.form();
    if (!current.title.trim() || !current.summary.trim() || !current.author.trim()) {
      this.toast.warning('Preencha título, resumo e autor.');
      return;
    }

    const payload: AdminArticleUpsertPayload = {
      title: current.title.trim(),
      subtitle: current.subtitle.trim() || null,
      slug: current.slug.trim() || null,
      summary: current.summary.trim(),
      content: current.content,
      cover_image: current.cover_image.trim() || null,
      author: current.author.trim(),
      pillar: current.pillar || null,
      vertical: current.vertical,
      books: splitCsvField(this.booksText()),
      series_id: current.series_id.trim() || null,
      lesson_key: current.lesson_key.trim() || null,
      video_url: current.video_url.trim() || null,
      tags: splitCsvField(this.tagsText()),
      highlights: current.highlights,
      is_active: current.is_active,
    };

    this.saving.set(true);
    const request$ = current.id
      ? this.adminApi.updateArticle(current.id, payload)
      : this.adminApi.createArticle(payload);

    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.toast.success('Artigo salvo com sucesso.');
        this.backToList();
      },
      error: () => {
        this.toast.danger('Erro ao salvar artigo.', { durationMs: 0 });
      },
    });
  }

  onToggleStatus(article: ArticleSummary): void {
    if (this.togglingId() === article.id) {
      return;
    }
    this.togglingId.set(article.id);
    this.adminApi
      .toggleArticleStatus(article.id, !article.is_active)
      .pipe(finalize(() => this.togglingId.set(null)))
      .subscribe({
        next: (updated) => {
          this.articles.update((items) =>
            items.map((item) =>
              item.id === article.id ? { ...item, is_active: updated.is_active } : item,
            ),
          );
          this.toast.success(
            updated.is_active ? 'Artigo publicado.' : 'Artigo movido para rascunho.',
          );
        },
        error: () => {
          this.toast.danger('Não foi possível alterar o status do artigo.', { durationMs: 0 });
        },
      });
  }

  openDeleteFromForm(): void {
    const current = this.form();
    if (current.id) {
      this.openDeleteModal({ id: current.id, title: current.title });
    }
  }

  openDeleteModal(article: Pick<ArticleSummary, 'id' | 'title'>): void {
    this.articleToDelete.set(article);
    this.deleteConfirmationText.set('');
    this.deleteModalOpen.set(true);
  }

  confirmDelete(): void {
    const target = this.articleToDelete();
    if (!target || !this.canConfirmDelete()) {
      return;
    }

    this.deleting.set(true);
    this.adminApi
      .deleteArticle(target.id)
      .pipe(finalize(() => this.deleting.set(false)))
      .subscribe({
        next: () => {
          this.deleteModalOpen.set(false);
          this.articleToDelete.set(null);
          this.articles.update((items) => items.filter((item) => item.id !== target.id));
          if (this.articles().length === 0) {
            this.viewState.set('empty');
          }
          this.toast.success('Artigo excluído permanentemente.');
          if (this.mode() === 'form') {
            this.backToList();
          }
        },
        error: () => {
          this.toast.danger('Não foi possível excluir o artigo.', { durationMs: 0 });
        },
      });
  }

  patchForm<K extends keyof ArticleFormState>(key: K, value: ArticleFormState[K]): void {
    this.form.update((prev) => ({ ...prev, [key]: value }));
  }

  resolvePillarLabel(pillar?: string | null): string {
    return getPillarLabel(pillar) || 'Sem pilar';
  }

  resolveVerticalLabel(vertical?: Vertical | null): string {
    return getVerticalLabel(vertical);
  }

  formatKilobytes(bytes: number): string {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
}
