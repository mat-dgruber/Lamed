import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { finalize, firstValueFrom, Subscription } from 'rxjs';
import { ArticlePillar, ArticleSummary } from '../../core/services/article.service';
import { ARTICLE_PILLARS, getPillarLabel } from '../../features/articles/article-content.utils';
import { ArticleRichTextComponent } from '../../features/articles/article-rich-text.component';
import {
  BulkResult,
  DataColumn,
  FormSection,
  LmdBulkDirective,
  LmdFormLayoutComponent,
  LmdCellDirective,
  LmdDataTableComponent,
  LmdIconComponent,
  LmdRowActionsDirective,
  LmdSelectComponent,
  type LmdSelectOption,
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
  series_id: string;
  lesson_key: string;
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
    series_id: '',
    lesson_key: '',
    highlights: [],
    is_active: false,
  };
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
    FormsModule,
    LmdSelectComponent,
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
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
            Gestão Editorial de Artigos
          </p>
          <h1 class="mt-1 text-2xl font-extrabold text-[var(--text-primary)] sm:text-3xl">
            {{ mode() === 'list' ? 'Artigos & Estudos' : loadingArticle() ? 'Carregando artigo…' : form().id ? 'Editar Artigo' : 'Novo Artigo' }}
          </h1>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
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
      </header>

      @if (mode() === 'list') {
        <section
          aria-label="Filtros de artigos"
          class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <div class="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <div class="w-full max-w-sm">
              <lmd-search-bar
                label="Buscar artigos"
                placeholder="Buscar por título, livro bíblico ou lesson_key..."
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
                [class.border-[var(--border-strong)]]="statusFilter() !== filter.id"
                [class.text-[var(--text-primary)]]="statusFilter() !== filter.id"
              >
                {{ filter.label }} {{ filter.count }}
              </button>
            }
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
              (click)="onToggleStatus(article)"
              class="inline-flex min-h-[36px] items-center rounded-full border px-3 text-xs font-extrabold"
              [class.border-[var(--status-success)]]="article.is_active"
              [class.text-[var(--status-success)]]="article.is_active"
              [class.border-[var(--border-strong)]]="!article.is_active"
              [class.text-[var(--text-muted)]]="!article.is_active"
            >
              {{ article.is_active ? 'Publicado' : 'Rascunho' }}
            </button>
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
            <lmd-pill-button variant="dark" size="sm" (clicked)="bulkSetActive(true, ids)">
              Publicar ({{ ids.length }})
            </lmd-pill-button>
            <lmd-pill-button variant="ghost" size="sm" (clicked)="bulkSetActive(false, ids)">
              Mover para rascunho
            </lmd-pill-button>
            @if (bulkResult(); as result) {
              @if (result.failed.length) {
                <p role="status" class="text-xs font-bold text-[var(--text-primary)]">
                  {{ result.failed.length }} falharam.
                </p>
                <lmd-pill-button variant="ghost" size="sm" (clicked)="retryFailedBulk()">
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
            <section id="dados" class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <h2 class="text-lg font-extrabold text-[var(--text-primary)]">Dados Editoriais & Taxonomia</h2>

              <div class="grid gap-4 sm:grid-cols-2">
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
                    (ngModelChange)="patchForm('title', $event)"
                    class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label for="art-slug" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Slug URL
                  </label>
                  <input
                    id="art-slug"
                    name="slug"
                    type="text"
                    [ngModel]="form().slug"
                    (ngModelChange)="patchForm('slug', $event)"
                    placeholder="salmos-119-lamed"
                    class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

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
                  class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                />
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
                  class="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm text-[var(--text-primary)]"
                ></textarea>
              </div>

              <div class="grid gap-4 sm:grid-cols-2">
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
                    class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div class="grid gap-4 sm:grid-cols-3">
                <div>
                  <label for="art-books" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Livros bíblicos (books[])
                  </label>
                  <input
                    id="art-books"
                    name="books"
                    type="text"
                    [ngModel]="booksText()"
                    (ngModelChange)="booksText.set($event)"
                    placeholder="Salmos, Daniel"
                    class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label for="art-series" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Série (series_id)
                  </label>
                  <input
                    id="art-series"
                    name="series_id"
                    type="text"
                    [ngModel]="form().series_id"
                    (ngModelChange)="patchForm('series_id', $event)"
                    placeholder="profecias-daniel"
                    class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label for="art-lesson-key" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    lesson_key
                  </label>
                  <input
                    id="art-lesson-key"
                    name="lesson_key"
                    type="text"
                    [ngModel]="form().lesson_key"
                    (ngModelChange)="patchForm('lesson_key', $event)"
                    placeholder="2026-Q4-L10"
                    class="tabular-nums min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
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
                  class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>

              <!-- Highlights -->
              <div class="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                <label for="art-highlight-input" class="block text-xs font-bold text-[var(--text-primary)]">
                  Destaques do estudo (highlights)
                </label>
                <div class="flex gap-2">
                  <input
                    id="art-highlight-input"
                    type="text"
                    [ngModel]="highlightsInput()"
                    (ngModelChange)="highlightsInput.set($event)"
                    [ngModelOptions]="{ standalone: true }"
                    (keydown.enter)="$event.preventDefault(); addHighlight()"
                    placeholder="Adicionar frase-chave ou destaque..."
                    class="min-h-[44px] flex-1 rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)]"
                  />
                  <lmd-pill-button variant="ghost" size="sm" (clicked)="addHighlight()">
                    Adicionar
                  </lmd-pill-button>
                </div>

                @if (form().highlights.length > 0) {
                  <ul class="space-y-1.5 pt-1">
                    @for (hl of form().highlights; track $index; let idx = $index) {
                      <li class="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs">
                        <span class="text-[var(--text-primary)]">{{ hl }}</span>
                        <button
                          type="button"
                          aria-label="Remover destaque"
                          (click)="removeHighlight(idx)"
                          class="min-h-[32px] min-w-[32px] rounded-full font-bold text-[var(--status-danger)] hover:bg-[var(--bg-surface-warm)]"
                        >
                          ✕
                        </button>
                      </li>
                    }
                  </ul>
                }
              </div>
            </section>

            <!-- Editor Rich Text -->
            <section id="conteudo" class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="text-lg font-extrabold text-[var(--text-primary)]">Editor Rich Text</h2>
                <span class="text-xs font-semibold text-[var(--text-muted)]">
                  Sanitização dupla (AST sem bypassSecurityTrustHtml + nh3 no backend)
                </span>
              </div>

              <div class="flex flex-wrap gap-1.5" role="toolbar" aria-label="Formatação Rich Text">
                <button
                  type="button"
                  (click)="wrapSelection('<h2>', '</h2>')"
                  class="min-h-[36px] rounded-lg border border-[var(--border-strong)] px-2.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                >
                  H2
                </button>
                <button
                  type="button"
                  (click)="wrapSelection('<h3>', '</h3>')"
                  class="min-h-[36px] rounded-lg border border-[var(--border-strong)] px-2.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                >
                  H3
                </button>
                <button
                  type="button"
                  (click)="wrapSelection('<strong>', '</strong>')"
                  class="min-h-[36px] rounded-lg border border-[var(--border-strong)] px-2.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                >
                  Negrito
                </button>
                <button
                  type="button"
                  (click)="wrapSelection('<em>', '</em>')"
                  class="min-h-[36px] rounded-lg border border-[var(--border-strong)] px-2.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                >
                  Itálico
                </button>
                <button
                  type="button"
                  (click)="wrapSelection('<blockquote>', '</blockquote>')"
                  class="min-h-[36px] rounded-lg border border-[var(--border-strong)] px-2.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                >
                  Citação
                </button>
                <button
                  type="button"
                  (click)="wrapSelection('<mark>', '</mark>')"
                  class="min-h-[36px] rounded-lg border border-[var(--border-strong)] px-2.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                >
                  Destaque
                </button>
                <button
                  type="button"
                  (click)="wrapSelection('<ul><li>', '</li></ul>')"
                  class="min-h-[36px] rounded-lg border border-[var(--border-strong)] px-2.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                >
                  Lista
                </button>
              </div>

              <div>
                <label for="art-content" class="sr-only">Conteúdo do artigo</label>
                <textarea
                  #contentEditor
                  id="art-content"
                  name="content"
                  rows="12"
                  [ngModel]="form().content"
                  (ngModelChange)="patchForm('content', $event)"
                  placeholder="<p>Escreva o estudo aqui. Referências como Salmos 119:105 serão destacadas automaticamente...</p>"
                  class="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)]"
                ></textarea>
              </div>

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
            <section id="midia" class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <h2 class="text-base font-extrabold text-[var(--text-primary)]">
                Capa & Otimização WebP (Canvas)
              </h2>
              <p class="text-xs text-[var(--text-muted)]">
                Imagens são redimensionadas (máx. 1600×900) e convertidas para WebP no navegador antes do upload.
              </p>

              <div>
                <label
                  for="art-cover-file"
                  class="mb-1.5 block text-xs font-bold text-[var(--text-primary)]"
                >
                  Selecionar imagem para conversão WebP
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
                  URL da capa (Storage)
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
                  Preview Open Graph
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

            <!-- Preview Sanitizado -->
            <section class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <h2 class="text-base font-extrabold text-[var(--text-primary)]">
                Preview Sanitizado (ao vivo)
              </h2>
              <div class="max-h-96 overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                @if (form().content.trim()) {
                  <lmd-article-rich-text [content]="form().content" [fontSizeRem]="0.95" />
                } @else {
                  <p class="text-xs text-[var(--text-muted)]">
                    Digite no editor para visualizar o HTML sanitizado e referências bíblicas destacadas.
                  </p>
                }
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

            <section id="perigo" class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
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
        description="Esta ação remove o artigo permanentemente do Firestore."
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
  private readonly toast = inject(ToastService);
  private readonly convertToWebp = inject(IMAGE_WEBP_CONVERTER);
  private readonly contentEditor = viewChild<ElementRef<HTMLTextAreaElement>>('contentEditor');

  readonly pillars = ARTICLE_PILLARS;
  readonly pillarFilterSelectOptions: readonly LmdSelectOption[] = [
    { value: '', label: 'Todos os pilares' },
    ...ARTICLE_PILLARS.map((p) => ({ value: p.id, label: p.label })),
  ];
  readonly pillarFormSelectOptions: readonly LmdSelectOption[] = ARTICLE_PILLARS.map((p) => ({
    value: p.id,
    label: p.label,
  }));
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
    { id: 'pillar', header: 'Pilar', sortable: true, value: (a) => this.resolvePillarLabel(a.pillar) },
    { id: 'lesson', header: 'Lição', sortable: true, value: (a) => a.lesson_key ?? null, hideInCards: true },
    { id: 'status', header: 'Status', sortable: true, value: (a) => (a.is_active ? 'Publicado' : 'Rascunho') },
  ];
  readonly rowId = (article: ArticleSummary): string => article.id;
  readonly selectedIds = signal<readonly string[]>([]);
  readonly sort = signal<SortState | null>(null);
  readonly resetKey = computed(
    () => `${this.searchQuery()}|${this.pillarFilter()}|${this.statusFilter()}`,
  );
  readonly bulkResult = signal<BulkResult | null>(null);
  private lastBulkActive = true;
  private bulkBusy = false;

  readonly isAdmin = computed(() => this.adminApi.isAdmin());
  readonly mode = signal<'list' | 'form'>('list');
  readonly loadingArticle = signal(false);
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
  readonly pillarFilter = signal('');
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

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    const query = this.route.snapshot.queryParams;
    const isNewPath = this.route.snapshot.url.some((segment) => segment.path === 'new');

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
    this.listSubscription = this.adminApi
      .listArticles({
        q: this.searchQuery().trim() || undefined,
        pillar: this.pillarFilter() || undefined,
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

  setStatusFilter(filter: AdminPublishFilter): void {
    this.statusFilter.set(filter);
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
    this.form.set(createEmptyArticleForm());
    this.booksText.set('');
    this.tagsText.set('');
    this.highlightsInput.set('');
    this.lastWebpStats.set(null);
    this.savedSnapshot.set(this.currentSnapshot());
    this.mode.set('form');
  }

  openEditForm(id: string): void {
    this.form.set(createEmptyArticleForm());
    this.booksText.set('');
    this.tagsText.set('');
    this.highlightsInput.set('');
    this.lastWebpStats.set(null);
    this.savedSnapshot.set(this.currentSnapshot());
    this.loadingArticle.set(true);
    this.mode.set('form');
    this.adminApi.getArticle(id).pipe(finalize(() => this.loadingArticle.set(false))).subscribe({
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
          series_id: detail.series_id ?? '',
          lesson_key: detail.lesson_key ?? '',
          highlights: [...(detail.highlights ?? [])],
          is_active: detail.is_active,
        });
        this.booksText.set((detail.books ?? []).join(', '));
        this.tagsText.set(detail.tags.join(', '));
        this.lastWebpStats.set(null);
        this.savedSnapshot.set(this.currentSnapshot());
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
    this.mode.set('list');
    this.loadArticles();
  }

  wrapSelection(prefix: string, suffix: string): void {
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
  }

  /** Enter em campos de uma linha não deve enviar o formulário inteiro. */
  blockImplicitSubmit(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLButtonElement) {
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
      books: splitCsvField(this.booksText()),
      series_id: current.series_id.trim() || null,
      lesson_key: current.lesson_key.trim() || null,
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
    this.adminApi.toggleArticleStatus(article.id, !article.is_active).subscribe({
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

  formatKilobytes(bytes: number): string {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
}
