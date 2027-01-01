import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  HostListener,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, firstValueFrom, skip, Subscription } from 'rxjs';
import { BundleResource, BundleSummary } from '../../core/services/bundle.service';
import { VideoItem } from '../../core/services/video.service';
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
  AdminBundleUpsertPayload,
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

interface BundleFormState {
  id: string | null;
  title: string;
  description: string;
  lesson_key: string;
  vertical: Vertical;
  year: number | null;
  quarter: number | null;
  week_number: number | null;
  author: string;
  video_id: string;
  thumbnail_url: string;
  zip_url: string;
  article_content: string;
  resource_types: string[];
  resources: BundleResource[];
  is_active: boolean;
}

function createEmptyBundleForm(): BundleFormState {
  return {
    id: null,
    title: '',
    description: '',
    lesson_key: '',
    vertical: DEFAULT_VERTICAL,
    year: new Date().getFullYear(),
    quarter: null,
    week_number: null,
    author: 'Equipe Lamed',
    video_id: '',
    thumbnail_url: '',
    zip_url: '',
    article_content: '',
    resource_types: [],
    resources: [],
    is_active: false,
  };
}

const LESSON_KEY_REGEX = /^\d{4}-Q[1-4]-L\d{2}$/;

function extractYoutubeVideoId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      return url.pathname.replace(/^\/+/, '').split('/')[0] ?? trimmed;
    }
    if (host.endsWith('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v) return v;
      const segments = url.pathname.split('/').filter(Boolean);
      if (segments.length >= 2 && ['shorts', 'embed', 'live'].includes(segments[0])) {
        return segments[1];
      }
    }
  } catch {
    // Valor já é um ID direto do YouTube.
  }
  return trimmed;
}

