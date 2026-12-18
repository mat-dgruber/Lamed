import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { TeenBasesKpis } from '../../../core/services/teen-bases.service';
import { CountUpComponent, RevealDirective } from '../../../shared/ui';
import { BRAZIL_MAP_VIEWBOX, BRAZIL_STATES } from '../../abracos/abracos.constants';
import { TEAM_AVATARS } from '../home-formatters.utils';

@Component({
  selector: 'lmd-home-community-apoie',
  standalone: true,
  imports: [RouterLink, CountUpComponent, RevealDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-apoie-container {
      container-type: inline-size;
    }

    @container (min-width: 720px) {
      .lmd-apoie-grid {
        grid-template-columns: repeat(12, minmax(0, 1fr));
      }
      .lmd-apoie-copy {
        grid-column: span 7 / span 7;
      }
      .lmd-apoie-team {
        grid-column: span 5 / span 5;
      }
    }
  `,
  template: `
    <div class="mx-auto max-w-6xl space-y-16 px-4 sm:px-6 lg:px-8">
      <!-- FAIXA 5: MAPA DE ABRAÇOS / BASES TEEN -->
      <section lmdReveal aria-labelledby="home-abracos-title" class="relative">
        <svg
          [attr.viewBox]="brazilViewBox"
          aria-hidden="true"
          focusable="false"
          class="pointer-events-none absolute right-0 top-0 hidden h-full w-[min(48%,420px)] text-[var(--border-strong)] opacity-30 sm:block"
        >
          @for (state of brazilStates; track state.code) {
            <path [attr.d]="state.path" fill="currentColor" />
          }
        </svg>

        <div class="relative flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-8 sm:flex-row sm:items-end">
          <div class="space-y-2.5">
            <h2
              id="home-abracos-title"
              class="font-serif text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)] [text-wrap:balance] sm:text-4xl"
            >
              Mapa de Abraços
            </h2>
            <p class="reading-measure text-sm leading-relaxed text-[var(--text-body)] [text-wrap:pretty] sm:text-base">
              Todo sábado, bases adolescentes espalhadas pelo Brasil e pelo mundo recebem um abraço
              nos vídeos do Lamed. Veja o mapa ou cadastre sua classe.
            </p>
          </div>
          <a
            routerLink="/abracos"
            class="inline-flex min-h-[48px] w-full shrink-0 items-center justify-center rounded-full bg-[var(--lamed-wine-800)] px-6 py-2.5 text-sm font-extrabold text-[#fffaf2] transition-colors hover:bg-[var(--lamed-wine-700)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-action)] active:opacity-85 sm:w-auto"
          >
            Abrir Mapa de Abraços →
          </a>
        </div>

        @if (abracosKpis(); as kpis) {
          <dl class="grid grid-cols-2 gap-6 py-8 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-[var(--border-subtle)]">
            <div class="sm:px-6 sm:first:pl-0">
              <dt class="text-xs font-bold text-[var(--text-muted)]">Abraços enviados</dt>
              <dd class="tabular-nums mt-1 font-serif text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
                <lmd-count-up [value]="kpis.total_hugs" />
              </dd>
            </div>
            <div class="sm:px-6">
              <dt class="text-xs font-bold text-[var(--text-muted)]">Bases Teen</dt>
              <dd class="tabular-nums mt-1 font-serif text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
                <lmd-count-up [value]="kpis.total_bases" />
              </dd>
            </div>
            <div class="sm:px-6">
              <dt class="text-xs font-bold text-[var(--text-muted)]">Estados (UF)</dt>
              <dd class="tabular-nums mt-1 font-serif text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
                <lmd-count-up [value]="kpis.ufs_reached" suffix=" / 27" />
              </dd>
            </div>
            <div class="sm:px-6">
              <dt class="text-xs font-bold text-[var(--text-muted)]">Países</dt>
              <dd class="tabular-nums mt-1 font-serif text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
                <lmd-count-up [value]="kpis.countries_reached" />
              </dd>
            </div>
          </dl>
        } @else {
          <p class="py-6 text-sm font-bold text-[var(--text-muted)]">
            Indicadores em atualização — acesse o Mapa de Abraços para ver as bases cadastradas.
          </p>
        }
      </section>

      <!-- FAIXA 6: APOIE O MINISTÉRIO + QUEM FAZ O LAMED -->
      <section lmdReveal aria-labelledby="home-apoie-title" data-home-apoie class="lmd-apoie-container">
        <div class="lmd-apoie-grid grid grid-cols-1 gap-6">
          <div
            class="lmd-apoie-copy flex min-w-0 flex-col justify-between gap-8 rounded-2xl bg-[var(--lamed-wine-800)] p-6 sm:p-8 lg:p-10"
          >
            <div class="space-y-4">
              <h2
                id="home-apoie-title"
                class="font-serif text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-on-wine)] [text-wrap:balance] sm:text-3xl"
              >
                Apoie o Lamed
              </h2>

              <p class="reading-measure text-sm leading-relaxed text-[var(--text-on-wine)] [text-wrap:pretty] sm:text-base">
                Todo o conteúdo do Lamed é 100% gratuito para adolescentes, jovens e professores.
                Com transparência total: <strong class="tabular-nums text-[#fbbf24]">55%</strong>
                dos recursos são destinados a projetos sociais e missionários e
                <strong class="tabular-nums text-[#fbbf24]">45%</strong> mantêm a operação
                e produção de novos estudos.
                Não divulgamos chaves PIX fora da página oficial de apoio.
              </p>
            </div>

            <a
              routerLink="/apoie"
              class="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#fbbf24] px-6 py-2.5 text-sm font-extrabold text-[#54010a] transition-colors hover:bg-[#fcd34d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fffaf2] active:opacity-85 sm:w-auto sm:self-start"
            >
              Apoiar o Ministério →
            </a>
          </div>

          <div
            class="lmd-apoie-team flex min-w-0 flex-col justify-between gap-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-6 sm:p-8"
          >
            <div class="space-y-4">
            <h3 class="text-sm font-extrabold text-[var(--text-primary)]">
              Quem faz o Lamed acontecer
            </h3>
            <ul class="grid grid-cols-2 gap-3 sm:grid-cols-2">
              @for (member of teamAvatars; track member.name) {
                <li class="flex items-center gap-3">
                  <img
                    [src]="member.photoUrl"
                    [alt]="member.name + ' — ' + member.role"
                    width="44"
                    height="44"
                    loading="lazy"
                    decoding="async"
                    class="h-11 w-11 shrink-0 rounded-full border border-[var(--border-subtle)] object-cover"
                  />
                  <div class="min-w-0">
                    <p class="truncate text-sm font-extrabold text-[var(--text-primary)]">
                      {{ member.name }}
                    </p>
                    <p class="truncate text-xs text-[var(--text-muted)]">
                      {{ member.role }}
                    </p>
                  </div>
                </li>
              }
            </ul>
            </div>

            <a
              routerLink="/sobre"
              class="inline-flex min-h-[48px] w-full items-center justify-center rounded-full border border-[var(--border-strong)] px-6 py-2.5 text-sm font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-action)] active:opacity-85 sm:w-auto sm:self-start"
            >
              Conhecer a história e a equipe →
            </a>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class HomeCommunityApoieComponent {
  readonly abracosKpis = input<TeenBasesKpis | null>(null);
  readonly teamAvatars = TEAM_AVATARS;
  readonly brazilStates = BRAZIL_STATES;
  readonly brazilViewBox = BRAZIL_MAP_VIEWBOX;
}
