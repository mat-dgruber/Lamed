import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { LAMED_CONTACT_EMAIL } from '../../core/layout/lamed-navigation.constants';
import { DrawerComponent } from '../../shared/ui/drawer/drawer.component';
import { SkipLinkComponent } from '../../shared/ui/skip-link/skip-link.component';
import { ThemeSwitcherComponent } from '../../shared/ui/theme-switcher/theme-switcher.component';
import { VerticalSwitcherComponent } from '../../shared/ui/vertical-switcher/vertical-switcher.component';

interface ExploradoresNavLink {
  readonly label: string;
  readonly path: string;
  readonly exact?: boolean;
}

export const EXPLORADORES_NAV_LINKS: readonly ExploradoresNavLink[] = [
  { label: 'Início', path: '/exploradores', exact: true },
  { label: 'Vídeos', path: '/exploradores/videos' },
  { label: 'Guia de Estudos', path: '/exploradores/guia-de-estudos' },
  { label: 'Materiais Extras', path: '/exploradores/materiais-extras' },
  { label: 'Artigos', path: '/exploradores/artigos' },
  { label: 'Apoie', path: '/exploradores/apoie' },
];

@Component({
  selector: 'lmd-exploradores-shell',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    DrawerComponent,
    SkipLinkComponent,
    ThemeSwitcherComponent,
    VerticalSwitcherComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .exploradores-header {
      position: sticky;
      top: 0;
      z-index: var(--z-sticky, 100);
      background-color: var(--bg-sculpt);
      color: var(--text-on-sculpt);
      border-bottom: 1px solid var(--border-subtle);
      padding-top: env(safe-area-inset-top, 0px);
    }

    .exploradores-footer {
      background-color: var(--bg-footer);
      color: var(--text-on-sculpt);
      border-top: 1px solid var(--border-subtle);
      padding-bottom: env(safe-area-inset-bottom, 0px);
    }
  `,
  template: `
    <div
      class="exploradores-shell flex min-h-[100dvh] flex-col bg-[var(--bg-canvas)] text-[var(--text-body)]"
      data-vertical="exploradores"
    >
      <lmd-skip-link />
      <header class="exploradores-header">
        <div
          class="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 lg:px-8"
        >
          <a
            routerLink="/exploradores"
            aria-label="Lamed Exploradores — Página inicial"
            class="inline-flex min-h-[2.75rem] min-w-0 items-center gap-2 rounded-xl pr-1 font-extrabold tracking-tight text-[var(--text-on-sculpt)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link-on-dark)] sm:gap-2.5 sm:pr-2"
          >
            <img
              src="/assets/exploradores/logo-lamed-exploradores.webp"
              alt="Logo Lamed Exploradores"
              width="40"
              height="40"
              class="h-8 w-8 shrink-0 rounded-full object-contain sm:h-10 sm:w-10"
            />
            <span class="flex min-w-0 flex-col leading-tight">
              <span class="truncate text-sm font-extrabold sm:text-base">Lamed Exploradores</span>
              <span
                class="text-xs font-bold uppercase tracking-[0.1em] text-[var(--link-on-dark)] sm:tracking-[0.12em]"
              >
                10–12 anos
              </span>
            </span>
          </a>

          <nav aria-label="Navegação Exploradores" class="hidden items-center gap-1 xl:flex">
            @for (link of navLinks; track link.path) {
              <a
                [routerLink]="link.path"
                routerLinkActive="bg-white/15 text-[var(--link-on-dark)]"
                [routerLinkActiveOptions]="{ exact: link.exact ?? false }"
                ariaCurrentWhenActive="page"
                class="inline-flex min-h-[2.75rem] items-center whitespace-nowrap rounded-full px-3 text-sm font-extrabold text-[var(--text-on-sculpt)] transition-colors hover:bg-white/15 hover:text-[var(--link-on-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link-on-dark)]"
              >
                {{ link.label }}
              </a>
            }
          </nav>

          <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <lmd-vertical-switcher [active]="'exploradores'" class="hidden xl:inline-flex" />
            <lmd-theme-switcher [iconOnly]="true" />

            <button
              type="button"
              aria-label="Abrir menu Exploradores"
              [attr.aria-expanded]="mobileMenuOpen()"
              (click)="mobileMenuOpen.set(true)"
              class="inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-full border border-white/25 bg-white/10 text-[var(--text-on-sculpt)] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link-on-dark)] xl:hidden"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <line x1="4" x2="20" y1="6" y2="6" />
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <lmd-drawer [(open)]="mobileMenuOpen" title="Menu Exploradores" mode="auto" position="end">
        <div data-vertical="exploradores" class="flex flex-col gap-3">
          <div class="border-b border-[var(--border-subtle)] pb-3">
            <p class="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Público
            </p>
            <lmd-vertical-switcher
              [active]="'exploradores'"
              surface="light"
              (selected)="mobileMenuOpen.set(false)"
            />
          </div>

          <nav aria-label="Menu móvel Exploradores" class="flex flex-col gap-1.5">
            @for (link of navLinks; track link.path) {
              <a
                [routerLink]="link.path"
                routerLinkActive="bg-[var(--bg-surface-warm)] text-[var(--brand-accent)]"
                [routerLinkActiveOptions]="{ exact: link.exact ?? false }"
                ariaCurrentWhenActive="page"
                (click)="mobileMenuOpen.set(false)"
                class="inline-flex min-h-[2.75rem] items-center rounded-xl px-4 text-base font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)]"
              >
                {{ link.label }}
              </a>
            }
          </nav>

          <div class="border-t border-[var(--border-subtle)] pt-3">
            <p class="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Tema Visual
            </p>
            <lmd-theme-switcher />
          </div>

          <a
            routerLink="/"
            (click)="mobileMenuOpen.set(false)"
            class="mt-1 inline-flex min-h-[2.75rem] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] px-4 text-sm font-extrabold text-[var(--text-primary)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)]"
          >
            Ir para Lamed Adolescentes →
          </a>
        </div>
      </lmd-drawer>

      <main
        id="main-content"
        tabindex="-1"
        class="flex-1"
        [class]="isHomeRoute() ? '' : 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8'"
      >
        <router-outlet />
      </main>

      <footer class="exploradores-footer">
        <div class="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div class="grid gap-8 md:grid-cols-3">
            <div class="space-y-3">
              <div class="flex items-center gap-3">
                <img
                  src="/assets/exploradores/logo-lamed-exploradores.webp"
                  alt="Logo Lamed Exploradores"
                  width="36"
                  height="36"
                  loading="lazy"
                  class="h-9 w-9 rounded-full object-contain"
                />
                <div>
                  <p class="text-base font-extrabold text-[var(--text-on-sculpt)]">
                    Lamed Exploradores
                  </p>
                  <p class="text-xs font-bold uppercase tracking-wider text-[var(--link-on-dark)]">
                    10–12 anos · 1º Tri 2027
                  </p>
                </div>
              </div>
              <p class="text-sm leading-relaxed text-[var(--text-on-sculpt)]">
                Estudos bíblicos visuais, guia semanal de 8 etapas e materiais para pré-adolescentes,
                pais e professores da Escola Sabatina.
              </p>
              <p class="text-sm">
                Contato:
                <a
                  [href]="'mailto:' + contactEmail"
                  class="inline-flex min-h-[2.75rem] items-center font-bold text-[var(--link-on-dark)] underline underline-offset-4"
                >
                  {{ contactEmail }}
                </a>
              </p>
            </div>

            <div>
              <h2
                class="mb-3 text-sm font-extrabold uppercase tracking-wider text-[var(--text-on-sculpt)]"
              >
                Rotas da Expedição
              </h2>
              <ul class="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
                @for (link of navLinks; track link.path) {
                  <li>
                    <a
                      [routerLink]="link.path"
                      class="inline-flex min-h-[2.75rem] items-center font-semibold text-[var(--link-on-dark)] hover:underline"
                    >
                      {{ link.label }}
                    </a>
                  </li>
                }
              </ul>
            </div>

            <div class="flex flex-col justify-between gap-4">
              <div class="space-y-2">
                <h2
                  class="text-sm font-extrabold uppercase tracking-wider text-[var(--text-on-sculpt)]"
                >
                  Vertical Adolescentes
                </h2>
                <p class="text-sm text-[var(--text-on-sculpt)]/90">
                  Já fez 13 anos ou busca o estudo da classe Teen?
                </p>
              </div>
              <div>
                <a
                  routerLink="/"
                  class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full border border-white/25 bg-white/10 px-5 text-sm font-extrabold text-[var(--link-on-dark)] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link-on-dark)]"
                >
                  ← Voltar para Lamed Adolescentes
                </a>
              </div>
            </div>
          </div>

          <div
            class="mt-8 flex flex-col items-start justify-between gap-2 border-t border-white/15 pt-5 text-xs text-[var(--text-on-sculpt)]/85 sm:flex-row sm:items-center"
          >
            <p>Lamed Exploradores (10–12 anos) · &#64;Lamed148</p>
            <a
              routerLink="/politica-de-privacidade"
              class="inline-flex min-h-[2.75rem] items-center font-semibold text-[var(--link-on-dark)] underline underline-offset-4 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link-on-dark)]"
            >
              Política de Privacidade (LGPD Art. 14)
            </a>
          </div>
        </div>
      </footer>
    </div>
  `,
})
export class ExploradoresShellComponent {
  private readonly router = inject(Router);
  readonly navLinks = EXPLORADORES_NAV_LINKS;
  readonly contactEmail = LAMED_CONTACT_EMAIL;
  readonly mobileMenuOpen = signal(false);

  readonly isHomeRoute = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => this.stripUrl(e.urlAfterRedirects)),
      startWith(this.stripUrl(this.router.url)),
      map((path) => path === '/exploradores' || path === '/exploradores/'),
    ),
    { initialValue: this.isHomeUrl(this.router.url) },
  );

  private stripUrl(url: string): string {
    return url.split('?')[0].split('#')[0];
  }

  private isHomeUrl(url: string): boolean {
    const path = this.stripUrl(url);
    return path === '/exploradores' || path === '/exploradores/';
  }
}
