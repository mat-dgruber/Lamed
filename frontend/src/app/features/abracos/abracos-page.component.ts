import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { catchError, EMPTY, of, Subject, switchMap, tap } from 'rxjs';
import { JsonLdPayload, SeoService } from '../../core/seo/seo.service';
import {
  CreateHugRequestPayload,
  TeenBaseItem,
  TeenBaseRankingParams,
  TeenBaseRankingResponse,
  TeenBasesKpis,
  TeenBasesService,
} from '../../core/services/teen-bases.service';
import {
  BreadcrumbItem,
  BreadcrumbsComponent,
  KpiAbracosComponent,
  NotchedCardComponent,
  PillButtonComponent,
  SculptHeroComponent,
  SearchBarComponent,
  StateViewComponent,
  ToastService,
  ViewState,
} from '../../shared/ui';
import { BRAZIL_STATES, formatCountryName } from './abracos.constants';
import { BrazilMapComponent } from './brazil-map.component';

const SITE_ORIGIN = 'https://lamed148.com.br';
const DEFAULT_RANKING_LIMIT = 100;

interface InternationalEntry {
  readonly code: string;
  readonly name: string;
  readonly hugs: number;
}

interface HugFormFieldMeta {
  readonly controlName: string;
  readonly elementId: string;
  readonly label: string;
}

const HUG_FORM_FIELDS: readonly HugFormFieldMeta[] = [
  { controlName: 'base_name', elementId: 'hug-base-name', label: 'Nome da Base Teen' },
  { controlName: 'city', elementId: 'hug-city', label: 'Cidade' },
  { controlName: 'country_code', elementId: 'hug-country-code', label: 'País (ISO)' },
  { controlName: 'state_code', elementId: 'hug-state-code', label: 'UF / Estado' },
  { controlName: 'message', elementId: 'hug-message', label: 'Mensagem para a gravação' },
];

const BRAZILIAN_UF_SET = new Set<string>(BRAZIL_STATES.map((s) => s.code));

