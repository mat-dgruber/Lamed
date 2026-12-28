import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LAMED_NAV_LINKS } from '../../../core/layout/lamed-navigation.constants';
import { BRAZIL_MAP_VIEWBOX, BRAZIL_STATES } from '../../abracos/abracos.constants';
import type { ArticleSummary } from '../../../core/services/article.service';
import type { BundleDetail, BundleSummary } from '../../../core/services/bundle.service';
import type { HomeStats } from '../../../core/services/home.service';
import type { TeenBasesKpis } from '../../../core/services/teen-bases.service';
import { CountUpComponent, DrawerComponent, PillButtonComponent, ThemeSwitcherComponent } from '../../../shared/ui';
import { VerticalSwitcherComponent } from '../../../shared/ui/vertical-switcher/vertical-switcher.component';
import {
  articleCoverUrl,
  bundleCoverCandidates,
  HOME_ARTICLE_FALLBACK_URL,
  HOME_COVER_FALLBACK_URL,
  HOME_VIDEO_FALLBACK_URL,
  youtubeThumbUrl,
} from '../home-formatters.utils';

@Component({
  selector: 'lmd-home-hero',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, CountUpComponent, DrawerComponent, PillButtonComponent, ThemeSwitcherComponent, VerticalSwitcherComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-home-chassis {
      --chassis-bg: var(--lamed-wine-800, #7a020f);
      --chassis-card: var(--bg-surface, #ffffff);
      --chassis-ink: var(--lamed-wine-800, #7a020f);
      --chassis-detail: var(--lamed-earth-900, #2c1e10);
      --chassis-muted: var(--text-muted, #6b5a48);
      --chassis-on-dark: var(--lamed-parchment-50, #fffaf2);
      --chassis-accent: var(--brand-action, #f8941b);
    }

    :host-context([data-theme='dark']) .lmd-home-chassis {
      --chassis-bg: #54010a;
      --chassis-card: var(--lamed-earth-900, #2c1e10);
      --chassis-ink: var(--lamed-parchment-50, #fffaf2);
      --chassis-detail: var(--lamed-parchment-50, #fffaf2);
      --chassis-muted: #d6c5b3;
    }

    :host-context([data-theme='high-contrast']) .lmd-home-chassis {
      --chassis-bg: #000000;
      --chassis-card: #111111;
      --chassis-ink: #ffffff;
      --chassis-detail: #ffffff;
      --chassis-muted: #facc15;
      --chassis-accent: #facc15;
    }

    .lmd-stamp-spin {
      animation: lmd-spin-slow 24s linear infinite;
    }

    @keyframes lmd-spin-slow {
      from {
        transform: rotate(0deg);
      }
      to {
        transform: rotate(360deg);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-stamp-spin {
        animation: none;
      }
    }
  `,
  template: `
    <div
      class="lmd-home-chassis flex min-h-[100dvh] w-full flex-col justify-between bg-[var(--chassis-bg)] p-2.5 pt-[calc(0.65rem+env(safe-area-inset-top,0px))] sm:p-4 lg:p-4 xl:p-5"
    >
      <div class="mx-auto flex w-full max-w-[1600px] flex-1 flex-col justify-between">
        <!-- PEÇA 1: CABEÇALHO UNIFICADO + HERO (SLOGAN + CAPA DA LIÇÃO EM DESTAQUE) -->
        <section aria-labelledby="home-hero-title" class="relative flex flex-1 flex-col">
          <header class="flex items-end justify-between gap-3">
            <!-- Aba Folder-Tab Esquerda com Logo -->
            <div class="flex shrink-0 items-end">
              <a
                routerLink="/"
                aria-label="Lamed — Página inicial"
                class="inline-flex h-[48px] items-center gap-2 rounded-tl-[20px] bg-[var(--chassis-card)] pl-4 pr-3 font-extrabold tracking-tight text-[var(--chassis-ink)] sm:h-[54px] sm:gap-2.5 sm:rounded-tl-[22px] sm:pl-7 sm:pr-6"
              >
                <img
                  src="/assets/brand/lamed-logo.png"
                  alt="Logo Lamed"
                  width="32"
                  height="32"
                  style="view-transition-name: lmd-logo"
                  class="h-7 w-7 rounded-full bg-[var(--lamed-parchment-50)] object-cover sm:h-8 sm:w-8"
                />
                <span class="text-lg font-extrabold tracking-tight sm:text-xl">Lamed</span>
              </a>
              <svg
                class="-ml-[1px] block h-[48px] w-[42px] shrink-0 sm:h-[54px] sm:w-[54px]"
                viewBox="0 0 56 54"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M0 0 H10 C17 0 21 4 25 11 L43 43 C47 50 51 54 56 54 H0 Z"
                  fill="var(--chassis-card)"
                />
              </svg>
            </div>

            <!-- Navegação principal em alta visibilidade sobre o chassi vinho -->
            <nav
              aria-label="Navegação principal"
              class="hidden items-center gap-1 pb-2 xl:flex xl:gap-2"
            >
              @for (link of navLinks; track link.path) {
                <a
                  [routerLink]="link.path"
                  routerLinkActive="bg-white/15 text-[#fbbf24]"
                  [routerLinkActiveOptions]="{ exact: link.path === '/' }"
                  class="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-full px-3 text-sm font-extrabold tracking-wide text-[var(--chassis-on-dark)] transition-colors hover:bg-white/15 hover:text-[#fbbf24]"
                >
                  {{ link.label }}
                </a>
              }
              <lmd-vertical-switcher active="adolescentes" class="ml-1" />
            </nav>

            <!-- Ações direita: Ícone único de Tema + Pill Apoie (sm+) + Menu Mobile -->
            <div class="flex items-center gap-2 pb-1.5 sm:pb-2">
              <lmd-theme-switcher [iconOnly]="true" style="view-transition-name: lmd-theme-btn" />

              <a
                routerLink="/apoie"
                class="group hidden items-center gap-2 rounded-full bg-[var(--chassis-card)] py-1 pl-4 pr-1 text-xs font-extrabold uppercase tracking-wider text-[var(--chassis-ink)] transition-opacity hover:opacity-95 sm:inline-flex"
              >
                <span>Apoie</span>
                <span
                  class="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chassis-bg)] text-[var(--chassis-on-dark)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                  aria-hidden="true"
                >
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor">
                    <circle cx="3" cy="3" r="1.4" />
                    <circle cx="8" cy="3" r="1.4" />
                    <circle cx="13" cy="3" r="1.4" />
                    <circle cx="3" cy="8" r="1.4" />
                    <circle cx="8" cy="8" r="1.4" />
                    <circle cx="13" cy="8" r="1.4" />
                    <circle cx="3" cy="13" r="1.4" />
                    <circle cx="8" cy="13" r="1.4" />
                    <circle cx="13" cy="13" r="1.4" />
                  </svg>
                </span>
              </a>

              <button
                type="button"
                aria-label="Abrir menu de navegação"
                [attr.aria-expanded]="mobileMenuOpen()"
                (click)="mobileMenuOpen.set(true)"
                class="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/25 bg-white/10 text-[var(--chassis-on-dark)] transition-colors active:opacity-85 xl:hidden"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <line x1="4" x2="20" y1="6" y2="6" />
                  <line x1="4" x2="20" y1="12" y2="12" />
                  <line x1="4" x2="20" y1="18" y2="18" />
                </svg>
              </button>
            </div>
          </header>

          <!-- Drawer mobile completo (com seletor rotulado + CTA Apoie na zona do polegar) -->
          <lmd-drawer [(open)]="mobileMenuOpen" title="Menu Lamed" mode="auto" position="end">
            <nav aria-label="Menu móvel" class="flex flex-col gap-2 pb-[env(safe-area-inset-bottom,0px)]">
              <div class="mb-2 border-b border-[var(--border-subtle)] pb-3">
                <p class="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Público
                </p>
                <lmd-vertical-switcher
                  active="adolescentes"
                  surface="light"
                  (selected)="mobileMenuOpen.set(false)"
                />
              </div>
              @for (link of navLinks; track link.path) {
                <a
                  [routerLink]="link.path"
                  (click)="mobileMenuOpen.set(false)"
                  class="inline-flex min-h-[48px] items-center rounded-xl px-4 text-base font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                >
                  {{ link.label }}
                </a>
              }
              <div class="my-3 border-t border-[var(--border-subtle)] pt-4">
                <p class="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Tema Visual
                </p>
                <lmd-theme-switcher />
              </div>
              <lmd-pill-button
                routerLink="/apoie"
                variant="amber"
                [fullWidth]="true"
                (clicked)="mobileMenuOpen.set(false)"
              >
                Apoie o Ministério
              </lmd-pill-button>
            </nav>
          </lmd-drawer>

          <!-- Corpo Principal do Hero Card -->
          <div
            class="relative flex flex-1 flex-col justify-center rounded-tr-[20px] rounded-bl-[20px] rounded-br-[20px] bg-[var(--chassis-card)] px-5 py-6 sm:rounded-tr-[22px] sm:rounded-bl-[22px] sm:rounded-br-[22px] sm:px-9 sm:py-8 lg:rounded-br-none lg:py-6 lg:pb-0 xl:px-10 xl:pt-8"
          >
            <div class="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
              <!-- Coluna Esquerda: Slogan + Subtítulo Concreto + CTA Kit da Semana + Selo Giratório -->
              <div class="flex min-w-0 flex-col justify-between gap-5 lg:col-span-6 lg:pb-8">
                <div class="space-y-3.5">
                  <h1
                    id="home-hero-title"
                    class="font-serif text-[clamp(1.75rem,3.4vw,3.15rem)] font-extrabold uppercase leading-[1.06] tracking-[-0.02em] text-[var(--chassis-detail)] [text-wrap:balance]"
                  >
                    Onde você estuda a Bíblia de um jeito diferenciado
                  </h1>

                  <p class="max-w-[54ch] text-sm leading-relaxed text-[var(--chassis-muted)] [text-wrap:pretty] sm:text-base">
                    Estudos bíblicos gratuitos, kits semanais para Escola Sabatina Teen, artigos
                    exegéticos e vídeos para jovens e professores.
                  </p>
                </div>

                <!-- CTA Principal (w-full no mobile) + Selo Circular Chamativo (sm+) -->
                <div class="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div class="flex w-full items-center gap-2 sm:w-auto">
                    <a
                      [routerLink]="primaryCtaRoute()"
                      class="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[var(--chassis-bg)] px-7 py-2.5 text-sm font-extrabold tracking-wide text-[var(--chassis-on-dark)] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--lamed-wine-700)] active:opacity-85 sm:w-auto"
                    >
                      Acessar Kit da Semana
                    </a>
                    <a
                      [routerLink]="primaryCtaRoute()"
                      aria-label="Abrir recursos do kit da semana"
                      class="hidden h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full bg-[var(--chassis-bg)] text-[var(--chassis-on-dark)] transition-colors hover:bg-[var(--lamed-wine-700)] sm:inline-flex"
                    >
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <circle cx="3" cy="3" r="1.4" />
                        <circle cx="8" cy="3" r="1.4" />
                        <circle cx="13" cy="3" r="1.4" />
                        <circle cx="3" cy="8" r="1.4" />
                        <circle cx="8" cy="8" r="1.4" />
                        <circle cx="13" cy="8" r="1.4" />
                        <circle cx="3" cy="13" r="1.4" />
                        <circle cx="8" cy="13" r="1.4" />
                        <circle cx="13" cy="13" r="1.4" />
                      </svg>
                    </a>
                  </div>

                  <!-- Selo Circular Chamativo clicável (oculto em < 640px para economia vertical/GPU) -->
                  <a
                    [routerLink]="primaryCtaRoute()"
                    aria-label="100% gratuito — kit novo toda semana"
                    class="group relative hidden h-[104px] w-[104px] shrink-0 items-center justify-center rounded-full text-[var(--chassis-detail)] transition-colors hover:text-[var(--chassis-ink)] sm:flex lg:translate-y-3"
                  >
                    <svg viewBox="0 0 120 120" class="lmd-stamp-spin h-full w-full" aria-hidden="true">
                      <defs>
                        <path
                          id="home-stamp-circle"
                          d="M 60, 60 m -42, 0 a 42,42 0 1,1 84,0 a 42,42 0 1,1 -84,0"
                        />
                      </defs>
                      <text fill="currentColor" font-size="8.2" font-weight="800" letter-spacing="1.7">
                        <textPath href="#home-stamp-circle" startOffset="0%">
                          100% GRATUITO • KIT NOVO TODA SEMANA •
                        </textPath>
                      </text>
                    </svg>
                    <span
                      class="pointer-events-none absolute inset-0 flex items-center justify-center text-base font-extrabold text-[var(--chassis-ink)]"
                      aria-hidden="true"
                    >
                      ↗
                    </span>
                  </a>
                </div>
              </div>

              <!-- Coluna Direita: Capa da Lição em Destaque da Semana (LCP priority) -->
              <div class="relative z-10 min-w-0 lg:col-span-6 lg:-mb-[50px]">
                <a
                  [routerLink]="primaryCtaRoute()"
                  class="group relative block overflow-hidden rounded-[20px] border border-[var(--border-subtle)] bg-[var(--lamed-wine-800)] transition-[box-shadow,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--brand-action)] hover:ring-2 hover:ring-[var(--brand-action)] active:opacity-90"
                >
                  <img
                    [src]="coverUrl()"
                    (error)="onCoverError(coverUrl())"
                    width="1600"
                    height="1000"
                    [alt]="coverAlt()"
                    fetchpriority="high"
                    decoding="async"
                    class="aspect-[16/10] w-full object-cover"
                  />
                  <div
                    class="absolute inset-0 bg-gradient-to-t from-[#54010a]/92 via-[#54010a]/30 to-transparent"
                    aria-hidden="true"
                  ></div>
                  <div class="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                    <p class="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#fbbf24]">
                      Lição em Destaque da Semana
                    </p>
                    <p class="mt-1 line-clamp-2 font-serif text-base font-extrabold leading-snug text-[#fffaf2] sm:text-xl">
                      {{ latestBundle()?.title || 'Acompanhe o conteúdo da lição bíblica atual, com materiais completos de apoio e exposição temática.' }}
                    </p>
                  </div>
                </a>
              </div>
            </div>
          </div>

          <!-- Extensão Inferior Direita do Hero Card (degrau diagonal no desktop lg+) -->
          <div class="hidden lg:flex lg:items-start">
            <div class="w-[33%] shrink-0"></div>
            <svg
              class="-mr-[1px] -mt-[1px] block h-[64px] w-[56px] shrink-0"
              viewBox="0 0 56 68"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M0 0 H56 V68 H48 C40 68 36 63 32 55 L14 14 C10 5 6 0 0 0 Z"
                fill="var(--chassis-card)"
              />
            </svg>
            <div class="-mt-[1px] h-[64px] flex-1 rounded-br-[22px] bg-[var(--chassis-card)]"></div>
          </div>
        </section>

        <!-- PEÇA 2: SEGUNDO CARD ENCAIXADO (ARTIGOS, VÍDEOS, ABRAÇOS) -->
        <section aria-labelledby="home-explore-title" class="relative mt-3.5 lg:-mt-[50px]">
          <div class="hidden lg:flex lg:items-end">
            <div
              class="flex h-[64px] w-[calc(33%-19px)] shrink-0 items-center rounded-tl-[22px] bg-[var(--chassis-card)] pl-9 pt-2.5 xl:pl-10"
            >
              <span
                class="inline-flex items-center rounded-full border border-[var(--border-subtle)] px-3.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[var(--chassis-muted)]"
              >
                Acervo Lamed
              </span>
            </div>
            <svg
              class="-ml-[1px] block h-[64px] w-[56px] shrink-0"
              viewBox="0 0 56 68"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M0 0 H8 C16 0 20 5 24 13 L42 54 C46 63 50 68 56 68 H0 Z"
                fill="var(--chassis-card)"
              />
            </svg>
            <div class="flex-1"></div>
          </div>

          <div
            class="-mt-[1px] rounded-[20px] bg-[var(--chassis-card)] px-5 py-5 sm:rounded-[22px] sm:px-9 sm:py-6 lg:rounded-tl-none xl:px-10"
          >
            <div class="grid grid-cols-1 items-end gap-6 lg:grid-cols-12 lg:gap-6">
              <!-- Coluna Esquerda -->
              <div class="flex min-w-0 flex-col justify-between gap-4 lg:col-span-4">
                <div class="space-y-2.5">
                  <span
                    class="inline-flex items-center rounded-full border border-[var(--border-subtle)] px-3.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[var(--chassis-muted)] lg:hidden"
                  >
                    Acervo Lamed
                  </span>

                  <h2
                    id="home-explore-title"
                    class="font-serif text-xl font-extrabold uppercase leading-[1.08] tracking-[-0.02em] text-[var(--chassis-detail)] [text-wrap:balance] sm:text-2xl xl:text-[1.7rem]"
                  >
                    Estude a Bíblia.<br />
                    Sem complicação.
                  </h2>

                  <p class="max-w-xs text-xs leading-relaxed text-[var(--chassis-muted)] sm:text-sm">
                    Materiais reais, exegese acessível e conteúdo gratuito para cada sábado.
                  </p>
                </div>

                <div class="flex items-center gap-2">
                  <a
                    routerLink="/materiais-extras"
                    class="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-[var(--border-strong)] px-5 py-2 text-xs font-extrabold text-[var(--chassis-detail)] transition-colors hover:bg-[var(--bg-surface-warm)] active:opacity-85 sm:w-auto sm:text-sm"
                  >
                    Explorar Materiais
                  </a>
                  <a
                    routerLink="/materiais-extras"
                    aria-label="Ver todos os materiais"
                    class="hidden h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--chassis-detail)] transition-colors hover:bg-[var(--bg-surface-warm)] sm:inline-flex"
                  >
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                      <circle cx="3" cy="3" r="1.4" />
                      <circle cx="8" cy="3" r="1.4" />
                      <circle cx="13" cy="3" r="1.4" />
                      <circle cx="3" cy="8" r="1.4" />
                      <circle cx="8" cy="8" r="1.4" />
                      <circle cx="13" cy="8" r="1.4" />
                      <circle cx="3" cy="13" r="1.4" />
                      <circle cx="8" cy="13" r="1.4" />
                      <circle cx="13" cy="13" r="1.4" />
                    </svg>
                  </a>
                </div>
              </div>

              <!-- Coluna Direita: 3 Portais (faixas horizontais compactas < 640px; 3 cards quadrados sm+; ZERO img hover zoom) -->
              <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3.5 lg:col-span-8">
                <a
                  routerLink="/artigos"
                  class="relative flex min-h-[84px] flex-col justify-end overflow-hidden rounded-[16px] bg-[var(--lamed-wine-700)] p-4 transition-shadow duration-200 hover:ring-2 hover:ring-[var(--brand-action)] active:opacity-90 sm:aspect-[5/4] lg:aspect-[6/5]"
                >
                  <img
                    [src]="articleCoverSrc()"
                    (error)="onArticleCoverError(articleCoverSrc())"
                    alt=""
                    decoding="async"
                    class="absolute inset-0 h-full w-full object-cover opacity-85"
                  />
                  <div
                    class="absolute inset-0 bg-gradient-to-t from-[#54010a]/92 via-[#54010a]/35 to-transparent"
                    aria-hidden="true"
                  ></div>
                  <div class="relative z-10 flex items-end justify-between gap-2">
                    <span class="text-sm font-extrabold uppercase tracking-wider text-[#fffaf2]">
                      Artigos
                    </span>
                    <span class="tabular-nums text-xs font-extrabold text-[#fbbf24]">
                      <lmd-count-up [value]="stats()?.total_articles ?? null">—</lmd-count-up>
                    </span>
                  </div>
                </a>

                <a
                  routerLink="/videos"
                  class="relative flex min-h-[84px] flex-col justify-end overflow-hidden rounded-[16px] bg-[var(--lamed-wine-800)] p-4 transition-shadow duration-200 hover:ring-2 hover:ring-[var(--brand-action)] active:opacity-90 sm:aspect-[5/4] lg:aspect-[6/5]"
                >
                  <img
                    [src]="videoThumbUrl()"
                    (error)="onVideoThumbError()"
                    alt=""
                    decoding="async"
                    class="absolute inset-0 h-full w-full object-cover opacity-85"
                  />
                  <div
                    class="absolute inset-0 bg-gradient-to-t from-[#54010a]/92 via-[#54010a]/35 to-transparent"
                    aria-hidden="true"
                  ></div>
                  <div class="relative z-10 flex items-end justify-between gap-2">
                    <span class="text-sm font-extrabold uppercase tracking-wider text-[#fffaf2]">
                      Vídeos
                    </span>
                    <span class="tabular-nums text-xs font-extrabold text-[#fbbf24]">
                      <lmd-count-up [value]="stats()?.total_videos ?? null">—</lmd-count-up>
                    </span>
                  </div>
                </a>

                <a
                  routerLink="/abracos"
                  class="relative flex min-h-[84px] flex-col justify-end overflow-hidden rounded-[16px] bg-[var(--lamed-wine-800)] p-4 transition-shadow duration-200 hover:ring-2 hover:ring-[var(--brand-action)] active:opacity-90 sm:aspect-[5/4] lg:aspect-[6/5]"
                >
                  <svg
                    [attr.viewBox]="brazilViewBox"
                    aria-hidden="true"
                    focusable="false"
                    class="absolute inset-0 h-full w-full text-[#fffaf2] opacity-30"
                  >
                    @for (state of brazilStates; track state.code) {
                      <path [attr.d]="state.path" fill="currentColor" />
                    }
                  </svg>
                  <div
                    class="absolute inset-0 bg-gradient-to-t from-[#54010a]/92 via-[#54010a]/35 to-transparent"
                    aria-hidden="true"
                  ></div>
                  <div class="relative z-10 flex items-end justify-between gap-2">
                    <span class="text-sm font-extrabold uppercase tracking-wider text-[#fffaf2]">
                      Abraços
                    </span>
                    <span class="tabular-nums text-xs font-extrabold text-[#fbbf24]">
                      <lmd-count-up [value]="abracosKpis()?.total_hugs ?? null">—</lmd-count-up>
                    </span>
                  </div>
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  `,
})
export class HomeHeroComponent {
  readonly latestBundle = input<BundleSummary | BundleDetail | null>(null);
  readonly stats = input<HomeStats | null>(null);
  readonly abracosKpis = input<TeenBasesKpis | null>(null);
  readonly latestVideoId = input<string | null>(null);
  readonly latestArticle = input<ArticleSummary | null>(null);

  readonly navLinks = LAMED_NAV_LINKS;
  readonly mobileMenuOpen = signal(false);
  readonly brazilStates = BRAZIL_STATES;
  readonly brazilViewBox = BRAZIL_MAP_VIEWBOX;

  readonly primaryCtaRoute = computed<string | unknown[]>(() => {
    const bundle = this.latestBundle();
    return bundle ? ['/bundle', bundle.id] : '/materiais-extras';
  });

  readonly failedCoverUrls = signal<ReadonlySet<string>>(new Set());

  readonly coverUrl = computed(
    () =>
      bundleCoverCandidates(this.latestBundle()).find((url) => !this.failedCoverUrls().has(url)) ??
      HOME_COVER_FALLBACK_URL,
  );

  readonly videoThumbFailed = signal(false);

  readonly videoThumbUrl = computed(() => {
    const id = this.latestVideoId();
    return id && !this.videoThumbFailed() ? youtubeThumbUrl(id) : HOME_VIDEO_FALLBACK_URL;
  });

  readonly failedArticleCoverUrls = signal<ReadonlySet<string>>(new Set());

  readonly articleCoverSrc = computed(() => {
    const url = articleCoverUrl(this.latestArticle());
    return this.failedArticleCoverUrls().has(url) ? HOME_ARTICLE_FALLBACK_URL : url;
  });

  onCoverError(src: string): void {
    this.failedCoverUrls.update((failed) => new Set(failed).add(src));
  }

  onArticleCoverError(src: string): void {
    this.failedArticleCoverUrls.update((failed) => new Set(failed).add(src));
  }

  onVideoThumbError(): void {
    this.videoThumbFailed.set(true);
  }

  readonly coverAlt = computed(() => {
    const bundle = this.latestBundle();
    return bundle
      ? `Capa da lição em destaque da semana: ${bundle.title}`
      : 'Lamed — Lição em Destaque da Semana';
  });
}
