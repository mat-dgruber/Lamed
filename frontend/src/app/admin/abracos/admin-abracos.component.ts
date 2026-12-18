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
import { TeenBaseItem } from '../../core/services/teen-bases.service';
import { BRAZIL_STATES } from '../../features/abracos/abracos.constants';
import {
  DataColumn,
  LmdCellDirective,
  LmdDataTableComponent,
  LmdIconComponent,
  LmdPageHeaderComponent,
  LmdRowActionsDirective,
  LmdSelectComponent,
  type LmdSelectOption,
  LmdStatusPillComponent,
  ModalComponent,
  PillButtonComponent,
  StateViewComponent,
  ToastService,
  ViewState,
} from '../../shared/ui';
import {
  AdminApiService,
  AdminHugRequestItem,
  AdminImportTeenBasesResult,
} from '../admin-api.service';

type RequestStatusTab = 'pending' | 'used' | 'archived';

@Component({
  selector: 'lmd-admin-abracos',
  standalone: true,
  imports: [
    LmdPageHeaderComponent,
    LmdSelectComponent,
    PillButtonComponent,
    StateViewComponent,
    ModalComponent,
    LmdDataTableComponent,
    LmdCellDirective,
    LmdRowActionsDirective,
    LmdIconComponent,
    LmdStatusPillComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="admin-abracos-heading" class="space-y-8">
      <lmd-page-header
        title="Gestão de Abraços & Bases Teen"
        headingId="admin-abracos-heading"
        subtitle="Incremento rápido (+1) durante as gravações, fila de pedidos do site e ferramentas de importação e mesclagem."
      />

      <!-- 1. Incremento Rápido (+1) -->
      <section
        aria-labelledby="quick-inc-heading"
        class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="quick-inc-heading" class="text-lg font-extrabold text-[var(--text-primary)]">
              Incremento Rápido (+1)
            </h2>
            <p class="text-xs text-[var(--text-muted)]">
              Busque por nome da base, igreja/distrito ou cidade e dispare +1 abraço imediatamente.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <span class="tabular-nums rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs font-bold text-[var(--text-primary)]">
              {{ bases().length }} base(s) carregada(s)
            </span>
            @if (isAdmin()) {
              <lmd-pill-button
                data-testid="open-create-base-modal-btn"
                variant="amber"
                size="sm"
                (clicked)="openCreateBaseModal()"
              >
                Nova Base Teen
              </lmd-pill-button>
            }
          </div>
        </div>

        <div>
          <label for="autocomplete-base-input" class="sr-only">
            Buscar base teen para incrementar abraço
          </label>
          <input
            id="autocomplete-base-input"
            data-testid="autocomplete-base-input"
            type="search"
            [value]="baseSearch()"
            (input)="onBaseSearchInput($event)"
            placeholder="Digite nome da base, cidade ou igreja..."
            class="min-h-[48px] w-full rounded-[var(--pill-radius)] border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm text-[var(--text-primary)]"
          />
        </div>

        <lmd-state-view
          [state]="basesViewState()"
          skeletonVariant="line"
          [skeletonCount]="3"
          emptyTitle="Nenhuma base encontrada"
          emptyDescription="Tente outro termo de busca ou importe a lista de bases."
          [errorCode]="basesErrorCode()"
          (retry)="loadBases()"
        >
          <div id="autocomplete-base-listbox" class="space-y-2">
            <lmd-data-table
              [rows]="quickBases()"
              [columns]="baseColumns"
              [rowId]="baseRowId"
              state="success"
              [paginate]="false"
              emptyTitle="Nenhuma base encontrada"
              emptyDescription="Tente outro termo de busca ou importe a lista de bases."
            >
              <ng-template lmdCell="base" let-base>
                <div class="font-bold text-[var(--text-primary)]">{{ base.name }}</div>
                <div class="text-xs text-[var(--text-muted)]">
                  {{ base.church_or_district || 'Igreja não informada' }} · {{ base.city }} /
                  {{ base.state_code || base.country_code }}
                </div>
              </ng-template>

              <ng-template lmdCell="hugs" let-base>
                <span class="tabular-nums text-sm font-extrabold text-[var(--text-primary)]">{{ base.hugs_count }} abraço(s)</span>
              </ng-template>

              <ng-template lmdRowActions let-base>
                <button
                  type="button"
                  [attr.data-testid]="'quick-inc-' + base.id"
                  [disabled]="incrementingId() === base.id"
                  (click)="incrementBase(base)"
                  class="inline-flex min-h-[44px] min-w-[56px] items-center justify-center gap-1 rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-4 text-sm font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] hover:text-[var(--text-on-sculpt)] disabled:opacity-50"
                >
                  <lmd-icon name="plus" [size]="16" />
                  +1
                </button>
              </ng-template>
            </lmd-data-table>

            @if (filteredBases().length > 12) {
              <p
                data-testid="bases-truncation-hint"
                class="tabular-nums text-xs font-semibold text-[var(--text-muted)]"
              >
                Mostrando 12 de {{ filteredBases().length }} bases — digite para filtrar.
              </p>
            }
          </div>
        </lmd-state-view>
      </section>

      <!-- 2. Fila de Pedidos do Site -->
      <section
        aria-labelledby="requests-queue-heading"
        class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="requests-queue-heading" class="text-lg font-extrabold text-[var(--text-primary)]">
              Fila de Pedidos do Site
            </h2>
            <p class="text-xs text-[var(--text-muted)]">
              Sem dados pessoais sensíveis: pedidos usados ou arquivados expiram automaticamente em 30 dias.
            </p>
          </div>

          <div role="group" aria-label="Status da fila de pedidos" class="flex flex-wrap gap-1.5">
            @for (tab of statusTabs; track tab.id) {
              <button
                type="button"
                [attr.data-testid]="'req-status-' + tab.id"
                [attr.aria-pressed]="requestStatus() === tab.id"
                (click)="onRequestStatusChange(tab.id)"
                class="min-h-[44px] rounded-[var(--pill-radius)] border px-3.5 text-xs font-bold tabular-nums"
                [class.bg-[var(--brand-action)]]="requestStatus() === tab.id"
                [class.text-[var(--text-on-action)]]="requestStatus() === tab.id"
                [class.border-[var(--brand-action)]]="requestStatus() === tab.id"
                [class.border-[var(--border-control)]]="requestStatus() !== tab.id"
                [class.text-[var(--text-primary)]]="requestStatus() !== tab.id"
              >
                {{ tab.label }}@if (requestStatus() === tab.id && !requestsLoading()) { ({{ hugRequests().length }}) }
              </button>
            }
          </div>
        </div>

        <lmd-state-view
          [state]="requestsViewState()"
          skeletonVariant="line"
          [skeletonCount]="2"
          emptyTitle="Nenhum pedido nesta fila"
          emptyDescription="Quando bases enviarem novos pedidos pelo site, eles aparecerão aqui."
          [errorCode]="requestsErrorCode()"
          (retry)="loadHugRequests()"
        >
          <div class="grid gap-3">
            @for (req of hugRequests(); track req.id) {
              <article
                [attr.data-testid]="'hug-request-' + req.id"
                class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]/40 p-4"
              >
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 class="text-base font-extrabold text-[var(--text-primary)]">{{ req.base_name }}</h3>
                    <p class="text-xs text-[var(--text-muted)]">
                      {{ req.church_or_district || 'Base Institucional' }} · {{ req.city }} /
                      {{ req.state_code || req.country_code }}
                    </p>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <lmd-status-pill [tone]="requestTone(req.status)">{{ requestLabel(req.status) }}</lmd-status-pill>
                    <span class="tabular-nums text-xs text-[var(--text-muted)]">
                      {{ formatDate(req.created_at) }}
                    </span>
                  </div>
                </div>

                <p class="text-sm text-[var(--text-body)]">"{{ req.message }}"</p>

                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    [attr.data-testid]="'copy-script-' + req.id"
                    (click)="copyToScript(req)"
                    class="min-h-[44px] rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-4 text-xs font-bold text-[var(--text-on-action)]"
                  >
                    Copiar para Roteiro
                  </button>

                  @if (req.status !== 'used') {
                    <button
                      type="button"
                      [attr.data-testid]="'mark-used-' + req.id"
                      [disabled]="updatingReqId() === req.id"
                      (click)="updateRequestStatus(req, 'used')"
                      class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-control)] px-4 text-xs font-bold text-[var(--text-primary)]"
                    >
                      Marcar como Usado
                    </button>
                  }

                  @if (req.status !== 'archived') {
                    <button
                      type="button"
                      [attr.data-testid]="'archive-req-' + req.id"
                      [disabled]="updatingReqId() === req.id"
                      (click)="updateRequestStatus(req, 'archived')"
                      class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-subtle)] px-4 text-xs font-bold text-[var(--text-muted)]"
                    >
                      Arquivar
                    </button>
                  }
                </div>
              </article>
            }
          </div>
        </lmd-state-view>
      </section>

      <!-- 3. Ferramentas exclusivas ADMIN -->
      @if (isAdmin()) {
        <div class="grid gap-6 lg:grid-cols-2">
          <!-- Importador CSV/JSON -->
          <section
            data-testid="admin-import-panel"
            aria-labelledby="import-abracos-heading"
            class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="import-abracos-heading" class="text-lg font-extrabold text-[var(--text-primary)]">
                  Importador CSV / JSON em Lote
                </h2>
                <p class="text-xs text-[var(--text-muted)]">
                  Atualiza bases existentes sem duplicar registros. Simule antes para revisar conflitos.
                </p>
              </div>
              <button
                type="button"
                data-testid="download-csv-template-btn"
                (click)="downloadCsvTemplate()"
                class="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--pill-radius)] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
              >
                <lmd-icon name="download" [size]="14" />
                Modelo CSV
              </button>
            </div>

            <!-- Dropzone estilizada -->
            <div
              data-testid="import-dropzone"
              (dragover)="onDragOver($event)"
              (dragleave)="onDragLeave($event)"
              (drop)="onFileDropped($event)"
              class="relative rounded-2xl border-2 border-dashed p-5 text-center transition-colors"
              [class]="
                importDragging()
                  ? 'border-[var(--brand-action)] bg-[var(--bg-surface-warm)]'
                  : 'border-[var(--border-control)] bg-[var(--bg-surface-warm)]/40'
              "
            >
              <input
                #importFileInput
                id="import-file-input"
                type="file"
                accept=".csv,.json,text/csv,application/json"
                aria-label="Selecionar arquivo CSV ou JSON para importação"
                (change)="onFileSelected($event)"
                class="sr-only"
              />

              @if (importFileName(); as fileName) {
                <div
                  data-testid="import-file-summary"
                  class="flex flex-wrap items-center justify-between gap-3 text-left"
                >
                  <div class="flex min-w-0 items-center gap-3">
                    <span
                      class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-action)]/15 text-[var(--brand-action)]"
                    >
                      <lmd-icon name="doc" [size]="20" />
                    </span>
                    <div class="min-w-0">
                      <p class="truncate text-sm font-extrabold text-[var(--text-primary)]">
                        {{ fileName }}
                      </p>
                      <p class="tabular-nums text-xs text-[var(--text-muted)]">
                        {{ importFormat().toUpperCase() }}
                        @if (importFileSizeLabel()) {
                          · {{ importFileSizeLabel() }}
                        }
                        @if (importEstimatedRows() > 0) {
                          · {{ importEstimatedRows() }} registro(s) detectado(s)
                        }
                      </p>
                    </div>
                  </div>

                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      (click)="importFileInput.click()"
                      class="min-h-[36px] rounded-[var(--pill-radius)] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                    >
                      Trocar arquivo
                    </button>
                    <button
                      type="button"
                      data-testid="clear-import-btn"
                      (click)="clearImport(importFileInput)"
                      aria-label="Remover arquivo selecionado"
                      class="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[var(--pill-radius)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                    >
                      <lmd-icon name="close" [size]="15" />
                    </button>
                  </div>
                </div>
              } @else {
                <div class="flex flex-col items-center gap-2">
                  <span
                    class="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--brand-action)]/12 text-[var(--brand-action)]"
                  >
                    <lmd-icon name="upload" [size]="20" />
                  </span>
                  <p class="text-sm font-bold text-[var(--text-primary)]">
                    Arraste um arquivo CSV ou JSON aqui
                  </p>
                  <p class="text-xs text-[var(--text-muted)]">
                    Colunas: <code class="font-mono">name, church_or_district, city, state_code, country_code, hugs_count</code>
                  </p>
                  <button
                    type="button"
                    data-testid="select-import-file-btn"
                    (click)="importFileInput.click()"
                    class="mt-1 inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--pill-radius)] border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-xs font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
                  >
                    <lmd-icon name="upload" [size]="14" />
                    Selecionar arquivo
                  </button>
                </div>
              }
            </div>

            <!-- Barra de formato + alternância do editor bruto -->
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2.5">
                <label for="import-format-select" class="text-xs font-bold text-[var(--text-muted)]">
                  Formato
                </label>
                <lmd-select
                  controlId="import-format-select"
                  label="Formato"
                  [options]="importFormatSelectOptions"
                  [value]="importFormat()"
                  (valueChange)="onImportFormatChange($event)"
                />
              </div>

              @if (importFileName()) {
                <button
                  type="button"
                  data-testid="toggle-raw-editor-btn"
                  (click)="importShowRawEditor.set(!importShowRawEditor())"
                  class="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <lmd-icon [name]="importShowRawEditor() ? 'eye-off' : 'eye'" [size]="14" />
                  {{ importShowRawEditor() ? 'Ocultar conteúdo bruto' : 'Ver / editar conteúdo bruto' }}
                </button>
              } @else if (importEstimatedRows() > 0) {
                <span class="tabular-nums text-xs font-semibold text-[var(--text-muted)]">
                  {{ importEstimatedRows() }} registro(s) no texto
                </span>
              }
            </div>

            @if (!importFileName() || importShowRawEditor()) {
              <div>
                <label for="import-content-input" class="sr-only">Conteúdo CSV ou JSON</label>
                <textarea
                  id="import-content-input"
                  data-testid="import-content-input"
                  rows="5"
                  [value]="importContent()"
                  (input)="onImportContentInput($event)"
                  placeholder="Ou cole diretamente aqui:&#10;name,church_or_district,city,state_code,country_code,hugs_count&#10;Base Alfa,Igreja Central,Campinas,SP,BR,3"
                  class="w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] p-3 font-mono text-xs text-[var(--text-primary)]"
                ></textarea>
              </div>
            }

            @if (importError(); as errMsg) {
              <div
                role="alert"
                data-testid="import-error-alert"
                class="flex items-start gap-2.5 rounded-xl border border-[var(--status-danger)] bg-[var(--status-danger)]/8 p-3 text-xs text-[var(--status-danger)]"
              >
                <lmd-icon name="alert" [size]="16" class="mt-0.5 shrink-0" />
                <p class="font-semibold leading-relaxed">{{ errMsg }}</p>
              </div>
            }

            @if (importPreview(); as preview) {
              <div
                data-testid="import-preview-card"
                class="space-y-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] p-4 text-xs"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="font-extrabold text-[var(--text-primary)]">
                    {{ preview.dry_run === false ? 'Importação aplicada' : 'Resultado da simulação (preview)' }}
                  </p>
                  @if (preview.batches) {
                    <span class="tabular-nums rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
                      {{ preview.batches }} lote(s)
                    </span>
                  }
                </div>

                <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <div class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                    <span class="block text-[11px] text-[var(--text-muted)]">Novas bases</span>
                    <strong class="tabular-nums text-base font-extrabold text-[var(--text-primary)]">
                      {{ preview.created }}
                    </strong>
                  </div>
                  <div class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                    <span class="block text-[11px] text-[var(--text-muted)]">Atualizações</span>
                    <strong class="tabular-nums text-base font-extrabold text-[var(--text-primary)]">
                      {{ preview.updated }}
                    </strong>
                  </div>
                  <div class="col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 sm:col-span-1">
                    <span class="block text-[11px] text-[var(--text-muted)]">Total processado</span>
                    <strong class="tabular-nums text-base font-extrabold text-[var(--text-primary)]">
                      {{ preview.imported_count ?? (preview.created + preview.updated) }}
                    </strong>
                  </div>
                </div>

                @if (preview.conflicts && preview.conflicts.length > 0) {
                  <div class="space-y-1.5">
                    <p class="tabular-nums font-bold text-[var(--status-warning)]">
                      Conflitos / atualizações detectadas ({{ preview.conflicts.length }})
                    </p>
                    <ul class="max-h-44 list-disc space-y-1 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 pl-6 text-[var(--status-warning)]">
                      @for (conflict of preview.conflicts; track conflict) {
                        <li>{{ conflict }}</li>
                      }
                    </ul>
                  </div>
                }
              </div>
            }

            <div class="flex flex-wrap items-center gap-3">
              <lmd-pill-button
                data-testid="preview-import-btn"
                variant="ghost"
                size="sm"
                [disabled]="!importContent().trim() || importingCommit()"
                [loading]="importingPreview()"
                (clicked)="runImport(true)"
              >
                Simular Preview
              </lmd-pill-button>

              <lmd-pill-button
                data-testid="commit-import-btn"
                variant="amber"
                size="sm"
                [disabled]="!importContent().trim() || importingPreview()"
                [loading]="importingCommit()"
                (clicked)="runImport(false)"
              >
                Executar Importação
              </lmd-pill-button>
            </div>
          </section>

          <!-- Merge Anti-Duplicata -->
          <section
            data-testid="admin-merge-panel"
            aria-labelledby="merge-abracos-heading"
            class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
          >
            <div>
              <h2 id="merge-abracos-heading" class="text-lg font-extrabold text-[var(--text-primary)]">
                Mesclar Bases Duplicadas
              </h2>
              <p class="text-xs text-[var(--text-muted)]">
                Soma os abraços na base destino, preserva a data do primeiro abraço mais antiga e desativa a base origem.
              </p>
            </div>

            <div class="grid gap-3">
              <div class="flex flex-col gap-1">
                <label for="merge-source-select" class="text-xs font-bold text-[var(--text-muted)]">
                  Base Origem (será desativada)
                </label>
                <lmd-select
                  controlId="merge-source-select"
                  data-testid="merge-source-select"
                  label="Base Origem (será desativada)"
                  placeholder="Selecione a base duplicada..."
                  [options]="mergeSourceSelectOptions()"
                  [value]="mergeSourceId()"
                  (valueChange)="onMergeSourceChange($event)"
                />
              </div>

              <div class="flex flex-col gap-1">
                <label for="merge-target-select" class="text-xs font-bold text-[var(--text-muted)]">
                  Base Destino (principal)
                </label>
                <lmd-select
                  controlId="merge-target-select"
                  data-testid="merge-target-select"
                  label="Base Destino (principal)"
                  placeholder="Selecione a base destino..."
                  [options]="mergeTargetSelectOptions()"
                  [value]="mergeTargetId()"
                  (valueChange)="onMergeTargetChange($event)"
                />
              </div>
            </div>

            @if (mergeSameBaseError()) {
              <p role="alert" class="text-xs font-bold text-[var(--status-danger)]">
                A base origem e a base destino devem ser diferentes.
              </p>
            }

            <div class="pt-3">
              <lmd-pill-button
                data-testid="open-merge-modal-btn"
                variant="wine"
                size="sm"
                [disabled]="!canOpenMergeModal()"
                (clicked)="openMergeModal()"
              >
                Revisar e Mesclar Bases
              </lmd-pill-button>
            </div>
          </section>
        </div>
      }

      <!-- Modal com fricção protetiva explícita para Merge -->
      <lmd-modal
        [open]="mergeModalOpen()"
        (openChange)="mergeModalOpen.set($event)"
        title="Confirmação Irreversível de Mesclagem"
        description="Revise o impacto antes de unir os registros."
        size="md"
      >
        <div class="space-y-4">
          @if (selectedSourceBase(); as src) {
            @if (selectedTargetBase(); as tgt) {
              <div class="rounded-xl border border-[var(--status-warning)] bg-[var(--bg-surface-warm)] p-3 text-sm">
                <p class="font-bold text-[var(--text-primary)]">
                  {{ src.name }} ({{ src.hugs_count }}) → {{ tgt.name }} ({{ tgt.hugs_count }})
                </p>
                <p class="tabular-nums mt-1 text-xs text-[var(--text-body)]">
                  Total resultante: <strong>{{ src.hugs_count + tgt.hugs_count }} abraços</strong>.
                  A base origem será desativada do ranking público.
                </p>
              </div>
            }
          }

          <label class="flex items-start gap-2.5 text-sm text-[var(--text-primary)]">
            <input
              type="checkbox"
              data-testid="merge-ack-checkbox"
              [checked]="mergeAck()"
              (change)="mergeAck.set($any($event.target).checked)"
              class="mt-1 h-4 w-4"
            />
            <span>Entendo que a base origem será desativada permanentemente do ranking público.</span>
          </label>

          <div class="space-y-1">
            <label for="merge-phrase-input" class="text-xs font-bold text-[var(--text-muted)]">
              Digite <strong>MESCLAR</strong> para habilitar a confirmação:
            </label>
            <input
              id="merge-phrase-input"
              data-testid="merge-phrase-input"
              type="text"
              [value]="mergePhrase()"
              (input)="mergePhrase.set($any($event.target).value)"
              placeholder="MESCLAR"
              class="min-h-[44px] w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm font-bold text-[var(--text-primary)]"
            />
          </div>

          <div class="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              (click)="mergeModalOpen.set(false)"
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-control)] px-5 text-sm font-bold text-[var(--text-primary)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="confirm-merge-btn"
              [disabled]="!canConfirmMerge() || merging()"
              (click)="confirmMerge()"
              class="min-h-[44px] rounded-[var(--pill-radius)] bg-[var(--brand-accent)] px-5 text-sm font-bold text-[var(--text-on-wine)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Confirmar Mesclagem
            </button>
          </div>
        </div>
      </lmd-modal>

      <!-- Modal para cadastro manual de Nova Base Teen -->
      <lmd-modal
        [open]="createBaseModalOpen()"
        (openChange)="createBaseModalOpen.set($event)"
        title="Registrar Nova Base Teen"
        description="Cadastre uma base individual com os dados institucionais completos (zero PII)."
        size="md"
      >
        <form
          data-testid="create-base-form"
          (submit)="submitCreateBase($event)"
          novalidate
          class="space-y-4"
        >
          @if (createBaseError(); as errMsg) {
            <div
              role="alert"
              data-testid="create-base-error"
              class="flex items-start gap-2 rounded-xl border border-[var(--status-danger)] bg-[var(--status-danger)]/8 p-3 text-xs font-semibold text-[var(--status-danger)]"
            >
              <lmd-icon name="alert" [size]="15" class="mt-0.5 shrink-0" />
              <span>{{ errMsg }}</span>
            </div>
          }

          <div class="space-y-1">
            <label for="create-base-name" class="text-xs font-bold text-[var(--text-primary)]">
              Nome da Base Teen <span aria-hidden="true" class="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="create-base-name"
              data-testid="create-base-name"
              type="text"
              maxlength="120"
              [value]="createBaseName()"
              (input)="createBaseName.set($any($event.target).value); createBaseError.set(null)"
              placeholder="Ex.: Base Esquadrão em Ação"
              class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div class="space-y-1">
            <label for="create-base-church" class="text-xs font-bold text-[var(--text-primary)]">
              Igreja ou Distrito (opcional)
            </label>
            <input
              id="create-base-church"
              data-testid="create-base-church"
              type="text"
              maxlength="150"
              [value]="createBaseChurch()"
              (input)="createBaseChurch.set($any($event.target).value)"
              placeholder="Ex.: Igreja de Abaeté"
              class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="create-base-city" class="text-xs font-bold text-[var(--text-primary)]">
                Cidade <span aria-hidden="true" class="text-[var(--status-danger)]">*</span>
              </label>
              <input
                id="create-base-city"
                data-testid="create-base-city"
                type="text"
                maxlength="100"
                [value]="createBaseCity()"
                (input)="createBaseCity.set($any($event.target).value); createBaseError.set(null)"
                placeholder="Ex.: Salvador"
                class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div class="space-y-1">
              <label for="create-base-country" class="text-xs font-bold text-[var(--text-primary)]">
                País (ISO) <span aria-hidden="true" class="text-[var(--status-danger)]">*</span>
              </label>
              <input
                id="create-base-country"
                data-testid="create-base-country"
                type="text"
                maxlength="2"
                [value]="createBaseCountry()"
                (input)="onCreateCountryInput($event)"
                placeholder="BR"
                class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-sm uppercase text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="create-base-state" class="text-xs font-bold text-[var(--text-primary)]">
                @if (isCreateBrazil()) {
                  UF <span aria-hidden="true" class="text-[var(--status-danger)]">*</span>
                } @else {
                  Estado / Região (opcional)
                }
              </label>
              @if (isCreateBrazil()) {
                <lmd-select
                  controlId="create-base-state"
                  data-testid="create-base-state"
                  label="UF"
                  placeholder="Selecione a UF..."
                  [options]="ufSelectOptions"
                  [value]="createBaseState()"
                  (valueChange)="createBaseState.set($event); createBaseError.set(null)"
                />
              } @else {
                <input
                  id="create-base-state"
                  data-testid="create-base-state"
                  type="text"
                  maxlength="20"
                  [value]="createBaseState()"
                  (input)="createBaseState.set($any($event.target).value)"
                  placeholder="Ex.: Lisboa, FL"
                  class="min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)]"
                />
              }
            </div>

            <div class="space-y-1">
              <label for="create-base-hugs" class="text-xs font-bold text-[var(--text-primary)]">
                Abraços iniciais
              </label>
              <input
                id="create-base-hugs"
                data-testid="create-base-hugs"
                type="number"
                min="0"
                step="1"
                [value]="createBaseHugs()"
                (input)="onCreateHugsInput($event)"
                class="tabular-nums min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div class="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              (click)="createBaseModalOpen.set(false)"
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-control)] px-5 text-sm font-bold text-[var(--text-primary)]"
            >
              Cancelar
            </button>
            <lmd-pill-button
              type="submit"
              data-testid="submit-create-base-btn"
              variant="amber"
              size="sm"
              [loading]="creatingBase()"
            >
              Registrar Base
            </lmd-pill-button>
          </div>
        </form>
      </lmd-modal>
    </section>
  `,
})
export class AdminAbracosComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private basesSubscription?: Subscription;
  private requestsSubscription?: Subscription;

  readonly isAdmin = this.adminApi.isAdmin;

  readonly statusTabs: readonly { id: RequestStatusTab; label: string }[] = [
    { id: 'pending', label: 'Pendentes' },
    { id: 'used', label: 'Usados' },
    { id: 'archived', label: 'Arquivados' },
  ];

  readonly bases = signal<readonly TeenBaseItem[]>([]);
  readonly basesLoading = signal<boolean>(true);
  readonly basesErrorCode = signal<number | string | null>(null);
  readonly baseSearch = signal<string>('');
  readonly quickBases = computed<readonly TeenBaseItem[]>(() => this.filteredBases().slice(0, 12));
  readonly baseColumns: readonly DataColumn<TeenBaseItem>[] = [
    { id: 'base', header: 'Base', value: (base) => base.name },
    { id: 'hugs', header: 'Abraços', align: 'end', value: (base) => base.hugs_count },
  ];
  readonly baseRowId = (base: TeenBaseItem): string => base.id;

  requestTone(status: 'pending' | 'used' | 'archived'): 'success' | 'warning' | 'neutral' {
    if (status === 'used') return 'success';
    if (status === 'archived') return 'neutral';
    return 'warning';
  }

  requestLabel(status: 'pending' | 'used' | 'archived'): string {
    if (status === 'used') return 'Usado';
    if (status === 'archived') return 'Arquivado';
    return 'Pendente';
  }
  readonly incrementingId = signal<string | null>(null);

  readonly hugRequests = signal<readonly AdminHugRequestItem[]>([]);
  readonly requestsLoading = signal<boolean>(true);
  readonly requestsErrorCode = signal<number | string | null>(null);
  readonly requestStatus = signal<RequestStatusTab>('pending');
  readonly updatingReqId = signal<string | null>(null);

  readonly importFormat = signal<'csv' | 'json'>('csv');
  readonly importContent = signal<string>('');
  readonly importFileName = signal<string | null>(null);
  readonly importFileSizeBytes = signal<number | null>(null);
  readonly importDragging = signal<boolean>(false);
  readonly importShowRawEditor = signal<boolean>(false);
  readonly importError = signal<string | null>(null);
  readonly importPreview = signal<AdminImportTeenBasesResult | null>(null);
  readonly importingPreview = signal<boolean>(false);
  readonly importingCommit = signal<boolean>(false);

  readonly importFileSizeLabel = computed<string | null>(() => {
    const bytes = this.importFileSizeBytes();
    if (bytes === null) return null;
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  });

  readonly importEstimatedRows = computed<number>(() => {
    const raw = this.importContent().trim();
    if (!raw) return 0;
    if (this.importFormat() === 'json') {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.length;
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          Array.isArray((parsed as { items?: unknown }).items)
        ) {
          return (parsed as { items: unknown[] }).items.length;
        }
      } catch {
        return 0;
      }
      return 0;
    }
    const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
    return Math.max(0, lines.length - 1);
  });

  readonly ufSelectOptions: readonly LmdSelectOption[] = [
    { value: '', label: 'Selecione a UF...' },
    ...BRAZIL_STATES.map((s) => ({ value: s.code, label: `${s.code} — ${s.name}` })),
  ];
  private readonly validBrUfs = new Set<string>(BRAZIL_STATES.map((s) => s.code));

  readonly createBaseModalOpen = signal<boolean>(false);
  readonly createBaseName = signal<string>('');
  readonly createBaseChurch = signal<string>('');
  readonly createBaseCity = signal<string>('');
  readonly createBaseCountry = signal<string>('BR');
  readonly createBaseState = signal<string>('');
  readonly createBaseHugs = signal<number>(1);
  readonly createBaseError = signal<string | null>(null);
  readonly creatingBase = signal<boolean>(false);
  readonly isCreateBrazil = computed(() => this.createBaseCountry().trim().toUpperCase() === 'BR');

  readonly mergeSourceId = signal<string>('');
  readonly mergeTargetId = signal<string>('');
  readonly mergeModalOpen = signal<boolean>(false);
  readonly mergeAck = signal<boolean>(false);
  readonly mergePhrase = signal<string>('');
  readonly merging = signal<boolean>(false);

  readonly filteredBases = computed<readonly TeenBaseItem[]>(() => {
    const q = this.baseSearch().trim().toLowerCase();
    const list = this.bases();
    if (!q) return list;
    return list.filter((b) =>
      [b.name, b.city, b.church_or_district ?? '', b.state_code ?? '', b.country_code]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  });

  readonly basesViewState = computed<ViewState>(() => {
    if (this.basesLoading()) return 'loading';
    if (this.basesErrorCode() !== null) return 'error';
    if (this.filteredBases().length === 0) return 'empty';
    return 'success';
  });

  readonly requestsViewState = computed<ViewState>(() => {
    if (this.requestsLoading()) return 'loading';
    if (this.requestsErrorCode() !== null) return 'error';
    if (this.hugRequests().length === 0) return 'empty';
    return 'success';
  });

  readonly mergeSameBaseError = computed(
    () => Boolean(this.mergeSourceId() && this.mergeSourceId() === this.mergeTargetId()),
  );

  readonly canOpenMergeModal = computed(
    () => Boolean(this.mergeSourceId() && this.mergeTargetId() && !this.mergeSameBaseError()),
  );

  readonly selectedSourceBase = computed(
    () => this.bases().find((b) => b.id === this.mergeSourceId()) ?? null,
  );

  readonly selectedTargetBase = computed(
    () => this.bases().find((b) => b.id === this.mergeTargetId()) ?? null,
  );

  readonly canConfirmMerge = computed(
    () => this.mergeAck() && this.mergePhrase().trim().toUpperCase() === 'MESCLAR',
  );

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.basesSubscription?.unsubscribe();
      this.requestsSubscription?.unsubscribe();
    });
    this.loadBases();
    this.loadHugRequests();
  }

  loadBases(): void {
    this.basesLoading.set(true);
    this.basesErrorCode.set(null);
    this.basesSubscription?.unsubscribe();
    this.basesSubscription = this.adminApi.listTeenBases({ limit: 2000 }).subscribe({
      next: (res) => {
        this.bases.set(res.items ?? []);
        this.basesLoading.set(false);
      },
      error: (err: unknown) => {
        this.basesLoading.set(false);
        const httpErr = err instanceof HttpErrorResponse ? err : null;
        this.basesErrorCode.set(httpErr?.status || 500);
      },
    });
  }

  loadHugRequests(): void {
    this.requestsLoading.set(true);
    this.requestsErrorCode.set(null);
    this.requestsSubscription?.unsubscribe();
    this.requestsSubscription = this.adminApi.listHugRequests(this.requestStatus()).subscribe({
      next: (res) => {
        this.hugRequests.set(res.items ?? []);
        this.requestsLoading.set(false);
      },
      error: (err: { status?: number }) => {
        this.requestsErrorCode.set(err?.status ?? 'erro');
        this.requestsLoading.set(false);
        this.toast.danger('Erro ao carregar fila de pedidos de abraço.', { durationMs: 0 });
      },
    });
  }

  onBaseSearchInput(event: Event): void {
    this.baseSearch.set((event.target as HTMLInputElement).value);
  }

  incrementBase(base: TeenBaseItem): void {
    this.incrementingId.set(base.id);
    this.adminApi.incrementBaseHug(base.id, 1).subscribe({
      next: (updated) => {
        this.incrementingId.set(null);
        this.bases.update((list) =>
          list.map((item) => (item.id === base.id ? { ...item, ...updated } : item)),
        );
        this.toast.success(`+1 abraço registrado para ${base.name}!`);
      },
      error: () => {
        this.incrementingId.set(null);
        this.toast.danger('Não foi possível registrar o incremento.', { durationMs: 0 });
      },
    });
  }

  onRequestStatusChange(status: RequestStatusTab): void {
    this.requestStatus.set(status);
    this.loadHugRequests();
  }

  async copyToScript(req: AdminHugRequestItem): Promise<void> {
    const location = `${req.city}/${req.state_code || req.country_code}`;
    const church = req.church_or_district ? ` (${req.church_or_district})` : '';
    const scriptText = `Abraço para ${req.base_name}${church} — ${location}: "${req.message}"`;

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(scriptText);
      }
      this.toast.success('Texto copiado para o roteiro da gravação!');
    } catch {
      this.toast.info(scriptText, { title: 'Copie manualmente para o roteiro' });
    }
  }

  updateRequestStatus(req: AdminHugRequestItem, status: 'used' | 'archived'): void {
    this.updatingReqId.set(req.id);
    this.adminApi.updateHugRequestStatus(req.id, status).subscribe({
      next: () => {
        this.updatingReqId.set(null);
        this.hugRequests.update((list) => list.filter((item) => item.id !== req.id));
        this.toast.success(
          status === 'used' ? 'Pedido marcado como usado.' : 'Pedido arquivado.',
        );
      },
      error: () => {
        this.updatingReqId.set(null);
        this.toast.danger('Falha ao atualizar status do pedido.', { durationMs: 0 });
      },
    });
  }

  readonly importFormatSelectOptions: readonly LmdSelectOption[] = [
    { value: 'csv', label: 'CSV' },
    { value: 'json', label: 'JSON' },
  ];

  readonly mergeSourceSelectOptions = computed<readonly LmdSelectOption[]>(() => [
    { value: '', label: 'Selecione a base duplicada...' },
    ...this.bases().map((b) => ({
      value: b.id,
      label: `${b.name} (${b.city}/${b.state_code || b.country_code}) — ${b.hugs_count}`,
    })),
  ]);

  readonly mergeTargetSelectOptions = computed<readonly LmdSelectOption[]>(() => [
    { value: '', label: 'Selecione a base destino...' },
    ...this.bases().map((b) => ({
      value: b.id,
      label: `${b.name} (${b.city}/${b.state_code || b.country_code}) — ${b.hugs_count}`,
    })),
  ]);

  onImportFormatChange(input: string | Event): void {
    const val = (
      typeof input === 'string' ? input : (input.target as HTMLSelectElement).value
    ) as 'csv' | 'json';
    this.importFormat.set(val);
    this.importPreview.set(null);
    this.importError.set(null);
  }

  onImportContentInput(event: Event): void {
    this.importContent.set((event.target as HTMLTextAreaElement).value);
    this.importPreview.set(null);
    this.importError.set(null);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.importDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.importDragging.set(false);
  }

  onFileDropped(event: DragEvent): void {
    event.preventDefault();
    this.importDragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.loadImportFile(file);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.loadImportFile(file);
  }

  private loadImportFile(file: File): void {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.json')) {
      this.importFormat.set('json');
    } else if (lower.endsWith('.csv')) {
      this.importFormat.set('csv');
    }
    this.importFileName.set(file.name);
    this.importFileSizeBytes.set(file.size);
    this.importShowRawEditor.set(false);
    this.importError.set(null);
    void file.text().then((content) => {
      this.importContent.set(content.replace(/^\uFEFF/, ''));
      this.importPreview.set(null);
    });
  }

  clearImport(fileInput?: HTMLInputElement): void {
    this.importContent.set('');
    this.importFileName.set(null);
    this.importFileSizeBytes.set(null);
    this.importShowRawEditor.set(false);
    this.importPreview.set(null);
    this.importError.set(null);
    if (fileInput) {
      fileInput.value = '';
    }
  }

  downloadCsvTemplate(): void {
    const sample = [
      'name,church_or_district,city,state_code,country_code,hugs_count',
      'Base Alfa,Igreja Central,Campinas,SP,BR,3',
      'Adolescentes de Tomar,Distrito de Santarém,Tomar,,PT,1',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'modelo_abracos_lamed.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  runImport(dryRun: boolean): void {
    const content = this.importContent().trim();
    if (!content) return;
    this.importError.set(null);
    if (dryRun) {
      this.importingPreview.set(true);
    } else {
      this.importingCommit.set(true);
    }

    let request$: ReturnType<AdminApiService['importTeenBasesBatch']>;
    try {
      request$ = this.adminApi.importTeenBasesBatch({
        format: this.importFormat(),
        content,
        dry_run: dryRun,
      });
    } catch (err) {
      this.importingPreview.set(false);
      this.importingCommit.set(false);
      const msg = err instanceof Error ? err.message : 'Conteúdo inválido para importação.';
      this.importError.set(msg);
      this.toast.danger(msg, { durationMs: 0 });
      return;
    }

    request$.subscribe({
      next: (result) => {
        this.importingPreview.set(false);
        this.importingCommit.set(false);
        this.importPreview.set(result);
        if (!dryRun) {
          this.toast.success(
            `Importação concluída: ${result.created} criada(s), ${result.updated} atualizada(s).`,
          );
          this.loadBases();
        }
      },
      error: (err: unknown) => {
        this.importingPreview.set(false);
        this.importingCommit.set(false);
        const detail =
          err instanceof HttpErrorResponse && typeof err.error?.detail === 'string'
            ? err.error.detail
            : 'Erro ao processar importação em lote.';
        this.importError.set(detail);
        this.toast.danger(detail, { durationMs: 0 });
      },
    });
  }

  onMergeSourceChange(input: string | Event): void {
    const val = typeof input === 'string' ? input : (input.target as HTMLSelectElement).value;
    this.mergeSourceId.set(val);
  }

  onMergeTargetChange(input: string | Event): void {
    const val = typeof input === 'string' ? input : (input.target as HTMLSelectElement).value;
    this.mergeTargetId.set(val);
  }

  openMergeModal(): void {
    this.mergeAck.set(false);
    this.mergePhrase.set('');
    this.mergeModalOpen.set(true);
  }

  confirmMerge(): void {
    if (!this.canConfirmMerge() || !this.canOpenMergeModal()) return;
    this.merging.set(true);
    this.adminApi.mergeTeenBases(this.mergeSourceId(), this.mergeTargetId()).subscribe({
      next: () => {
        this.merging.set(false);
        this.mergeModalOpen.set(false);
        this.mergeSourceId.set('');
        this.mergeTargetId.set('');
        this.toast.success('Mesclagem concluída e indicadores recalculados.');
        this.loadBases();
      },
      error: () => {
        this.merging.set(false);
        this.toast.danger('Erro ao executar mesclagem das bases.', { durationMs: 0 });
      },
    });
  }

  openCreateBaseModal(): void {
    this.createBaseName.set('');
    this.createBaseChurch.set('');
    this.createBaseCity.set('');
    this.createBaseCountry.set('BR');
    this.createBaseState.set('');
    this.createBaseHugs.set(1);
    this.createBaseError.set(null);
    this.createBaseModalOpen.set(true);
  }

  onCreateCountryInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim().toUpperCase().slice(0, 2);
    this.createBaseCountry.set(raw);
    if (raw === 'BR' && !this.validBrUfs.has(this.createBaseState().trim().toUpperCase())) {
      this.createBaseState.set('');
    }
    this.createBaseError.set(null);
  }

  onCreateHugsInput(event: Event): void {
    const parsed = Number.parseInt((event.target as HTMLInputElement).value, 10);
    this.createBaseHugs.set(Number.isNaN(parsed) || parsed < 0 ? 0 : parsed);
    this.createBaseError.set(null);
  }

  submitCreateBase(event: Event): void {
    event.preventDefault();
    if (this.creatingBase()) return;

    const name = this.createBaseName().trim();
    const church = this.createBaseChurch().trim();
    const city = this.createBaseCity().trim();
    const country = this.createBaseCountry().trim().toUpperCase();
    const state = this.createBaseState().trim().toUpperCase();
    const hugs = Math.max(0, Math.trunc(this.createBaseHugs()));

    if (!name) {
      this.createBaseError.set('Informe o nome da Base Teen.');
      return;
    }
    if (!city) {
      this.createBaseError.set('Informe a cidade da base.');
      return;
    }
    if (!/^[A-Z]{2}$/.test(country)) {
      this.createBaseError.set('Informe um código ISO de país com 2 letras (ex.: BR, PT, US).');
      return;
    }
    if (country === 'BR' && !this.validBrUfs.has(state)) {
      this.createBaseError.set('Selecione uma das 27 UFs brasileiras.');
      return;
    }

    this.createBaseError.set(null);
    this.creatingBase.set(true);

    const item = {
      name,
      ...(church ? { church_or_district: church } : {}),
      city,
      ...(state ? { state_code: state } : {}),
      country_code: country,
      hugs_count: hugs,
      is_active: true,
    };

    this.adminApi
      .importTeenBasesBatch({
        format: 'json',
        content: JSON.stringify([item]),
        dry_run: false,
      })
      .subscribe({
        next: (res) => {
          this.creatingBase.set(false);
          this.createBaseModalOpen.set(false);
          const action = res.updated > 0 && res.created === 0 ? 'atualizada' : 'registrada';
          this.toast.success(`Base ${name} ${action} com sucesso!`);
          this.loadBases();
        },
        error: (err: unknown) => {
          this.creatingBase.set(false);
          const detail =
            err instanceof HttpErrorResponse && typeof err.error?.detail === 'string'
              ? err.error.detail
              : 'Não foi possível registrar a base teen.';
          this.createBaseError.set(detail);
          this.toast.danger(detail, { durationMs: 0 });
        },
      });
  }

  formatDate(iso?: string | null): string {
    if (!iso) return '—';
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleDateString('pt-BR');
  }
}