@Component({
  selector: 'lmd-abracos-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    BreadcrumbsComponent,
    SculptHeroComponent,
    KpiAbracosComponent,
    BrazilMapComponent,
    NotchedCardComponent,
    SearchBarComponent,
    StateViewComponent,
    PillButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .abracos-ranking-table-wrap {
      display: none;
    }

    .abracos-ranking-cards {
      display: grid;
      gap: 0.875rem;
      grid-template-columns: 1fr;
    }

    @media (min-width: 700px) {
      .abracos-ranking-table-wrap {
        display: block;
      }

      .abracos-ranking-cards {
        display: none;
      }
    }

    .abracos-hp {
      position: absolute;
      left: -9999px;
      width: 1px;
      height: 1px;
      overflow: hidden;
      opacity: 0;
      pointer-events: none;
    }

    @keyframes lmd-shake {
      0%,
      100% {
        transform: translateX(0);
      }
      25% {
        transform: translateX(-6px);
      }
      50% {
        transform: translateX(5px);
      }
      75% {
        transform: translateX(-4px);
      }
    }

    .lmd-field-shake {
      animation: lmd-shake 280ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-field-shake {
        animation: none;
      }
    }
  `,
  template: `
    <div class="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:px-6 lg:px-8">
      <lmd-breadcrumbs [items]="breadcrumbs" currentPath="/abracos" />

      <lmd-sculpt-hero
        title="Abraços do Lamed — Mapa & Ranking Teen"
        subtitle="Acompanhe as Bases Teen alcançadas pelos abraços do @Lamed148 no Brasil e pelo mundo e envie o pedido da sua base para os próximos episódios."
        variant="sculpt"
      >
        <span
          sculpt-badge
          class="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[var(--text-on-sculpt)]"
        >
          Comunidade Teen · 27 UFs &amp; Mundo
        </span>

        <div sculpt-actions class="flex flex-wrap items-center gap-3">
          <lmd-pill-button variant="amber" size="md" (clicked)="scrollToRequestForm()">
            Pedir um Abraço
          </lmd-pill-button>

          <lmd-pill-button variant="ghost" size="md" routerLink="/guia-de-estudos">
            Guia de Estudos
          </lmd-pill-button>
        </div>

        <aside
          sculpt-media
          aria-label="Privacidade e propósito da página de abraços"
          class="rounded-[var(--card-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-[var(--text-body)] shadow-[var(--shadow-card)]"
        >
          <p class="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">
            LGPD · Art. 14
          </p>
          <p class="mt-1 text-lg font-extrabold text-[var(--text-primary)]">
            Dados 100% Institucionais
          </p>
          <p class="mt-2 text-sm leading-relaxed text-[var(--text-body)]">
            Exibimos apenas o nome da Base Teen, igreja ou distrito e cidade. Nenhum dado pessoal de menores é coletado ou exibido.
          </p>
        </aside>
      </lmd-sculpt-hero>

      <section aria-label="Indicadores de alcance dos abraços">
        @if (kpisError()) {
          <div
            role="alert"
            class="rounded-[var(--card-radius)] border border-[var(--status-danger)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-body)]"
          >
            {{ kpisError() }}
          </div>
        } @else {
          <lmd-kpi-abracos [kpis]="kpis()" />
        }
      </section>

      <section
        aria-label="Mapa coroplético do Brasil e abraços internacionais"
        class="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)]"
      >
        <lmd-brazil-map
          [ufCounts]="ufCounts()"
          [ufBaseCounts]="ufBaseCounts()"
          [selectedUf]="selectedUf()"
          (ufSelect)="onUfSelected($event)"
        />

        <aside
          aria-label="Abraços pelo Mundo"
          class="flex flex-col justify-between rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">
                  Alcance Internacional
                </p>
                <h2 class="text-xl font-extrabold text-[var(--text-primary)]">
                  Abraços pelo Mundo
                </h2>
              </div>
              <span
                class="tabular-nums rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-3 py-1 text-xs font-bold text-[var(--text-primary)]"
              >
                {{ internationalEntries().length }} país(es)
              </span>
            </div>

            <p class="text-sm text-[var(--text-muted)]">
              Bases Teen fora do Brasil também fazem parte do ranking. Selecione um país para filtrar a lista.
            </p>

            @if (internationalEntries().length > 0) {
              <ul class="space-y-2.5">
                @for (entry of internationalEntries(); track entry.code) {
                  <li>
                    <button
                      type="button"
                      [attr.data-testid]="'intl-country-' + entry.code"
                      [attr.aria-pressed]="selectedCountry() === entry.code ? 'true' : 'false'"
                      (click)="onCountrySelected(entry.code)"
                      class="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left transition-colors"
                      [class.border-[var(--border-focus)]]="selectedCountry() === entry.code"
                      [class.bg-[var(--bg-surface-warm)]]="selectedCountry() === entry.code"
                      [class.border-[var(--border-subtle)]]="selectedCountry() !== entry.code"
                    >
                      <span class="flex items-center gap-2.5 font-bold text-[var(--text-primary)]">
                        <span
                          class="inline-flex min-w-[2.25rem] justify-center rounded-md bg-[var(--bg-sculpt)] px-2 py-0.5 text-xs font-extrabold text-[var(--text-on-sculpt)]"
                        >
                          {{ entry.code }}
                        </span>
                        <span>{{ entry.name }}</span>
                      </span>
                      <span class="tabular-nums text-sm font-extrabold text-[var(--brand-accent)]">
                        {{ entry.hugs }} abraço(s)
                      </span>
                    </button>
                  </li>
                }
              </ul>
            } @else {
              <p class="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-sm text-[var(--text-muted)]">
                Ainda não há registros internacionais computados. Peça um abraço para a sua base!
              </p>
            }
          </div>

          @if (selectedCountry()) {
            <button
              type="button"
              (click)="onCountrySelected(null)"
              class="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
            >
              Mostrar todos os países
            </button>
          }
        </aside>
      </section>

      @if (podiumBases().length > 0) {
        <section aria-label="Pódio Top 3 Bases Teen" data-testid="abracos-podium" class="space-y-4">
          <div class="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">
                Destaques
              </p>
              <h2 class="text-2xl font-extrabold text-[var(--text-primary)]">
                Pódio Top 3
              </h2>
            </div>
            <p class="text-xs text-[var(--text-muted)]">
              Bases com maior número acumulado de abraços
            </p>
          </div>

          <div class="grid gap-5 md:grid-cols-3">
            @for (base of podiumBases(); track base.id; let idx = $index) {
              <lmd-notched-card
                [eyebrow]="podiumPositionLabel(idx)"
                [title]="base.name"
                [variant]="idx === 0 ? 'sculpt' : 'warm'"
                [actionLabel]="'Filtrar localização da base ' + base.name"
                (actionClick)="filterByBaseLocation(base)"
              >
                <p
                  class="text-sm"
                  [class.text-[var(--text-on-sculpt)]]="idx === 0"
                  [class.text-[var(--text-body)]]="idx !== 0"
                >
                  {{ base.church_or_district || 'Base Teen Lamed' }}
                </p>
                <p
                  class="mt-1 text-xs"
                  [class.opacity-85]="idx === 0"
                  [class.text-[var(--text-muted)]]="idx !== 0"
                >
                  {{ formatBaseLocation(base) }}
                </p>

                <div
                  card-footer
                  [class]="
                    idx === 0
                      ? 'flex items-center justify-between border-t border-white/20 pt-3'
                      : 'flex items-center justify-between border-t border-[var(--border-subtle)] pt-3'
                  "
                >
                  <span class="font-bold">Total acumulado</span>
                  <span class="tabular-nums text-base font-extrabold">
                    {{ base.hugs_count }} abraço(s)
                  </span>
                </div>
              </lmd-notched-card>
            }
          </div>
        </section>
      }

      <section aria-label="Ranking pesquisável de Bases Teen" class="space-y-5">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p class="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">
              Lista Completa
            </p>
            <h2 class="text-2xl font-extrabold text-[var(--text-primary)]">
              Ranking de Bases Teen
            </h2>
          </div>

          @if (hasActiveFilters()) {
            <button
              type="button"
              (click)="resetFilters()"
              class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
            >
              Limpar filtros
            </button>
          }
        </div>

        <div
          class="grid gap-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] md:grid-cols-[minmax(0,1fr)_12rem_14rem]"
        >
          <lmd-search-bar
            label="Buscar base teen por nome, igreja ou cidade"
            placeholder="Buscar base, igreja/distrito ou cidade..."
            [value]="searchTerm()"
            (searchChange)="onSearchChange($event)"
            (submitted)="onSearchChange($event)"
          />

          <div class="flex flex-col justify-center gap-1">
            <label
              for="abracos-uf-filter"
              class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Filtrar por UF
            </label>
            <select
              id="abracos-uf-filter"
              name="uf_filter"
              [value]="selectedUf() ?? ''"
              (change)="onUfSelectChange($event)"
              class="min-h-[48px] w-full rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
            >
              <option value="">Todas as UFs</option>
              @for (state of brazilStates; track state.code) {
                <option [value]="state.code">{{ state.code }} — {{ state.name }}</option>
              }
            </select>
          </div>

          <div class="flex flex-col justify-center gap-1">
            <label
              for="abracos-country-filter"
              class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              País / Internacional
            </label>
            <select
              id="abracos-country-filter"
              name="country_filter"
              [value]="selectedCountry() ?? ''"
              (change)="onCountrySelectChange($event)"
              class="min-h-[48px] w-full rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
            >
              <option value="">Todos os países</option>
              <option value="BR">Brasil (BR)</option>
              @for (entry of internationalEntries(); track entry.code) {
                <option [value]="entry.code">{{ entry.name }} ({{ entry.code }})</option>
              }
            </select>
          </div>
        </div>

        <lmd-state-view
          [state]="rankingViewState()"
          skeletonVariant="line"
          [skeletonCount]="5"
          emptyTitle="Nenhuma base encontrada"
          [emptyDescription]="emptyDescription()"
          [emptyActionLabel]="hasActiveFilters() ? 'Limpar filtros' : null"
          errorTitle="Não foi possível carregar o ranking"
          [errorDetail]="rankingErrorDetail()"
          [errorCode]="rankingErrorCode()"
          (emptyAction)="resetFilters()"
          (retry)="reloadRanking()"
        >
          <div
            data-testid="abracos-ranking-table"
            class="abracos-ranking-table-wrap overflow-hidden rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
          >
            <table class="w-full border-collapse text-left text-sm">
              <thead class="bg-[var(--bg-surface-warm)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th scope="col" class="px-4 py-3 font-bold">#</th>
                  <th scope="col" class="px-4 py-3 font-bold">Base Teen</th>
                  <th scope="col" class="px-4 py-3 font-bold">Igreja / Distrito</th>
                  <th scope="col" class="px-4 py-3 font-bold">Cidade / UF / País</th>
                  <th scope="col" class="px-4 py-3 text-right font-bold">Abraços</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--border-subtle)]">
                @for (base of rankingBases(); track base.id; let idx = $index) {
                  <tr class="hover:bg-[var(--bg-surface-warm)]/60">
                    <td class="tabular-nums px-4 py-3.5 font-extrabold text-[var(--brand-accent)]">
                      {{ idx + 1 }}º
                    </td>
                    <td class="px-4 py-3.5 font-bold text-[var(--text-primary)]">
                      {{ base.name }}
                    </td>
                    <td class="px-4 py-3.5 text-[var(--text-body)]">
                      {{ base.church_or_district || '—' }}
                    </td>
                    <td class="px-4 py-3.5 text-[var(--text-body)]">
                      {{ formatBaseLocation(base) }}
                    </td>
                    <td class="tabular-nums px-4 py-3.5 text-right font-extrabold text-[var(--text-primary)]">
                      {{ base.hugs_count }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <ul data-testid="abracos-ranking-cards" class="abracos-ranking-cards">
            @for (base of rankingBases(); track base.id; let idx = $index) {
              <li
                class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]"
              >
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <p class="tabular-nums text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                      {{ idx + 1 }}º lugar
                    </p>
                    <h3 class="mt-0.5 text-base font-extrabold text-[var(--text-primary)]">
                      {{ base.name }}
                    </h3>
                  </div>
                  <span
                    class="tabular-nums rounded-full bg-[var(--bg-surface-warm)] px-3 py-1 text-sm font-extrabold text-[var(--text-primary)]"
                  >
                    {{ base.hugs_count }} abraço(s)
                  </span>
                </div>
                <dl class="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
                  <div>
                    <dt class="text-[var(--text-muted)]">Igreja / Distrito</dt>
                    <dd class="font-semibold text-[var(--text-body)]">
                      {{ base.church_or_district || '—' }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-[var(--text-muted)]">Localização</dt>
                    <dd class="font-semibold text-[var(--text-body)]">
                      {{ formatBaseLocation(base) }}
                    </dd>
                  </div>
                </dl>
              </li>
            }
          </ul>
        </lmd-state-view>
      </section>

      <section
        id="pedir-abraco"
        aria-labelledby="pedir-abraco-heading"
        class="rounded-[var(--hero-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] sm:p-8"
      >
        <div class="mx-auto max-w-3xl space-y-6">
          <div class="space-y-2">
            <p class="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">
              Participe do próximo episódio
            </p>
            <h2 id="pedir-abraco-heading" class="text-2xl font-extrabold text-[var(--text-primary)]">
              Pedir um Abraço
            </h2>
            <p class="text-sm text-[var(--text-body)]">
              Envie os dados institucionais da sua Base Teen para entrar na fila do roteiro das gravações do &#64;Lamed148.
            </p>
          </div>

          <div
            role="note"
            class="rounded-2xl border border-[var(--brand-accent)] bg-[var(--bg-surface-warm)] p-4 text-sm text-[var(--text-primary)]"
          >
            <strong class="font-extrabold">Privacidade &amp; LGPD (Art. 14):</strong>
            Informe apenas os dados da Base/Igreja — não inclua nome pessoal, telefone, WhatsApp ou e-mail na mensagem.
          </div>

          @if (requestSuccessId()) {
            <div
              role="status"
              data-testid="hug-request-success"
              class="rounded-2xl border border-[var(--status-success)] bg-[var(--bg-surface-warm)] p-4 text-sm text-[var(--text-primary)]"
            >
              <p class="font-extrabold">Pedido registrado na fila de gravação!</p>
              <p class="mt-1">
                Protocolo institucional:
                <span class="tabular-nums font-mono font-bold">{{ requestSuccessId() }}</span>.
                Nenhum dado pessoal foi armazenado.
              </p>
            </div>
          }

          @if (requestError()) {
            <div
              role="alert"
              data-testid="hug-request-error"
              class="rounded-2xl border border-[var(--status-danger)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-primary)]"
            >
              <p class="font-extrabold">Não foi possível enviar o pedido</p>
              <p class="mt-1 text-[var(--text-body)]">{{ requestError() }}</p>
            </div>
          }

          <form
            data-testid="hug-request-form"
            [formGroup]="hugForm"
            (ngSubmit)="onSubmitRequest()"
            novalidate
            class="space-y-4"
          >
            <div class="abracos-hp" aria-hidden="true">
              <label for="hug-hp">Não preencha este campo</label>
              <input
                id="hug-hp"
                type="text"
                formControlName="honeypot"
                tabindex="-1"
                autocomplete="off"
              />
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div class="space-y-1.5" [class.lmd-field-shake]="shakeActive()">
                <label for="hug-base-name" class="block text-sm font-bold text-[var(--text-primary)]">
                  Nome da Base Teen <span aria-hidden="true" class="text-[var(--status-danger)]">*</span>
                </label>
                <input
                  id="hug-base-name"
                  type="text"
                  formControlName="base_name"
                  maxlength="120"
                  placeholder="Ex.: Base Alfa"
                  [attr.aria-invalid]="isFieldInvalid('base_name') ? 'true' : null"
                  [attr.aria-describedby]="isFieldInvalid('base_name') ? 'hug-base-name-err' : null"
                  class="min-h-[48px] w-full rounded-xl border bg-[var(--bg-surface)] px-4 text-base text-[var(--text-primary)]"
                  [class.border-[var(--status-danger)]]="isFieldInvalid('base_name')"
                  [class.border-[var(--border-strong)]]="!isFieldInvalid('base_name')"
                />
                @if (isFieldInvalid('base_name')) {
                  <p id="hug-base-name-err" class="flex items-center gap-1.5 text-xs font-bold text-[var(--status-danger)]">
                    <span aria-hidden="true">!</span>
                    <span>Informe o nome da Base Teen.</span>
                  </p>
                }
              </div>

              <div class="space-y-1.5">
                <label for="hug-church" class="block text-sm font-bold text-[var(--text-primary)]">
                  Igreja ou Distrito (opcional)
                </label>
                <input
                  id="hug-church"
                  type="text"
                  formControlName="church_or_district"
                  maxlength="150"
                  placeholder="Ex.: IASD Central"
                  class="min-h-[48px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-base text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div class="grid gap-4 sm:grid-cols-3">
              <div class="space-y-1.5" [class.lmd-field-shake]="shakeActive()">
                <label for="hug-city" class="block text-sm font-bold text-[var(--text-primary)]">
                  Cidade <span aria-hidden="true" class="text-[var(--status-danger)]">*</span>
                </label>
                <input
                  id="hug-city"
                  type="text"
                  formControlName="city"
                  maxlength="100"
                  placeholder="Ex.: Campinas"
                  [attr.aria-invalid]="isFieldInvalid('city') ? 'true' : null"
                  [attr.aria-describedby]="isFieldInvalid('city') ? 'hug-city-err' : null"
                  class="min-h-[48px] w-full rounded-xl border bg-[var(--bg-surface)] px-4 text-base text-[var(--text-primary)]"
                  [class.border-[var(--status-danger)]]="isFieldInvalid('city')"
                  [class.border-[var(--border-strong)]]="!isFieldInvalid('city')"
                />
                @if (isFieldInvalid('city')) {
                  <p id="hug-city-err" class="flex items-center gap-1.5 text-xs font-bold text-[var(--status-danger)]">
                    <span aria-hidden="true">!</span>
                    <span>Informe a cidade da base.</span>
                  </p>
                }
              </div>

              <div class="space-y-1.5" [class.lmd-field-shake]="shakeActive()">
                <label for="hug-country-code" class="block text-sm font-bold text-[var(--text-primary)]">
                  País (ISO) <span aria-hidden="true" class="text-[var(--status-danger)]">*</span>
                </label>
                <input
                  id="hug-country-code"
                  type="text"
                  formControlName="country_code"
                  maxlength="2"
                  placeholder="BR"
                  [attr.aria-invalid]="isFieldInvalid('country_code') ? 'true' : null"
                  [attr.aria-describedby]="isFieldInvalid('country_code') ? 'hug-country-err' : null"
                  class="min-h-[48px] w-full rounded-xl border bg-[var(--bg-surface)] px-4 text-base uppercase text-[var(--text-primary)]"
                  [class.border-[var(--status-danger)]]="isFieldInvalid('country_code')"
                  [class.border-[var(--border-strong)]]="!isFieldInvalid('country_code')"
                />
                @if (isFieldInvalid('country_code')) {
                  <p id="hug-country-err" class="flex items-center gap-1.5 text-xs font-bold text-[var(--status-danger)]">
                    <span aria-hidden="true">!</span>
                    <span>Informe o código ISO de 2 letras (ex.: BR, PT).</span>
                  </p>
                }
              </div>

              <div class="space-y-1.5" [class.lmd-field-shake]="shakeActive()">
                <label for="hug-state-code" class="block text-sm font-bold text-[var(--text-primary)]">
                  @if (isBrazilRequest()) {
                    UF <span aria-hidden="true" class="text-[var(--status-danger)]">*</span>
                  } @else {
                    Estado / Região (opcional)
                  }
                </label>
                @if (isBrazilRequest()) {
                  <select
                    id="hug-state-code"
                    formControlName="state_code"
                    [attr.aria-invalid]="isFieldInvalid('state_code') ? 'true' : null"
                    [attr.aria-describedby]="isFieldInvalid('state_code') ? 'hug-state-err' : null"
                    class="min-h-[48px] w-full rounded-xl border bg-[var(--bg-surface)] px-4 text-base text-[var(--text-primary)]"
                    [class.border-[var(--status-danger)]]="isFieldInvalid('state_code')"
                    [class.border-[var(--border-strong)]]="!isFieldInvalid('state_code')"
                  >
                    <option value="">Selecione a UF</option>
                    @for (state of brazilStates; track state.code) {
                      <option [value]="state.code">{{ state.code }} — {{ state.name }}</option>
                    }
                  </select>
                } @else {
                  <input
                    id="hug-state-code"
                    type="text"
                    formControlName="state_code"
                    maxlength="20"
                    placeholder="Ex.: Lisboa, FL"
                    class="min-h-[48px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-base text-[var(--text-primary)]"
                  />
                }
                @if (isFieldInvalid('state_code')) {
                  <p id="hug-state-err" class="flex items-center gap-1.5 text-xs font-bold text-[var(--status-danger)]">
                    <span aria-hidden="true">!</span>
                    <span>Selecione uma das 27 UFs brasileiras.</span>
                  </p>
                }
              </div>
            </div>

            <div class="space-y-1.5" [class.lmd-field-shake]="shakeActive()">
              <div class="flex items-center justify-between gap-2">
                <label for="hug-message" class="block text-sm font-bold text-[var(--text-primary)]">
                  Mensagem para a gravação <span aria-hidden="true" class="text-[var(--status-danger)]">*</span>
                </label>
                <span class="tabular-nums text-xs font-bold text-[var(--text-muted)]">
                  {{ messageLength() }} / 300
                </span>
              </div>
              <textarea
                id="hug-message"
                formControlName="message"
                rows="3"
                maxlength="300"
                placeholder="Ex.: Manda um abraço para os adolescentes da nossa Base!"
                [attr.aria-invalid]="isFieldInvalid('message') ? 'true' : null"
                [attr.aria-describedby]="isFieldInvalid('message') ? 'hug-message-err' : null"
                class="w-full rounded-xl border bg-[var(--bg-surface)] p-3.5 text-base text-[var(--text-primary)]"
                [class.border-[var(--status-danger)]]="isFieldInvalid('message')"
                [class.border-[var(--border-strong)]]="!isFieldInvalid('message')"
              ></textarea>
              @if (isFieldInvalid('message')) {
                <p id="hug-message-err" class="flex items-center gap-1.5 text-xs font-bold text-[var(--status-danger)]">
                  <span aria-hidden="true">!</span>
                  <span>Escreva uma mensagem institucional (até 300 caracteres).</span>
                </p>
              }
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p class="text-xs text-[var(--text-muted)]">
                Campos marcados com * são obrigatórios.
              </p>

              <lmd-pill-button
                type="submit"
                variant="amber"
                size="lg"
                [loading]="submitting()"
                ariaLabel="Enviar pedido de abraço para a fila"
              >
                Enviar Pedido de Abraço
              </lmd-pill-button>
            </div>
          </form>
        </div>
      </section>
    </div>
  `,
})
export class AbracosPageComponent implements OnInit {
  private readonly teenBasesService = inject(TeenBasesService);
  private readonly seoService = inject(SeoService);
  private readonly toastService = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private readonly rankingTrigger$ = new Subject<void>();

  readonly brazilStates = BRAZIL_STATES;
  readonly breadcrumbs: BreadcrumbItem[] = [
    { label: 'Início', url: '/' },
    { label: 'Abraços' },
  ];

  readonly kpis = signal<TeenBasesKpis | null>(null);
  readonly kpisError = signal<string | null>(null);

  readonly rankingBases = signal<readonly TeenBaseItem[]>([]);
  readonly allBases = signal<readonly TeenBaseItem[]>([]);
  readonly rankingLoading = signal<boolean>(true);
  readonly rankingErrorCode = signal<number | string | null>(null);
  readonly rankingErrorDetail = signal<string>('');

  readonly selectedUf = signal<string | null>(null);
  readonly selectedCountry = signal<string | null>(null);
  readonly searchTerm = signal<string>('');

  readonly submitAttempted = signal<boolean>(false);
  readonly shakeActive = signal<boolean>(false);
  readonly submitting = signal<boolean>(false);
  readonly requestSuccessId = signal<string | null>(null);
  readonly requestError = signal<string | null>(null);

  readonly hugForm = this.fb.nonNullable.group(
    {
      base_name: ['', [Validators.required, Validators.maxLength(120)]],
      church_or_district: ['', [Validators.maxLength(150)]],
      city: ['', [Validators.required, Validators.maxLength(100)]],
      country_code: ['BR', [Validators.required, Validators.pattern(/^[a-zA-Z]{2}$/)]],
      state_code: [''],
      message: ['', [Validators.required, Validators.maxLength(300)]],
      honeypot: [''],
    },
    { validators: [this.brazilStateValidator] },
  );

  readonly ufCounts = computed<Readonly<Record<string, number>>>(() => this.kpis()?.uf_counts ?? {});

  readonly ufBaseCounts = computed<Readonly<Record<string, number>>>(() => {
    const counts: Record<string, number> = {};
    for (const base of this.allBases()) {
      if (base.country_code?.toUpperCase() === 'BR' && base.state_code) {
        const uf = base.state_code.toUpperCase();
        counts[uf] = (counts[uf] ?? 0) + 1;
      }
    }
    return counts;
  });

  readonly internationalEntries = computed<readonly InternationalEntry[]>(() => {
    const raw = this.kpis()?.international_counts ?? {};
    return Object.entries(raw)
      .filter(([code, hugs]) => code.toUpperCase() !== 'BR' && hugs > 0)
      .map(([code, hugs]) => ({
        code: code.toUpperCase(),
        name: formatCountryName(code),
        hugs,
      }))
      .sort((a, b) => b.hugs - a.hugs || a.name.localeCompare(b.name));
  });

  readonly podiumBases = computed<readonly TeenBaseItem[]>(() =>
    [...this.allBases()].sort((a, b) => b.hugs_count - a.hugs_count).slice(0, 3),
  );

  readonly hasActiveFilters = computed(
    () => Boolean(this.selectedUf() || this.selectedCountry() || this.searchTerm().trim()),
  );

  readonly rankingViewState = computed<ViewState>(() => {
    if (this.rankingLoading() && this.rankingBases().length === 0) {
      return 'loading';
    }
    if (this.rankingErrorCode() !== null && this.rankingBases().length === 0) {
      return 'error';
    }
    if (this.rankingBases().length === 0) {
      return 'empty';
    }
    return 'success';
  });

  readonly emptyDescription = computed(() =>
    this.hasActiveFilters()
      ? 'Nenhuma base encontrada para os filtros selecionados. Tente limpar os filtros.'
      : 'Ainda não há bases teen cadastradas no ranking.',
  );

  readonly isBrazilRequest = signal<boolean>(true);
  readonly messageLength = signal<number>(0);

  constructor() {
    this.hugForm.controls.country_code.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => {
        this.isBrazilRequest.set(val.trim().toUpperCase() === 'BR');
        this.hugForm.updateValueAndValidity({ emitEvent: false });
      });

    this.hugForm.controls.message.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => {
        this.messageLength.set(val.length);
      });

    this.rankingTrigger$
      .pipe(
        tap(() => {
          this.rankingLoading.set(true);
          this.rankingErrorCode.set(null);
          this.rankingErrorDetail.set('');
        }),
        switchMap(() =>
          this.teenBasesService.getRanking(this.buildRankingParams()).pipe(
            catchError((err: unknown) => {
              this.handleRankingError(err);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        const items = this.normalizeRankingResponse(res);
        this.rankingBases.set(items);
        if (!this.hasActiveFilters()) {
          this.allBases.set(items);
        }
        this.rankingLoading.set(false);
      });
  }

  ngOnInit(): void {
    const initialUf = this.route?.snapshot.queryParams['uf'];
    if (typeof initialUf === 'string' && BRAZILIAN_UF_SET.has(initialUf.trim().toUpperCase())) {
      this.selectedUf.set(initialUf.trim().toUpperCase());
    }

    const initialQuery = this.route?.snapshot.queryParams['q'];
    if (typeof initialQuery === 'string' && initialQuery.trim()) {
      this.searchTerm.set(initialQuery.trim());
    }

    this.syncSeo();
    this.loadKpis();
    this.rankingTrigger$.next();
  }

  onUfSelected(uf: string | null): void {
    const normalized = uf ? uf.trim().toUpperCase() : null;
    this.selectedUf.set(normalized);
    if (normalized) {
      this.selectedCountry.set('BR');
    } else if (this.selectedCountry() === 'BR') {
      this.selectedCountry.set(null);
    }
    this.rankingTrigger$.next();
  }

  onUfSelectChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value.trim();
    this.onUfSelected(value || null);
  }

  onCountrySelected(code: string | null): void {
    const normalized = code ? code.trim().toUpperCase() : null;
    const next = normalized && this.selectedCountry() === normalized ? null : normalized;
    this.selectedCountry.set(next);
    if (next && next !== 'BR') {
      this.selectedUf.set(null);
    }
    this.rankingTrigger$.next();
  }

  onCountrySelectChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value.trim().toUpperCase();
    this.selectedCountry.set(value || null);
    if (value && value !== 'BR') {
      this.selectedUf.set(null);
    }
    this.rankingTrigger$.next();
  }

  onSearchChange(term: string): void {
    const normalized = term.trim();
    if (this.searchTerm() === normalized) {
      return;
    }
    this.searchTerm.set(normalized);
    this.rankingTrigger$.next();
  }

  filterByBaseLocation(base: TeenBaseItem): void {
    if (base.country_code.toUpperCase() === 'BR' && base.state_code) {
      this.onUfSelected(base.state_code);
      return;
    }
    this.onCountrySelected(base.country_code);
  }

  resetFilters(): void {
    this.selectedUf.set(null);
    this.selectedCountry.set(null);
    this.searchTerm.set('');
    this.rankingTrigger$.next();
  }

  reloadRanking(): void {
    this.rankingTrigger$.next();
  }

  podiumPositionLabel(index: number): string {
    return `${index + 1}º Lugar`;
  }

  formatBaseLocation(base: TeenBaseItem): string {
    const country = base.country_code?.toUpperCase() || 'BR';
    if (country === 'BR') {
      return base.state_code ? `${base.city} · ${base.state_code.toUpperCase()}` : base.city;
    }
    const region = base.state_code ? `${base.state_code}, ` : '';
    return `${base.city} · ${region}${formatCountryName(country)}`;
  }

  isFieldInvalid(controlName: string): boolean {
    if (controlName === 'state_code' && this.isBrazilRequest() && this.hugForm.hasError('invalidUf')) {
      const ctrl = this.hugForm.controls.state_code;
      return Boolean(this.submitAttempted() || ctrl.touched);
    }
    const control = this.hugForm.get(controlName);
    if (!control) {
      return false;
    }
    return control.invalid && Boolean(this.submitAttempted() || control.touched);
  }

  scrollToRequestForm(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const section = this.document.getElementById('pedir-abraco');
    section?.scrollIntoView({ behavior: this.prefersReducedMotion() ? 'auto' : 'smooth' });
    this.document.getElementById('hug-base-name')?.focus();
  }

  onSubmitRequest(): void {
    this.submitAttempted.set(true);
    this.requestError.set(null);
    this.requestSuccessId.set(null);
    this.hugForm.markAllAsTouched();
    this.hugForm.updateValueAndValidity();

    if (this.hugForm.invalid) {
      this.triggerGuidedRecovery();
      return;
    }

    const raw = this.hugForm.getRawValue();
    const countryCode = raw.country_code.trim().toUpperCase();
    const stateCode = raw.state_code.trim().toUpperCase();
    const church = raw.church_or_district.trim();
    const honeypot = raw.honeypot;

    const payload: CreateHugRequestPayload & { honeypot?: string } = {
      base_name: raw.base_name.trim(),
      ...(church ? { church_or_district: church } : {}),
      city: raw.city.trim(),
      ...(stateCode ? { state_code: stateCode } : {}),
      country_code: countryCode,
      message: raw.message.trim(),
      ...(honeypot ? { honeypot } : {}),
    };

    this.submitting.set(true);
    this.teenBasesService
      .createHugRequest(payload)
      .pipe(
        catchError((err: unknown) => {
          this.handleSubmitError(err);
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        this.submitting.set(false);
        if (!res) {
          return;
        }
        this.requestSuccessId.set(res.id);
        this.submitAttempted.set(false);
        this.hugForm.reset({
          base_name: '',
          church_or_district: '',
          city: '',
          country_code: 'BR',
          state_code: '',
          message: '',
          honeypot: '',
        });
        this.isBrazilRequest.set(true);
        this.messageLength.set(0);
        this.toastService.success('Pedido de abraço enviado para a fila do @Lamed148!');
      });
  }

  private loadKpis(): void {
    this.teenBasesService
      .getKpis()
      .pipe(
        catchError(() => {
          this.kpisError.set('Não foi possível carregar os indicadores de abraços.');
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((data) => {
        this.kpis.set(data);
        this.kpisError.set(null);
      });
  }

  private buildRankingParams(): TeenBaseRankingParams {
    const uf = this.selectedUf();
    const country = this.selectedCountry();
    const q = this.searchTerm();

    return {
      limit: DEFAULT_RANKING_LIMIT,
      ...(uf ? { uf } : {}),
      ...(country ? { country_code: country } : {}),
      ...(q ? { q } : {}),
    };
  }

  private normalizeRankingResponse(
    res: TeenBaseRankingResponse | readonly TeenBaseItem[],
  ): readonly TeenBaseItem[] {
    if (Array.isArray(res)) {
      return res;
    }
    return (res as TeenBaseRankingResponse).items ?? [];
  }

  private handleRankingError(err: unknown): void {
    this.rankingLoading.set(false);
    if (err instanceof HttpErrorResponse) {
      this.rankingErrorCode.set(err.status || 503);
      this.rankingErrorDetail.set('O ranking de bases teen está temporariamente indisponível.');
      return;
    }
    this.rankingErrorCode.set('500');
    this.rankingErrorDetail.set('Erro inesperado ao carregar o ranking de bases teen.');
  }

  private handleSubmitError(err: unknown): void {
    let message = 'Não foi possível registrar seu pedido agora. Tente novamente em instantes.';
    if (err instanceof HttpErrorResponse) {
      if (err.status === 429) {
        message = 'Muitas solicitações seguidas. Aguarde alguns segundos antes de tentar novamente.';
      } else if (err.status === 401 || err.status === 403) {
        message = 'Verificação de segurança App Check inválida ou expirada. Recarregue a página.';
      } else if (err.error && typeof err.error === 'object' && 'detail' in err.error) {
        message = String((err.error as { detail: unknown }).detail);
      }
    }
    this.requestError.set(message);
    this.toastService.danger(message);
  }

  private triggerGuidedRecovery(): void {
    this.shakeActive.set(false);
    setTimeout(() => this.shakeActive.set(true), 0);

    const firstInvalid = HUG_FORM_FIELDS.find((field) => {
      if (field.controlName === 'state_code' && this.hugForm.hasError('invalidUf')) {
        return true;
      }
      return this.hugForm.get(field.controlName)?.invalid;
    });

    if (firstInvalid) {
      this.toastService.warning(`Verifique o campo obrigatório: ${firstInvalid.label}.`);
      const targetEl = this.document.getElementById(firstInvalid.elementId);
      if (targetEl) {
        if (typeof targetEl.scrollIntoView === 'function') {
          targetEl.scrollIntoView({
            behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'center',
          });
        }
        targetEl.focus();
      }
    }
  }

  private brazilStateValidator(group: AbstractControl): ValidationErrors | null {
    const country = String(group.get('country_code')?.value ?? 'BR')
      .trim()
      .toUpperCase();
    const state = String(group.get('state_code')?.value ?? '')
      .trim()
      .toUpperCase();
    if (country === 'BR' && !BRAZILIAN_UF_SET.has(state)) {
      return { invalidUf: true };
    }
    return null;
  }

  private prefersReducedMotion(): boolean {
    if (!isPlatformBrowser(this.platformId) || typeof window.matchMedia !== 'function') {
      return true;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private syncSeo(): void {
    const jsonLd: JsonLdPayload = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Abraços & Ranking Teen — Lamed Estudos Bíblicos',
      description:
        'Mapa coroplético das 27 UFs do Brasil, abraços internacionais, Pódio Top 3 e ranking pesquisável das Bases Teen.',
      url: `${SITE_ORIGIN}/abracos`,
      isPartOf: {
        '@type': 'WebSite',
        name: 'Lamed — Estudos Bíblicos',
        url: SITE_ORIGIN,
      },
    };

    this.seoService.update({
      title: 'Abraços & Ranking Teen — Lamed Estudos Bíblicos',
      description:
        'Confira o mapa interativo dos abraços do @Lamed148 pelas 27 UFs do Brasil e pelo mundo, o Pódio Top 3 e peça um abraço para a sua Base Teen.',
      path: '/abracos',
      keywords: ['Abraços Lamed', 'Bases Teen', 'Ranking Teen', 'Lamed148'],
      jsonLd,
    });
  }
}
