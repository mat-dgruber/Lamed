import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { finalize, firstValueFrom } from 'rxjs';
import { BundleResource, BundleSummary } from '../../core/services/bundle.service';
import {
  BulkResult,
  DataColumn,
  FormSection,
  LmdBulkDirective,
  LmdCellDirective,
  LmdDataTableComponent,
  LmdFormLayoutComponent,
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
  AdminBundleUpsertPayload,
  AdminPublishFilter,
} from '../admin-api.service';

interface BundleFormState {
  id: string | null;
  title: string;
  description: string;
  lesson_key: string;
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

@Component({
  selector: 'lmd-admin-bundles',
  standalone: true,
  imports: [
    FormsModule,
    LmdSelectComponent,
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
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
            Gestão de Materiais Extras
          </p>
          <h1 class="mt-1 text-2xl font-extrabold text-[var(--text-primary)] sm:text-3xl">
            {{ mode() === 'list' ? 'Bundles Semanais' : form().id ? 'Editar Bundle' : 'Novo Bundle' }}
          </h1>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          @if (mode() === 'list') {
            <lmd-pill-button variant="amber" size="md" (clicked)="openCreateForm()">
              Novo Bundle / Pasta do Drive
            </lmd-pill-button>
          } @else {
            <lmd-pill-button variant="ghost" size="sm" (clicked)="backToList()">
              Voltar para listagem
            </lmd-pill-button>
          }
        </div>
      </header>

      @if (mode() === 'list') {
        <section
          aria-label="Filtros de bundles"
          class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <div class="w-full max-w-md">
            <lmd-search-bar
              label="Buscar bundles"
              placeholder="Buscar por título ou lesson_key (ex.: 2026-Q4-L10)..."
              [(value)]="searchQuery"
              (searchChange)="onSearchChange($event)"
            />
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
          [rows]="visibleBundles()"
          [columns]="columns"
          [rowId]="rowId"
          [groupBy]="groupBy"
          [state]="viewState()"
          [selectable]="true"
          [resetKey]="resetKey()"
          [(selectedIds)]="selectedIds"
          [(sort)]="sort"
          emptyTitle="Nenhum bundle encontrado"
          emptyDescription="Importe uma pasta semanal do Google Drive ou ajuste os filtros de busca."
          emptyActionLabel="Importar Pasta do Drive"
          (emptyAction)="openCreateForm()"
          (retry)="loadBundles()"
        >
          <ng-template lmdCell="title" let-bundle>
            <p class="font-extrabold text-[var(--text-primary)]">{{ bundle.title }}</p>
            <p class="tabular-nums text-xs text-[var(--text-muted)]">{{ bundle.lesson_key || 'Sem lesson_key' }}</p>
          </ng-template>

          <ng-template lmdCell="status" let-bundle>
            <button
              type="button"
              (click)="onToggleStatus(bundle)"
              class="inline-flex min-h-[36px] items-center rounded-full border px-3 text-xs font-extrabold"
              [class.border-[var(--status-success)]]="bundle.is_active"
              [class.text-[var(--status-success)]]="bundle.is_active"
              [class.border-[var(--border-strong)]]="!bundle.is_active"
              [class.text-[var(--text-muted)]]="!bundle.is_active"
            >
              {{ bundle.is_active ? 'Ativo' : 'Rascunho' }}
            </button>
          </ng-template>

          <ng-template lmdCell="zip" let-bundle>
            @if (bundle.zip_url) {
              <span class="inline-flex items-center rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-1 text-xs font-bold text-[var(--status-success)]">ZIP Pronto</span>
            } @else {
              <span class="inline-flex items-center rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-1 text-xs font-bold text-[var(--text-muted)]">Sem ZIP</span>
            }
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
                [attr.aria-label]="'Editar bundle ' + bundle.title"
                (click)="openEditForm(bundle.id)"
                class="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]"
              >
                <lmd-icon name="edit" [size]="18" />
              </button>
              @if (isAdmin()) {
                <button
                  type="button"
                  [attr.aria-label]="'Excluir bundle ' + bundle.title"
                  (click)="openDeleteModal(bundle)"
                  class="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]"
                >
                  <lmd-icon name="trash" [size]="18" />
                </button>
              }
            </div>
          </ng-template>

          <ng-template lmdBulk let-ids>
            <lmd-pill-button variant="dark" size="sm" (clicked)="bulkSetActive(true, ids)">
              Ativar ({{ ids.length }})
            </lmd-pill-button>
            <lmd-pill-button variant="ghost" size="sm" (clicked)="bulkSetActive(false, ids)">
              Desativar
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
        <!-- Pasta Mágica do Google Drive -->
        <section
          aria-labelledby="drive-magic-title"
          class="rounded-[var(--card-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] p-5 shadow-[var(--shadow-card)]"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                Automação Editorial (Opção A)
              </p>
              <h2 id="drive-magic-title" class="mt-1 text-lg font-extrabold text-[var(--text-primary)]">
                Pasta Mágica do Google Drive
              </h2>
              <p class="mt-1 text-sm text-[var(--text-body)]">
                Cole a URL ou o ID da pasta semanal do NotebookLM. O backend classifica os arquivos,
                espelha infográficos em WebP e gera um único .ZIP (máx. 80 MB, sem .mp4) no Storage.
              </p>
            </div>

            @if (driveZipStatus()) {
              <span
                class="inline-flex items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-extrabold text-[var(--text-primary)]"
              >
                @switch (driveZipStatus()) {
                  @case ('ready') { ZIP Pronto no Storage }
                  @case ('pending') { Processando .ZIP }
                  @case ('error') { Falha no .ZIP }
                }
              </span>
            }
          </div>

          <div class="mt-4 grid gap-3 md:grid-cols-12">
            <div class="md:col-span-6">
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

            <div class="md:col-span-3">
              <label for="drive-lesson-key" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                lesson_key (opcional)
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
                  Storage: {{ driveZipUrl() }}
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
        </section>

        <!-- Formulário do Bundle -->
        <form (ngSubmit)="onSaveBundle()" class="space-y-6">
          <lmd-form-layout [sections]="formSections">
            <section id="dados" class="space-y-5 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
          <div class="grid gap-4 md:grid-cols-2">
            <div>
              <label for="bundle-title" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                Título do Bundle *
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
                lesson_key (YYYY-Q#-L##)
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
              class="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm text-[var(--text-primary)]"
            ></textarea>
          </div>

          <div class="grid gap-4 sm:grid-cols-4">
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
                class="tabular-nums min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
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
                class="tabular-nums min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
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
                class="tabular-nums min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label for="bundle-video" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                YouTube Video ID
              </label>
              <input
                id="bundle-video"
                name="video_id"
                type="text"
                [ngModel]="form().video_id"
                (ngModelChange)="patchForm('video_id', $event)"
                class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <div>
              <label for="bundle-thumb" class="mb-1 block text-xs font-bold text-[var(--text-primary)]">
                Thumbnail URL (WebP)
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
                ZIP URL (Firebase Storage)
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

          <section id="recursos" class="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-sm font-extrabold text-[var(--text-primary)]">
                Recursos do Kit ({{ form().resources.length }})
              </h3>
              <lmd-pill-button variant="ghost" size="sm" (clicked)="addResource()">
                + Adicionar recurso
              </lmd-pill-button>
            </div>

            @for (res of form().resources; track $index; let idx = $index) {
              <div class="grid gap-2 sm:grid-cols-12">
                <div class="sm:col-span-4">
                  <label [for]="'res-title-' + idx" class="sr-only">Título do recurso</label>
                  <input
                    [id]="'res-title-' + idx"
                    type="text"
                    [ngModel]="res.title"
                    (ngModelChange)="updateResource(idx, 'title', $event)"
                    [ngModelOptions]="{ standalone: true }"
                    placeholder="Título"
                    class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div class="sm:col-span-3">
                  <label [for]="'res-type-' + idx" class="sr-only">Tipo do recurso</label>
                  <lmd-select
                    [controlId]="'res-type-' + idx"
                    label="Tipo do recurso"
                    [options]="resourceTypeSelectOptions"
                    [ngModel]="res.type"
                    (ngModelChange)="updateResource(idx, 'type', $event)"
                    [ngModelOptions]="{ standalone: true }"
                  />
                </div>
                <div class="sm:col-span-4">
                  <label [for]="'res-url-' + idx" class="sr-only">URL do recurso</label>
                  <input
                    [id]="'res-url-' + idx"
                    type="url"
                    [ngModel]="res.url"
                    (ngModelChange)="updateResource(idx, 'url', $event)"
                    [ngModelOptions]="{ standalone: true }"
                    placeholder="https://..."
                    class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div class="flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    aria-label="Remover recurso"
                    (click)="removeResource(idx)"
                    class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-strong)] text-xs font-bold text-[var(--status-danger)] hover:bg-[var(--bg-surface-warm)]"
                  >
                    ✕
                  </button>
                </div>
              </div>
            }
          </section>


            <div aside class="space-y-5">
              <section class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
                <h2 class="text-base font-extrabold text-[var(--text-primary)]">Publicação</h2>
            <label class="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-bold text-[var(--text-primary)]">
              <input
                type="checkbox"
                name="is_active"
                [ngModel]="form().is_active"
                (ngModelChange)="patchForm('is_active', $event)"
                class="h-5 w-5 accent-[var(--brand-action)]"
              />
              Publicar imediatamente (ativo no catálogo)
            </label>

              </section>
            </div>

            <div actions class="flex items-center justify-end gap-2.5">
              <lmd-pill-button variant="ghost" size="md" (clicked)="backToList()">
                Cancelar
              </lmd-pill-button>
              <lmd-pill-button type="submit" variant="amber" size="md" [loading]="saving()">
                Salvar Bundle
              </lmd-pill-button>
            </div>
          </lmd-form-layout>
        </form>
      }

      <!-- Modal Seguro de Exclusão (admin) -->
      <lmd-modal
        [(open)]="deleteModalOpen"
        title="Confirmar exclusão permanente"
        description="Esta ação remove o bundle do Firestore permanentemente e não pode ser desfeita."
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
  ];
  readonly columns: readonly DataColumn<BundleSummary>[] = [
    { id: 'title', header: 'Bundle / Lição', sortable: true, value: (b) => b.title },
    { id: 'status', header: 'Status', sortable: true, value: (b) => (b.is_active ? 'Ativo' : 'Rascunho') },
    { id: 'zip', header: '.ZIP Storage', sortable: true, value: (b) => (b.zip_url ? 'ZIP Pronto' : 'Sem ZIP') },
    { id: 'resources', header: 'Recursos', sortable: true, align: 'end', value: (b) => b.resource_types.length },
    { id: 'updated', header: 'Atualizado', sortable: true, hideInCards: true, value: (b) => b.updated_at ?? null },
  ];
  readonly rowId = (bundle: BundleSummary): string => bundle.id;
  readonly groupBy = (bundle: BundleSummary): string =>
    bundle.year && bundle.quarter ? `${bundle.year} · T${bundle.quarter}` : 'Sem trimestre';
  readonly selectedIds = signal<readonly string[]>([]);
  readonly sort = signal<SortState | null>(null);
  readonly resetKey = computed(() => `${this.searchQuery()}|${this.statusFilter()}`);
  readonly bulkResult = signal<BulkResult | null>(null);
  private lastBulkActive = true;
  private bulkBusy = false;

  readonly isAdmin = computed(() => this.adminApi.isAdmin());
  readonly mode = signal<'list' | 'form'>('list');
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
  readonly statusFilter = signal<AdminPublishFilter>('all');

  readonly form = signal<BundleFormState>(createEmptyBundleForm());
  readonly saving = signal(false);
  readonly regeneratingId = signal<string | null>(null);

  readonly driveFolderInput = signal('');
  readonly driveLessonKeyInput = signal('');
  readonly importingDrive = signal(false);
  readonly driveZipStatus = signal<'ready' | 'pending' | 'error' | null>(null);
  readonly driveZipSizeBytes = signal<number | null>(null);
  readonly driveZipUrl = signal<string | null>(null);
  readonly driveWarnings = signal<readonly string[]>([]);

  readonly deleteModalOpen = signal(false);
  readonly bundleToDelete = signal<BundleSummary | null>(null);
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

    if (isNewPath || query['action'] === 'new' || query['importDrive'] === '1') {
      this.openCreateForm();
      return;
    }

    this.loadBundles();
  }