@Component({
  selector: 'lmd-admin-bundles',
  standalone: true,
  imports: [
    LmdPageHeaderComponent,
    FormsModule,
    LmdSelectComponent,
    LmdStatusPillComponent,
    PillButtonComponent,
    SearchBarComponent,
    ModalComponent,
    LmdDataTableComponent,
    LmdFormLayoutComponent,
    LmdCellDirective,
    LmdRowActionsDirective,
    LmdBulkDirective,
    LmdIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <lmd-page-header
        eyebrow="Gestão de Materiais Extras"
        [title]="mode() === 'list' ? 'Materiais da Semana' : loadingBundle() ? 'Carregando material…' : form().id ? 'Editar Material' : 'Novo Material'"
      >
        <div actions class="flex flex-wrap items-center gap-2.5">
          @if (mode() === 'list') {
            <lmd-pill-button variant="amber" size="md" (clicked)="openCreateForm()">
              Novo Material / Pasta do Drive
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
          aria-label="Filtros de materiais"
          class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <div class="w-full max-w-md">
            <lmd-search-bar
              label="Buscar materiais"
              placeholder="Buscar por título ou código da lição (ex.: 2026-Q4-L10)..."
              [(value)]="searchQuery"
              (searchChange)="onSearchChange($event)"
            />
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
          [rows]="visibleBundles()"
          [columns]="columns"
          [rowId]="rowId"
          [groupBy]="groupBy"
          [state]="viewState()"
          [selectable]="true"
          [resetKey]="resetKey()"
          [(selectedIds)]="selectedIds"
          [(sort)]="sort"
          emptyTitle="Nenhum material encontrado"
          emptyDescription="Importe uma pasta semanal do Google Drive ou ajuste os filtros de busca."
          emptyActionLabel="Importar Pasta do Drive"
          (emptyAction)="openCreateForm()"
          (retry)="loadBundles()"
        >
          <ng-template lmdCell="title" let-bundle>
            <p class="font-extrabold text-[var(--text-primary)]">{{ bundle.title }}</p>
            <div class="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span class="tabular-nums">{{ bundle.lesson_key || 'Sem código de lição' }}</span>
              @if (bundle.video_id) {
                <a
                  [href]="'https://www.youtube.com/watch?v=' + bundle.video_id"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface-warm)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand-accent)] hover:underline"
                >
                  Vídeo: {{ bundle.video_id }} ↗
                </a>
              } @else {
                <span class="text-[11px] opacity-75">· Sem vídeo</span>
              }
            </div>
          </ng-template>

          <ng-template lmdCell="vertical" let-bundle>
            <span
              class="inline-flex rounded-full border bg-[var(--bg-surface-warm)] px-2.5 py-0.5 text-[11px] font-bold"
              [class.border-[var(--border-strong)]]="bundle.vertical === 'exploradores'"
              [class.text-[var(--text-primary)]]="bundle.vertical === 'exploradores'"
              [class.border-[var(--border-subtle)]]="bundle.vertical !== 'exploradores'"
              [class.text-[var(--text-muted)]]="bundle.vertical !== 'exploradores'"
            >
              {{ resolveVerticalLabel(bundle.vertical) }}
            </span>
          </ng-template>

          <ng-template lmdCell="status" let-bundle>
            <button
              type="button"
              [disabled]="togglingId() === bundle.id"
              [attr.aria-label]="(bundle.is_active ? 'Mover para rascunho: ' : 'Ativar material: ') + bundle.title"
              (click)="onToggleStatus(bundle)"
              class="inline-flex min-h-[44px] items-center rounded-full px-1 transition-opacity hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)] disabled:opacity-50"
            >
              <lmd-status-pill [tone]="bundle.is_active ? 'success' : 'neutral'">
                {{ bundle.is_active ? 'Ativo' : 'Rascunho' }}
              </lmd-status-pill>
            </button>
          </ng-template>

          <ng-template lmdCell="zip" let-bundle>
            <lmd-status-pill [tone]="bundle.zip_url ? 'success' : 'neutral'">
              {{ bundle.zip_url ? 'ZIP Pronto' : 'Sem ZIP' }}
            </lmd-status-pill>
          </ng-template>

          <ng-template lmdCell="resources" let-bundle>
            <span class="tabular-nums font-bold text-[var(--text-primary)]">{{ bundle.resource_types.length }}</span>
          </ng-template>

          <ng-template lmdCell="updated" let-bundle>
            <span class="tabular-nums text-xs text-[var(--text-muted)]">{{ formatUpdated(bundle.updated_at) }}</span>
          </ng-template>

          <ng-template lmdRowActions let-bundle>
            <div class="flex justify-end gap-1">
              <button
                type="button"
                [attr.aria-label]="'Regenerar .ZIP de ' + bundle.title"
                [disabled]="regeneratingId() === bundle.id"
                (click)="onRegenerateZip(bundle)"
                class="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)] disabled:opacity-50"
              >
                <lmd-icon name="refresh" [size]="18" />
              </button>
              <button
                type="button"
                [attr.aria-label]="'Editar material ' + bundle.title"
                (click)="openEditForm(bundle.id)"
                class="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]"
              >
                <lmd-icon name="edit" [size]="18" />
              </button>
              @if (isAdmin()) {
                <button
                  type="button"
                  [attr.aria-label]="'Excluir material ' + bundle.title"
                  (click)="openDeleteModal(bundle)"
                  class="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]"
                >
                  <lmd-icon name="trash" [size]="18" />
                </button>
              }
            </div>
          </ng-template>

          <ng-template lmdBulk let-ids>
            <lmd-pill-button variant="amber" size="sm" (clicked)="bulkSetActive(true, ids)">
              Ativar ({{ ids.length }})
            </lmd-pill-button>
            <lmd-pill-button variant="inverse" size="sm" (clicked)="bulkSetActive(false, ids)">
              Desativar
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
        <!-- Pasta Mágica do Google Drive -->
        <details
          [open]="!form().id"
          class="rounded-[var(--card-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] p-5 shadow-[var(--shadow-card)]"
        >
          <summary class="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                Importação Automática
              </p>
              <h2 id="drive-magic-title" class="mt-0.5 text-lg font-extrabold text-[var(--text-primary)]">
                Pasta Mágica do Google Drive
              </h2>
            </div>

            <div class="flex items-center gap-2">
              @if (driveZipStatus()) {
                <lmd-status-pill
                  [tone]="driveZipStatus() === 'ready' ? 'success' : driveZipStatus() === 'error' ? 'danger' : 'warning'"
                >
                  @switch (driveZipStatus()) {
                    @case ('ready') { ZIP Pronto no Storage }
                    @case ('pending') { Processando .ZIP }
                    @case ('error') { Falha no .ZIP }
                  }
                </lmd-status-pill>
              }
              <lmd-icon name="chevron-down" [size]="18" />
            </div>
          </summary>

          <p class="mt-2 text-sm text-[var(--text-body)]">
            Cole a URL ou o ID da pasta semanal do NotebookLM. O sistema classifica os arquivos,
            otimiza infográficos em WebP e gera um único .ZIP (máx. 80 MB, sem .mp4).
          </p>

          <div class="mt-4 grid gap-3 md:grid-cols-12">
            <div class="md:col-span-5">
              <label for="drive-folder-url" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                URL ou ID da pasta do Drive
              </label>
              <input
                id="drive-folder-url"
                type="text"
                [ngModel]="driveFolderInput()"
                (ngModelChange)="driveFolderInput.set($event)"
                placeholder="https://drive.google.com/drive/folders/..."
                class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div class="md:col-span-2">
              <label for="drive-lesson-key" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                Código da lição
              </label>
              <input
                id="drive-lesson-key"
                type="text"
                [ngModel]="driveLessonKeyInput()"
                (ngModelChange)="driveLessonKeyInput.set($event)"
                placeholder="2026-Q4-L10"
                class="tabular-nums min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div class="md:col-span-2">
              <label for="drive-vertical" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                Público / Vertical
              </label>
              <lmd-select
                controlId="drive-vertical"
                label="Público / Vertical"
                [options]="verticalSelectOptions"
                [ngModel]="driveVertical()"
                (ngModelChange)="driveVertical.set($event)"
              />
            </div>

            <div class="flex items-end md:col-span-3">
              <lmd-pill-button
                variant="amber"
                size="md"
                [fullWidth]="true"
                [loading]="importingDrive()"
                (clicked)="onImportDriveFolder()"
              >
                Importar Pasta do Drive
              </lmd-pill-button>
            </div>
          </div>

          @if (driveZipSizeBytes() !== null || driveZipUrl()) {
            <div class="mt-3 flex flex-wrap items-center gap-4 rounded-xl bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs">
              @if (driveZipSizeBytes() !== null) {
                <span class="tabular-nums font-bold text-[var(--text-primary)]">
                  Tamanho do .ZIP: {{ formatMegabytes(driveZipSizeBytes()!) }}
                </span>
              }
              @if (driveZipUrl()) {
                <span class="truncate font-semibold text-[var(--text-muted)]">
                  Arquivo: {{ driveZipUrl() }}
                </span>
              }
            </div>
          }

          @if (driveWarnings().length > 0) {
            <ul class="mt-3 space-y-1 rounded-xl border border-[var(--status-warning)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-primary)]">
              @for (warning of driveWarnings(); track warning) {
                <li>• {{ warning }}</li>
              }
            </ul>
          }
        </details>

        <!-- Formulário do Material -->
        <form
          (ngSubmit)="onSaveBundle()"
          (keydown.enter)="blockImplicitSubmit($event)"
          [attr.aria-busy]="loadingBundle()"
          class="space-y-6"
        >
          <lmd-form-layout [sections]="formSections">
            <div class="space-y-5">
            <section id="dados" class="scroll-mt-20 space-y-5 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <h2 class="text-lg font-extrabold text-[var(--text-primary)]">Dados do Material</h2>
              <div class="grid gap-4 md:grid-cols-3">
                <div>
                  <label for="bundle-title" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Título do Material *
                  </label>
                  <input
                    id="bundle-title"
                    name="title"
                    type="text"
                    required
                    [ngModel]="form().title"
                    (ngModelChange)="patchForm('title', $event)"
                    class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label for="bundle-lesson-key" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Código da lição (AAAA-Q#-L##)
                  </label>
                  <input
                    id="bundle-lesson-key"
                    name="lesson_key"
                    type="text"
                    [ngModel]="form().lesson_key"
                    (ngModelChange)="patchForm('lesson_key', $event)"
                    placeholder="2026-Q4-L10"
                    class="tabular-nums min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label for="bundle-vertical" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Público / Vertical *
                  </label>
                  <lmd-select
                    controlId="bundle-vertical"
                    name="vertical"
                    label="Público / Vertical"
                    [options]="verticalSelectOptions"
                    [ngModel]="form().vertical"
                    (ngModelChange)="patchForm('vertical', $event)"
                  />
                </div>
              </div>

              <div>
                <label for="bundle-desc" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                  Descrição *
                </label>
                <textarea
                  id="bundle-desc"
                  name="description"
                  rows="3"
                  required
                  [ngModel]="form().description"
                  (ngModelChange)="patchForm('description', $event)"
                  class="w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3 text-sm text-[var(--text-primary)]"
                ></textarea>
              </div>

              <div class="grid gap-3 sm:grid-cols-3">
                <div>
                  <label for="bundle-year" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Ano
                  </label>
                  <input
                    id="bundle-year"
                    name="year"
                    type="number"
                    [ngModel]="form().year"
                    (ngModelChange)="patchForm('year', $event)"
                    class="tabular-nums h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label for="bundle-quarter" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Trimestre (1-4)
                  </label>
                  <input
                    id="bundle-quarter"
                    name="quarter"
                    type="number"
                    min="1"
                    max="4"
                    [ngModel]="form().quarter"
                    (ngModelChange)="patchForm('quarter', $event)"
                    class="tabular-nums h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label for="bundle-week" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Semana (1-14)
                  </label>
                  <input
                    id="bundle-week"
                    name="week_number"
                    type="number"
                    min="1"
                    max="14"
                    [ngModel]="form().week_number"
                    (ngModelChange)="patchForm('week_number', $event)"
                    class="tabular-nums h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div class="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-wine-tint)]/35 p-3.5 md:grid-cols-2">
                <div>
                  <label for="bundle-video-select" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Vincular aula sincronizada do YouTube
                  </label>
                  <lmd-select
                    controlId="bundle-video-select"
                    label="Selecionar vídeo da aula"
                    placeholder="Escolher aula sincronizada..."
                    [options]="videoSelectOptions()"
                    [value]="form().video_id"
                    (valueChange)="onSelectSyncedVideo($event)"
                  />
                </div>
                <div>
                  <label for="bundle-video" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    Ou informe URL / ID do YouTube
                  </label>
                  <input
                    id="bundle-video"
                    name="video_id"
                    type="text"
                    [ngModel]="form().video_id"
                    (ngModelChange)="patchVideoId($event)"
                    placeholder="https://www.youtube.com/watch?v=... ou ID"
                    class="h-10 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div class="grid gap-4 md:grid-cols-2">
                <div>
                  <label for="bundle-thumb" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    URL da capa (WebP)
                  </label>
                  <input
                    id="bundle-thumb"
                    name="thumbnail_url"
                    type="url"
                    [ngModel]="form().thumbnail_url"
                    (ngModelChange)="patchForm('thumbnail_url', $event)"
                    class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label for="bundle-zip" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                    URL do pacote .ZIP
                  </label>
                  <input
                    id="bundle-zip"
                    name="zip_url"
                    type="url"
                    [ngModel]="form().zip_url"
                    (ngModelChange)="patchForm('zip_url', $event)"
                    class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>
            </section>

            <section id="recursos" class="scroll-mt-20 space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-base font-extrabold text-[var(--text-primary)]">
                  Recursos do Kit ({{ form().resources.length }})
                </h2>
                <lmd-pill-button variant="ghost" size="sm" (clicked)="addResource()">
                  + Adicionar recurso
                </lmd-pill-button>
              </div>

              @for (res of form().resources; track $index; let idx = $index) {
                <div class="grid gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-3 sm:grid-cols-12">
                  <div class="sm:col-span-3">
                    <label [for]="'res-title-' + idx" class="mb-1 block text-[11px] font-bold text-[var(--text-muted)]">
                      Nome de exibição
                    </label>
                    <input
                      [id]="'res-title-' + idx"
                      type="text"
                      [ngModel]="res.title"
                      (ngModelChange)="updateResource(idx, 'title', $event)"
                      [ngModelOptions]="{ standalone: true }"
                      placeholder="Ex.: Guia de Estudo"
                      class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div class="sm:col-span-3">
                    <label [for]="'res-filename-' + idx" class="mb-1 block text-[11px] font-bold text-[var(--text-muted)]">
                      Nome do arquivo
                    </label>
                    <input
                      [id]="'res-filename-' + idx"
                      type="text"
                      [ngModel]="res.file_name ?? ''"
                      (ngModelChange)="updateResource(idx, 'file_name', $event)"
                      [ngModelOptions]="{ standalone: true }"
                      placeholder="Ex.: guia-licao-10.pdf"
                      class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div class="sm:col-span-2">
                    <label [for]="'res-type-' + idx" class="mb-1 block text-[11px] font-bold text-[var(--text-muted)]">
                      Tipo
                    </label>
                    <lmd-select
                      [controlId]="'res-type-' + idx"
                      label="Tipo do recurso"
                      [options]="resourceTypeSelectOptions"
                      [ngModel]="res.type"
                      (ngModelChange)="updateResource(idx, 'type', $event)"
                      [ngModelOptions]="{ standalone: true }"
                    />
                  </div>
                  <div class="sm:col-span-3">
                    <label [for]="'res-url-' + idx" class="mb-1 block text-[11px] font-bold text-[var(--text-muted)]">
                      URL do recurso
                    </label>
                    <input
                      [id]="'res-url-' + idx"
                      type="url"
                      [ngModel]="res.url"
                      (ngModelChange)="updateResource(idx, 'url', $event)"
                      [ngModelOptions]="{ standalone: true }"
                      placeholder="https://..."
                      class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div class="flex items-end justify-end sm:col-span-1">
                    <button
                      type="button"
                      aria-label="Remover recurso"
                      (click)="removeResource(idx)"
                      class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-control)] text-xs font-bold text-[var(--status-danger)] hover:bg-[var(--bg-surface-warm)]"
                    >
                      <lmd-icon name="close" [size]="16" />
                    </button>
                  </div>
                </div>
              }
            </section>

            <section id="perigo" class="scroll-mt-20 space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
              <h2 class="text-base font-extrabold text-[var(--text-primary)]">Zona de perigo</h2>
              @if (isAdmin() && form().id) {
                <p class="text-xs text-[var(--text-muted)]">
                  A exclusão é permanente. Você precisará digitar EXCLUIR para confirmar.
                </p>
                <div>
                  <lmd-pill-button variant="wine" size="md" (clicked)="openDeleteFromForm()">
                    Excluir material
                  </lmd-pill-button>
                </div>
              } @else if (isAdmin()) {
                <p class="text-xs text-[var(--text-muted)]">A exclusão fica disponível após salvar o material.</p>
              } @else {
                <p class="text-xs text-[var(--text-muted)]">Apenas administradores podem excluir materiais.</p>
              }
            </section>
            </div>

            <div aside class="space-y-4">
              <section class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="text-sm font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">Publicação</h2>
                  <lmd-status-pill [tone]="form().is_active ? 'success' : 'neutral'">
                    {{ form().is_active ? 'Ativo' : 'Rascunho' }}
                  </lmd-status-pill>
                </div>
                <label class="inline-flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm font-bold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    name="is_active"
                    [ngModel]="form().is_active"
                    (ngModelChange)="patchForm('is_active', $event)"
                    class="h-4 w-4 accent-[var(--brand-action)]"
                  />
                  Publicar imediatamente no catálogo
                </label>
                <div class="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                  <div class="rounded-lg bg-[var(--bg-canvas)] px-2.5 py-2">
                    <p class="text-[11px] text-[var(--text-muted)]">Recursos</p>
                    <p class="tabular-nums font-extrabold text-[var(--text-primary)]">{{ form().resources.length }} item(ns)</p>
                  </div>
                  <div class="rounded-lg bg-[var(--bg-canvas)] px-2.5 py-2">
                    <p class="text-[11px] text-[var(--text-muted)]">Pacote .ZIP</p>
                    <p class="font-extrabold" [class.text-[var(--status-success)]]="!!form().zip_url" [class.text-[var(--text-muted)]]="!form().zip_url">
                      {{ form().zip_url ? 'Pronto' : 'Pendente' }}
                    </p>
                  </div>
                </div>
                @if (form().id) {
                  <lmd-pill-button
                    type="button"
                    variant="ghost"
                    size="sm"
                    [fullWidth]="true"
                    [loading]="regeneratingId() === form().id"
                    [disabled]="form().resources.length === 0"
                    (clicked)="onRegenerateZipFromForm()"
                  >
                    Regerar .ZIP dos recursos
                  </lmd-pill-button>
                }
              </section>

              <section class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="text-sm font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">Vídeo Vinculado</h2>
                  @if (form().video_id) {
                    <span class="rounded-full bg-[var(--accent-success-tint)] px-2 py-0.5 text-[11px] font-bold text-[var(--status-success)]">Vinculado</span>
                  } @else {
                    <span class="rounded-full bg-[var(--accent-amber-tint)] px-2 py-0.5 text-[11px] font-bold text-[var(--status-warning)]">Sem vídeo</span>
                  }
                </div>
                @if (form().video_id; as vid) {
                  <div class="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                    <img
                      [src]="'https://i.ytimg.com/vi/' + vid + '/hqdefault.jpg'"
                      [alt]="linkedVideo()?.title || 'Miniatura do vídeo no YouTube'"
                      class="aspect-video w-full object-cover"
                    />
                    <div class="space-y-1 p-2.5">
                      @if (linkedVideo(); as v) {
                        <p class="line-clamp-2 text-xs font-extrabold text-[var(--text-primary)]">{{ v.title }}</p>
                      }
                      <a
                        [href]="'https://www.youtube.com/watch?v=' + vid"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[var(--brand-accent)] hover:underline"
                      >
                        youtube.com/watch?v={{ vid }} ↗
                      </a>
                    </div>
                  </div>
                } @else {
                  <p class="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-muted)]">
                    Selecione uma aula sincronizada ou cole a URL do YouTube para vincular este material ao vídeo.
                  </p>
                }
              </section>

              @if (form().thumbnail_url; as thumb) {
                <section class="space-y-2 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
                  <div class="flex items-center justify-between gap-2">
                    <h2 class="text-sm font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">Capa do Material</h2>
                    @if (form().video_id && thumb !== youtubeThumbnailUrl()) {
                      <button
                        type="button"
                        (click)="useYoutubeThumbnail()"
                        class="text-[11px] font-bold text-[var(--brand-accent)] hover:underline"
                      >
                        Usar capa do YouTube
                      </button>
                    }
                  </div>
                  <img
                    [src]="thumb"
                    [alt]="form().title || 'Capa do material'"
                    class="aspect-video w-full rounded-xl border border-[var(--border-subtle)] object-cover"
                  />
                </section>
              }
            </div>

            <div actions class="flex items-center justify-end gap-2.5">
              <lmd-pill-button variant="ghost" size="md" (clicked)="requestBackToList()">
                Cancelar
              </lmd-pill-button>
              <lmd-pill-button type="submit" variant="amber" size="md" [loading]="saving() || loadingBundle()">
                Salvar Material
              </lmd-pill-button>
            </div>
          </lmd-form-layout>
        </form>
      }

      <!-- Modal Seguro de Exclusão (admin) -->
      <lmd-modal
        [(open)]="deleteModalOpen"
        title="Confirmar exclusão permanente"
        description="Esta ação remove o material permanentemente e não pode ser desfeita."
        size="sm"
      >
        @if (bundleToDelete(); as target) {
          <div class="space-y-4">
            <p class="rounded-xl bg-[var(--bg-surface-warm)] p-3 text-sm font-bold text-[var(--text-primary)]">
              {{ target.title }}
            </p>
            <div>
              <label for="confirm-delete-bundle" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                Digite <span class="font-extrabold text-[var(--status-danger)]">EXCLUIR</span> para confirmar
              </label>
              <input
                id="confirm-delete-bundle"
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
export class AdminBundlesComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  readonly statusFilters = computed(() => {
    const items = this.bundles();
    return [
      { id: 'all' as AdminPublishFilter, label: 'Todos', count: items.length },
      { id: 'active' as AdminPublishFilter, label: 'Ativos', count: items.filter((b) => b.is_active).length },
      { id: 'draft' as AdminPublishFilter, label: 'Rascunhos', count: items.filter((b) => !b.is_active).length },
    ];
  });

  readonly visibleBundles = computed(() => {
    const items = this.bundles();
    const filter = this.statusFilter();
    if (filter === 'active') return items.filter((b) => b.is_active);
    if (filter === 'draft') return items.filter((b) => !b.is_active);
    return items;
  });

  readonly formSections: readonly FormSection[] = [
    { id: 'dados', label: 'Dados do material' },
    { id: 'recursos', label: 'Recursos do kit' },
    { id: 'perigo', label: 'Zona de perigo' },
  ];
  readonly verticalFilters = VERTICAL_FILTER_OPTIONS;
  readonly verticalSelectOptions = VERTICAL_SELECT_OPTIONS;
  readonly columns: readonly DataColumn<BundleSummary>[] = [
    { id: 'title', header: 'Material / Lição', sortable: true, value: (b) => b.title },
    { id: 'vertical', header: 'Público', sortable: true, value: (b) => getVerticalLabel(b.vertical) },
    { id: 'status', header: 'Status', sortable: true, value: (b) => (b.is_active ? 'Ativo' : 'Rascunho') },
    { id: 'zip', header: 'Pacote .ZIP', sortable: true, value: (b) => (b.zip_url ? 'ZIP Pronto' : 'Sem ZIP') },
    { id: 'resources', header: 'Recursos', sortable: true, align: 'end', value: (b) => b.resource_types.length },
    { id: 'updated', header: 'Atualizado', sortable: true, hideInCards: true, value: (b) => b.updated_at ?? null },
  ];
  readonly rowId = (bundle: BundleSummary): string => bundle.id;
  readonly groupBy = (bundle: BundleSummary): string =>
    bundle.year && bundle.quarter ? `${bundle.year} · T${bundle.quarter}` : 'Sem trimestre';
  readonly selectedIds = signal<readonly string[]>([]);
  readonly sort = signal<SortState | null>(null);
  readonly resetKey = computed(
    () => `${this.searchQuery()}|${this.verticalFilter()}|${this.statusFilter()}`,
  );
  readonly bulkResult = signal<BulkResult | null>(null);
  private lastBulkActive = true;
  private bulkBusy = false;

  readonly isAdmin = computed(() => this.adminApi.isAdmin());
  readonly mode = signal<'list' | 'form'>('list');
  readonly loadingBundle = signal(false);
  readonly togglingId = signal<string | null>(null);
  private readonly savedSnapshot = signal('');
  private readonly currentSnapshot = computed(() => JSON.stringify(this.form()));
  readonly hasUnsavedChanges = computed(
    () => this.mode() === 'form' && this.currentSnapshot() !== this.savedSnapshot(),
  );
  readonly viewState = signal<ViewState>('loading');
  readonly resourceTypeSelectOptions: readonly LmdSelectOption[] = [
    { value: 'pdf', label: 'PDF' },
    { value: 'slides', label: 'Slides' },
    { value: 'infografico', label: 'Infográfico' },
    { value: 'audio', label: 'Áudio' },
    { value: 'video', label: 'Vídeo' },
    { value: 'mapa_mental', label: 'Mapa Mental' },
    { value: 'guia', label: 'Guia' },
  ];

  readonly bundles = signal<readonly BundleSummary[]>([]);
  readonly searchQuery = signal('');
  private listSubscription?: Subscription;
  private detailSubscription?: Subscription;
  readonly verticalFilter = signal<AdminVerticalFilter>('all');
  readonly statusFilter = signal<AdminPublishFilter>('all');

  readonly form = signal<BundleFormState>(createEmptyBundleForm());
  readonly saving = signal(false);
  readonly regeneratingId = signal<string | null>(null);

  readonly driveFolderInput = signal('');
  readonly driveLessonKeyInput = signal('');
  readonly driveVertical = signal<Vertical>(DEFAULT_VERTICAL);
  readonly importingDrive = signal(false);
  readonly driveZipStatus = signal<'ready' | 'pending' | 'error' | null>(null);
  readonly driveZipSizeBytes = signal<number | null>(null);
  readonly driveZipUrl = signal<string | null>(null);
  readonly driveWarnings = signal<readonly string[]>([]);

  readonly deleteModalOpen = signal(false);
  readonly bundleToDelete = signal<Pick<BundleSummary, 'id' | 'title'> | null>(null);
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
        if (params.get('action') === 'new' || params.get('importDrive') === '1') {
          this.openCreateForm();
        }
      });

    if (idParam && idParam !== 'new') {
      this.openEditForm(idParam);
      return;
    }

    if (isNewPath || query['action'] === 'new' || query['importDrive'] === '1') {
      this.openCreateForm();
      return;
    }

    this.loadBundles();
  }

  loadBundles(): void {
    this.viewState.set('loading');
    this.listSubscription?.unsubscribe();
    const vertical = this.verticalFilter();
    this.listSubscription = this.adminApi
      .listBundles({
        q: this.searchQuery().trim() || undefined,
        vertical: vertical === 'all' ? undefined : vertical,
        status: 'all',
        limit: 200,
      })
      .subscribe({
        next: (res) => {
          this.bundles.set(res.items);
          this.viewState.set(res.items.length === 0 ? 'empty' : 'success');
        },
        error: () => {
          this.viewState.set('error');
        },
      });
  }

  onSearchChange(term: string): void {
    this.searchQuery.set(term);
    this.loadBundles();
  }

  setStatusFilter(filter: AdminPublishFilter): void {
    this.statusFilter.set(filter);
  }

  setVerticalFilter(filter: AdminVerticalFilter): void {
    this.verticalFilter.set(filter);
    this.loadBundles();
  }

  resolveVerticalLabel(vertical?: Vertical | null): string {
    return getVerticalLabel(vertical);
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
        firstValueFrom(this.adminApi.toggleBundleStatus(id, isActive)),
      );
      const okIds = new Set(result.ok);
      this.bundles.update((items) =>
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

  readonly syncedVideos = signal<readonly VideoItem[]>([]);
  readonly videoSelectOptions = computed<readonly LmdSelectOption[]>(() => [
    { value: '', label: 'Sem vínculo selecionado' },
    ...this.syncedVideos().map((v) => ({
      value: v.id,
      label: v.lesson_key ? `${v.lesson_key} · ${v.title}` : v.title,
    })),
  ]);
  readonly linkedVideo = computed<VideoItem | null>(() => {
    const vid = this.form().video_id;
    if (!vid) return null;
    return this.syncedVideos().find((v) => v.id === vid) ?? null;
  });

  private ensureSyncedVideosLoaded(): void {
    if (this.syncedVideos().length > 0 || typeof this.adminApi.listVideos !== 'function') {
      return;
    }
    this.adminApi
      .listVideos({ is_short: false, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.syncedVideos.set(res.items ?? []),
        error: () => undefined,
      });
  }

  openCreateForm(): void {
    this.detailSubscription?.unsubscribe();
    this.loadingBundle.set(false);
    this.form.set(createEmptyBundleForm());
    this.driveVertical.set(DEFAULT_VERTICAL);
    this.driveZipStatus.set(null);
    this.driveZipSizeBytes.set(null);
    this.driveZipUrl.set(null);
    this.driveWarnings.set([]);
    this.savedSnapshot.set(this.currentSnapshot());
    this.mode.set('form');
    this.ensureSyncedVideosLoaded();
    this.syncUrl(['/admin/bundles/new']);
  }

  openEditForm(id: string): void {
    this.detailSubscription?.unsubscribe();
    this.form.set(createEmptyBundleForm());
    this.driveVertical.set(DEFAULT_VERTICAL);
    this.driveZipStatus.set(null);
    this.driveZipSizeBytes.set(null);
    this.driveZipUrl.set(null);
    this.driveWarnings.set([]);
    this.savedSnapshot.set(this.currentSnapshot());
    this.loadingBundle.set(true);
    this.mode.set('form');
    this.ensureSyncedVideosLoaded();
    this.syncUrl(['/admin/bundles', id]);
    this.detailSubscription = this.adminApi
      .getBundle(id)
      .pipe(finalize(() => this.loadingBundle.set(false)))
      .subscribe({
        next: (detail) => {
          const resolvedVertical = resolveVertical(detail.vertical);
          this.driveVertical.set(resolvedVertical);
          this.form.set({
            id: detail.id,
            title: detail.title,
            description: detail.description,
            lesson_key: detail.lesson_key ?? '',
            vertical: resolvedVertical,
            year: detail.year ?? null,
            quarter: detail.quarter ?? null,
            week_number: detail.week_number ?? null,
            author: detail.author ?? 'Equipe Lamed',
            video_id: detail.video_id ?? '',
            thumbnail_url: detail.thumbnail_url ?? '',
            zip_url: detail.zip_url ?? '',
            article_content: detail.article_content ?? '',
            resource_types: [...detail.resource_types],
            resources: [...detail.resources],
            is_active: detail.is_active,
          });
          this.driveZipUrl.set(detail.zip_url ?? null);
          this.driveZipStatus.set(detail.zip_url ? 'ready' : null);
          this.savedSnapshot.set(this.currentSnapshot());
        },
        error: () => {
          this.toast.danger('Não foi possível carregar o material selecionado.', { durationMs: 0 });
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
    this.loadingBundle.set(false);
    this.mode.set('list');
    this.syncUrl(['/admin/bundles']);
    this.loadBundles();
  }

  private syncUrl(commands: readonly string[]): void {
    const target = commands.join('/');
    if (this.router.url.split('?')[0] === target) {
      return;
    }
    void this.router.navigate([...commands], { replaceUrl: true }).catch(() => undefined);
  }

  /** Enter em campos de uma linha não deve enviar o formulário inteiro. */
  blockImplicitSubmit(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLButtonElement) {
      return;
    }
    event.preventDefault();
  }

  onImportDriveFolder(): void {
    const folderInput = this.driveFolderInput().trim();
    const lessonKey = this.driveLessonKeyInput().trim();
    if (!folderInput) {
      this.toast.warning('Informe a URL ou ID da pasta do Google Drive.');
      return;
    }
    if (!lessonKey) {
      this.toast.warning('Informe o código da lição (ex.: 2026-Q4-L10).');
      return;
    }
    if (!LESSON_KEY_REGEX.test(lessonKey)) {
      this.toast.warning('Formato inválido para o código da lição. Use YYYY-Q#-L## (ex.: 2026-Q4-L10).');
      return;
    }

    const selectedVertical = this.driveVertical();
    this.importingDrive.set(true);
    this.adminApi
      .importDriveFolder({
        folder_id_or_url: folderInput,
        lesson_key: lessonKey,
        vertical: selectedVertical,
      })
      .pipe(finalize(() => this.importingDrive.set(false)))
      .subscribe({
        next: (res) => {
          const d = res?.draft;
          if (!d) {
            this.driveZipStatus.set('error');
            this.toast.danger('Resposta inválida ao importar pasta do Drive.', { durationMs: 0 });
            return;
          }
          this.driveZipStatus.set(d.zip_status ?? (d.zip_url ? 'ready' : 'pending'));
          this.driveZipSizeBytes.set(d.zip_size_bytes ?? null);
          this.driveZipUrl.set(d.zip_url ?? null);
          this.driveWarnings.set(res.warnings ?? []);

          const wasActiveEdit = Boolean(this.form().id && this.form().is_active);
          this.form.update((prev) => ({
            ...prev,
            title: prev.title.trim() ? prev.title : d.title || prev.title,
            description: prev.description.trim()
              ? prev.description
              : d.description || prev.description,
            lesson_key: d.lesson_key || prev.lesson_key,
            vertical: resolveVertical(d.vertical ?? selectedVertical),
            year: d.year ?? prev.year,
            quarter: d.quarter ?? prev.quarter,
            week_number: d.week_number ?? prev.week_number,
            author: d.author ?? prev.author,
            video_id: d.video_id ?? prev.video_id,
            thumbnail_url: prev.video_id
              ? prev.thumbnail_url || d.thumbnail_url || ''
              : d.thumbnail_url ?? prev.thumbnail_url,
            zip_url: d.zip_url ?? prev.zip_url,
            resource_types: [...(d.resource_types ?? [])],
            resources: [...(d.resources ?? [])],
            is_active: prev.id ? prev.is_active : false,
          }));
          this.toast.success(
            wasActiveEdit
              ? 'Pasta reimportada mantendo o material ativo. Revise os recursos e salve.'
              : 'Pasta importada em rascunho. Revise e salve o material.',
          );
        },
        error: () => {
          this.driveZipStatus.set('error');
          this.toast.danger('Falha ao importar pasta do Drive. Verifique permissões e limite de 80 MB.', { durationMs: 0 });
        },
      });
  }

  onSaveBundle(): void {
    const current = this.form();
    if (!current.title.trim() || !current.description.trim()) {
      this.toast.warning('Preencha título e descrição do material.');
      return;
    }
    const lessonKey = current.lesson_key.trim();
    if (lessonKey && !LESSON_KEY_REGEX.test(lessonKey)) {
      this.toast.warning('Formato inválido para o código da lição. Use YYYY-Q#-L## (ex.: 2026-Q4-L10).');
      return;
    }

    const derivedTypes = Array.from(
      new Set([
        ...current.resource_types,
        ...current.resources.map((r) => r.type).filter(Boolean),
      ]),
    );

    const payload: AdminBundleUpsertPayload = {
      title: current.title.trim(),
      description: current.description.trim(),
      lesson_key: current.lesson_key.trim() || null,
      vertical: current.vertical,
      year: current.year,
      quarter: current.quarter,
      week_number: current.week_number,
      author: current.author.trim() || null,
      video_id: extractYoutubeVideoId(current.video_id) || null,
      thumbnail_url: current.thumbnail_url.trim() || null,
      zip_url: current.zip_url.trim() || null,
      article_content: current.article_content.trim() || null,
      resource_types: derivedTypes,
      resources: current.resources
        .filter((r) => r.title.trim() && r.url.trim())
        .map((r) => ({ ...r, file_name: r.file_name?.trim() || null })),
      is_active: current.is_active,
    };

    this.saving.set(true);
    const request$ = current.id
      ? this.adminApi.updateBundle(current.id, payload)
      : this.adminApi.createBundle(payload);

    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.toast.success('Material salvo com sucesso.');
        this.backToList();
      },
      error: (err) => {
        const detail = err?.error?.detail;
        this.toast.danger(
          typeof detail === 'string' && detail.trim() ? detail : 'Erro ao salvar material.',
          { durationMs: 0 },
        );
      },
    });
  }

  onToggleStatus(bundle: BundleSummary): void {
    if (this.togglingId() === bundle.id) {
      return;
    }
    this.togglingId.set(bundle.id);
    this.adminApi
      .toggleBundleStatus(bundle.id, !bundle.is_active)
      .pipe(finalize(() => this.togglingId.set(null)))
      .subscribe({
        next: (updated) => {
          this.bundles.update((items) =>
            items.map((item) =>
              item.id === bundle.id ? { ...item, is_active: updated.is_active } : item,
            ),
          );
          this.toast.success(updated.is_active ? 'Material publicado.' : 'Material movido para rascunho.');
        },
        error: () => {
          this.toast.danger('Não foi possível alterar o status do material.', { durationMs: 0 });
        },
      });
  }

  onRegenerateZipFromForm(): void {
    const current = this.form();
    if (!current.id) {
      return;
    }
    if (this.hasUnsavedChanges()) {
      this.toast.warning('Salve as alterações do material antes de regerar o .ZIP.');
      return;
    }
    this.onRegenerateZip({
      id: current.id,
      title: current.title,
      description: current.description,
      lesson_key: current.lesson_key || null,
      vertical: current.vertical,
      year: current.year,
      quarter: current.quarter,
      week_number: current.week_number,
      author: current.author || '',
      video_id: current.video_id || null,
      thumbnail_url: current.thumbnail_url || null,
      zip_url: current.zip_url || null,
      resource_types: [...current.resource_types],
      resources_count: current.resources.length,
      published_at: '',
      is_active: current.is_active,
    });
  }

  onRegenerateZip(bundle: BundleSummary): void {
    if (this.regeneratingId() === bundle.id) {
      return;
    }
    this.regeneratingId.set(bundle.id);
    this.adminApi
      .regenerateBundleZip(bundle.id)
      .pipe(finalize(() => this.regeneratingId.set(null)))
      .subscribe({
        next: (updated) => {
          this.bundles.update((items) =>
            items.map((item) =>
              item.id === bundle.id ? { ...item, zip_url: updated.zip_url } : item,
            ),
          );
          if (this.form().id === bundle.id) {
            this.form.update((prev) => ({
              ...prev,
              zip_url: updated.zip_url ?? prev.zip_url,
            }));
            this.driveZipUrl.set(updated.zip_url ?? null);
            this.driveZipStatus.set(updated.zip_url ? 'ready' : 'pending');
            this.driveZipSizeBytes.set(null);
            this.driveWarnings.set([]);
            this.savedSnapshot.set(this.currentSnapshot());
          }
          this.toast.success('Arquivo .ZIP regenerado no Storage.');
        },
        error: (err: unknown) => {
          const detail = (err as { error?: { detail?: string } } | null)?.error?.detail;
          this.toast.danger(detail || 'Falha ao regenerar .ZIP.', { durationMs: 0 });
        },
      });
  }

  openDeleteFromForm(): void {
    const current = this.form();
    if (current.id) {
      this.openDeleteModal({ id: current.id, title: current.title });
    }
  }

  openDeleteModal(bundle: Pick<BundleSummary, 'id' | 'title'>): void {
    this.bundleToDelete.set(bundle);
    this.deleteConfirmationText.set('');
    this.deleteModalOpen.set(true);
  }

  confirmDelete(): void {
    const target = this.bundleToDelete();
    if (!target || !this.canConfirmDelete()) {
      return;
    }

    this.deleting.set(true);
    this.adminApi
      .deleteBundle(target.id)
      .pipe(finalize(() => this.deleting.set(false)))
      .subscribe({
        next: () => {
          this.deleteModalOpen.set(false);
          this.bundleToDelete.set(null);
          this.bundles.update((items) => items.filter((item) => item.id !== target.id));
          if (this.bundles().length === 0) {
            this.viewState.set('empty');
          }
          this.toast.success('Material excluído permanentemente.');
          if (this.mode() === 'form') {
            this.backToList();
          }
        },
        error: () => {
          this.toast.danger('Não foi possível excluir o material.', { durationMs: 0 });
        },
      });
  }

  patchForm<K extends keyof BundleFormState>(key: K, value: BundleFormState[K]): void {
    this.form.update((prev) => ({ ...prev, [key]: value }));
  }

  readonly youtubeThumbnailUrl = computed<string>(() => {
    const vid = this.form().video_id;
    return vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : '';
  });

  useYoutubeThumbnail(): void {
    const ytThumb = this.youtubeThumbnailUrl();
    if (ytThumb) {
      this.patchForm('thumbnail_url', ytThumb);
    }
  }

  private resolveThumbnailWithVideo(currentThumb: string, videoId: string): string {
    if (!videoId) {
      return currentThumb;
    }
    const ytThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    const isAutoOrEmpty =
      !currentThumb ||
      currentThumb.includes('/covers%2Fbundles%2F') ||
      currentThumb.includes('i.ytimg.com');
    return isAutoOrEmpty ? ytThumb : currentThumb;
  }

  patchVideoId(value: string): void {
    const id = extractYoutubeVideoId(value);
    this.form.update((prev) => ({
      ...prev,
      video_id: id,
      thumbnail_url: this.resolveThumbnailWithVideo(prev.thumbnail_url, id),
    }));
  }

  onSelectSyncedVideo(videoId: string): void {
    const id = extractYoutubeVideoId(videoId);
    const video = this.syncedVideos().find((v) => v.id === id);
    this.form.update((prev) => {
      let nextYear = prev.year;
      let nextQuarter = prev.quarter;
      let nextWeek = prev.week_number;
      const nextLessonKey = prev.lesson_key || video?.lesson_key || '';
      if (nextLessonKey && LESSON_KEY_REGEX.test(nextLessonKey)) {
        const [yStr, qStr, wStr] = nextLessonKey.split('-');
        nextYear = nextYear ?? Number(yStr);
        nextQuarter = nextQuarter ?? Number(qStr.slice(1));
        nextWeek = nextWeek ?? Number(wStr.slice(1));
      }
      return {
        ...prev,
        video_id: id,
        lesson_key: nextLessonKey,
        year: nextYear,
        quarter: nextQuarter,
        week_number: nextWeek,
        title: prev.title || video?.title || '',
        thumbnail_url: this.resolveThumbnailWithVideo(prev.thumbnail_url, id),
      };
    });
  }

  addResource(): void {
    this.form.update((prev) => ({
      ...prev,
      resources: [...prev.resources, { title: '', file_name: '', type: 'pdf', url: '' }],
    }));
  }

  updateResource(index: number, field: keyof BundleResource, value: string): void {
    this.form.update((prev) => ({
      ...prev,
      resources: prev.resources.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item,
      ),
    }));
  }

  removeResource(index: number): void {
    this.form.update((prev) => ({
      ...prev,
      resources: prev.resources.filter((_, idx) => idx !== index),
    }));
  }

  formatMegabytes(bytes: number): string {
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2).replace('.', ',')} MB`;
  }
}