  loadBundles(): void {
    this.viewState.set('loading');
    this.adminApi
      .listBundles({
        q: this.searchQuery().trim() || undefined,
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

  openCreateForm(): void {
    this.form.set(createEmptyBundleForm());
    this.driveZipStatus.set(null);
    this.driveZipSizeBytes.set(null);
    this.driveZipUrl.set(null);
    this.driveWarnings.set([]);
    this.mode.set('form');
  }

  openEditForm(id: string): void {
    this.mode.set('form');
    this.adminApi.getBundle(id).subscribe({
      next: (detail) => {
        this.form.set({
          id: detail.id,
          title: detail.title,
          description: detail.description,
          lesson_key: detail.lesson_key ?? '',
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
      },
      error: () => {
        this.toast.danger('Não foi possível carregar o bundle selecionado.', { durationMs: 0 });
        this.backToList();
      },
    });
  }

  backToList(): void {
    this.mode.set('list');
    this.loadBundles();
  }

  onImportDriveFolder(): void {
    const folderInput = this.driveFolderInput().trim();
    const lessonKey = this.driveLessonKeyInput().trim();
    if (!folderInput) {
      this.toast.warning('Informe a URL ou ID da pasta do Google Drive.');
      return;
    }
    if (lessonKey && !LESSON_KEY_REGEX.test(lessonKey)) {
      this.toast.warning('Formato inválido para lesson_key. Use YYYY-Q#-L## (ex.: 2026-Q4-L10).');
      return;
    }

    this.importingDrive.set(true);
    this.adminApi
      .importDriveFolder({
        folder_id_or_url: folderInput,
        lesson_key: lessonKey || undefined,
      })
      .pipe(finalize(() => this.importingDrive.set(false)))
      .subscribe({
        next: (res) => {
          const d = res.draft;
          this.driveZipStatus.set(d.zip_status ?? (d.zip_url ? 'ready' : 'pending'));
          this.driveZipSizeBytes.set(d.zip_size_bytes ?? null);
          this.driveZipUrl.set(d.zip_url ?? null);
          this.driveWarnings.set(res.warnings ?? []);

          this.form.update((prev) => ({
            ...prev,
            title: d.title || prev.title,
            description: d.description || prev.description,
            lesson_key: d.lesson_key || prev.lesson_key,
            year: d.year ?? prev.year,
            quarter: d.quarter ?? prev.quarter,
            week_number: d.week_number ?? prev.week_number,
            author: d.author ?? prev.author,
            video_id: d.video_id ?? prev.video_id,
            thumbnail_url: d.thumbnail_url ?? prev.thumbnail_url,
            zip_url: d.zip_url ?? prev.zip_url,
            resource_types: [...(d.resource_types ?? [])],
            resources: [...(d.resources ?? [])],
            is_active: false,
          }));
          this.toast.success('Pasta importada em rascunho. Revise e salve o bundle.');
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
      this.toast.warning('Preencha título e descrição do bundle.');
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
      year: current.year,
      quarter: current.quarter,
      week_number: current.week_number,
      author: current.author.trim() || null,
      video_id: current.video_id.trim() || null,
      thumbnail_url: current.thumbnail_url.trim() || null,
      zip_url: current.zip_url.trim() || null,
      article_content: current.article_content.trim() || null,
      resource_types: derivedTypes,
      resources: current.resources.filter((r) => r.title.trim() && r.url.trim()),
      is_active: current.is_active,
    };

    this.saving.set(true);
    const request$ = current.id
      ? this.adminApi.updateBundle(current.id, payload)
      : this.adminApi.createBundle(payload);

    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.toast.success('Bundle salvo com sucesso.');
        this.backToList();
      },
      error: () => {
        this.toast.danger('Erro ao salvar bundle.', { durationMs: 0 });
      },
    });
  }

  onToggleStatus(bundle: BundleSummary): void {
    this.adminApi.toggleBundleStatus(bundle.id, !bundle.is_active).subscribe({
      next: (updated) => {
        this.bundles.update((items) =>
          items.map((item) =>
            item.id === bundle.id ? { ...item, is_active: updated.is_active } : item,
          ),
        );
        this.toast.success(updated.is_active ? 'Bundle publicado.' : 'Bundle movido para rascunho.');
      },
      error: () => {
        this.toast.danger('Não foi possível alterar o status do bundle.', { durationMs: 0 });
      },
    });
  }

  onRegenerateZip(bundle: BundleSummary): void {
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
          this.toast.success('Arquivo .ZIP regenerado no Firebase Storage.');
        },
        error: () => {
          this.toast.danger('Falha ao regenerar .ZIP.', { durationMs: 0 });
        },
      });
  }

  openDeleteModal(bundle: BundleSummary): void {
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
          this.toast.success('Bundle excluído permanentemente.');
        },
        error: () => {
          this.toast.danger('Não foi possível excluir o bundle.', { durationMs: 0 });
        },
      });
  }

  patchForm<K extends keyof BundleFormState>(key: K, value: BundleFormState[K]): void {
    this.form.update((prev) => ({ ...prev, [key]: value }));
  }

  addResource(): void {
    this.form.update((prev) => ({
      ...prev,
      resources: [...prev.resources, { title: '', type: 'pdf', url: '' }],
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
