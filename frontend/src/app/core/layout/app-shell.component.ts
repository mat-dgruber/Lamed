import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, PLATFORM_ID, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import {
  BackToTopComponent,
  DrawerComponent,
  PillButtonComponent,
  RouteAnnouncerComponent,
  SkipLinkComponent,
  ThemeSwitcherComponent,
  ToastRegionComponent,
  ToastService,
} from '../../shared/ui';
import {
  LAMED_CONTACT_EMAIL,
  LAMED_INSTITUTIONAL_LINKS,
  LAMED_NAV_LINKS,
  LAMED_SOCIAL_LINKS,
} from './lamed-navigation.constants';

interface VLibrasWindow extends Window {
  VLibras?: {
    Widget: new (baseUrl: string) => unknown;
  };
}

@Component({
  selector: 'lmd-app-shell',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    SkipLinkComponent,
    RouteAnnouncerComponent,
    BackToTopComponent,
    ToastRegionComponent,
    ThemeSwitcherComponent,
    DrawerComponent,
    PillButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-navbar {
      position: sticky;
      top: 0;
      z-index: var(--z-sticky, 100);
      padding-top: env(safe-area-inset-top, 0px);
      background-color: var(--glass-bg);
      border-bottom: 1px solid var(--border-subtle);
      backdrop-filter: var(--glass-blur);
    }

    .lmd-footer-shell {
      padding: 0 0.75rem calc(1rem + env(safe-area-inset-bottom, 0px));
    }

    @media (min-width: 768px) {
      .lmd-footer-shell {
        padding: 0 1.5rem calc(1.5rem + env(safe-area-inset-bottom, 0px));
      }
    }

    .lmd-footer {
      background-color: var(--bg-footer);
      color: var(--text-on-sculpt);
      border-radius: 1.75rem;
      border: 1px solid var(--border-subtle);
      box-shadow: var(--shadow-card);
    }
  `,
  template: `
    <lmd-skip-link />
    <lmd-route-announcer />

    <div class="flex min-h-[100dvh] flex-col bg-[var(--bg-canvas)] text-[var(--text-body)]">
      <header class="lmd-navbar">
        <div class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
          <a
            routerLink="/"
            aria-label="Lamed — Página inicial"
            class="inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-full pr-2 font-extrabold tracking-tight text-[var(--text-primary)]"
          >
            <img
              src="/assets/brand/lamed-logo.png"
              alt="Logo Lamed"
              width="36"
              height="36"
              class="h-9 w-9 rounded-full bg-[var(--lamed-parchment-50)] object-cover"
            />
            <span class="text-lg">Lamed</span>
          </a>

          <nav
            aria-label="Navegação principal"
            class="hidden items-center gap-1 lg:flex"
          >
            @for (link of navLinks; track link.path) {
              <a
                [routerLink]="link.path"
                routerLinkActive="bg-[var(--bg-surface-warm)] text-[var(--brand-accent)]"
                class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] px-3 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
              >
                {{ link.label }}
              </a>
            }

            <div class="ml-2 flex items-center gap-2">
              <lmd-theme-switcher [compact]="true" />
              <lmd-pill-button routerLink="/apoie" variant="amber" size="sm">
                Apoie
              </lmd-pill-button>
            </div>
          </nav>

          <div class="flex items-center gap-2 lg:hidden">
            <lmd-pill-button routerLink="/apoie" variant="amber" size="sm">
              Apoie
            </lmd-pill-button>

            <button
              type="button"
              aria-label="Abrir menu de navegação"
              [attr.aria-expanded]="mobileMenuOpen()"
              (click)="mobileMenuOpen.set(true)"
              class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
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

      <lmd-drawer [(open)]="mobileMenuOpen" title="Menu Lamed" mode="auto" position="end">
        <nav aria-label="Menu móvel" class="flex flex-col gap-2">
          @for (link of navLinks; track link.path) {
            <a
              [routerLink]="link.path"
              routerLinkActive="bg-[var(--bg-surface-warm)] text-[var(--brand-accent)]"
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

          <button
            type="button"
            (click)="activateLibras(); mobileMenuOpen.set(false)"
            class="mt-2 inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-sm font-bold text-[var(--text-primary)]"
          >
            {{ librasLoaded() ? 'Libras Ativado' : 'Ativar Libras' }}
          </button>
        </nav>
      </lmd-drawer>

      <main id="main-content" tabindex="-1" class="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <ng-content />
      </main>

      <div class="lmd-footer-shell">
      <footer class="lmd-footer mx-auto max-w-6xl px-6 py-10 sm:px-8">
        <div class="grid gap-8 md:grid-cols-3">
          <div class="space-y-3">
            <div class="flex items-center gap-2.5">
              <img
                src="/assets/brand/lamed-logo.png"
                alt="Logo Lamed"
                width="32"
                height="32"
                loading="lazy"
                class="h-8 w-8 rounded-full bg-[var(--lamed-parchment-50)] object-cover"
              />
              <span class="text-lg font-extrabold text-[var(--text-on-sculpt)]">Lamed (&#64;Lamed148)</span>
            </div>
            <p class="text-sm leading-relaxed opacity-90">
              Estudos bíblicos profundos, acessíveis e visuais para adolescentes, jovens e
              professores da Escola Sabatina.
            </p>
            <p class="text-sm">
              Contato:
              <a
                [href]="'mailto:' + contactEmail"
                class="font-bold text-[var(--link-on-dark)] underline underline-offset-4"
              >
                {{ contactEmail }}
              </a>
            </p>
          </div>

          <div>
            <h2 class="mb-3 text-sm font-extrabold uppercase tracking-wider text-[var(--brand-action)]">
              Institucional
            </h2>
            <ul class="space-y-1 text-sm">
              @for (item of institutionalLinks; track item.path) {
                <li>
                  <a
                    [routerLink]="item.path"
                    class="inline-flex min-h-[44px] items-center hover:text-[var(--link-on-dark)] hover:underline"
                  >
                    {{ item.label }}
                  </a>
                </li>
              }
            </ul>
          </div>

          <div class="space-y-4">
            <div>
              <h2 class="mb-3 text-sm font-extrabold uppercase tracking-wider text-[var(--brand-action)]">
                Redes Sociais &amp; Canais
              </h2>
              <div class="flex flex-wrap gap-2">
                @for (social of socialLinks; track social.id) {
                  <a
                    [href]="social.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    [attr.aria-label]="social.label + ' (' + social.handle + ')'"
                    class="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-[var(--text-on-sculpt)] transition-colors hover:bg-white/20"
                  >
                    @switch (social.id) {
                      @case ('youtube') {
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
                        </svg>
                      }
                      @case ('instagram') {
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                          <rect x="2" y="2" width="20" height="20" rx="5" />
                          <circle cx="12" cy="12" r="4" />
                          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
                        </svg>
                      }
                      @case ('tiktok') {
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.8a8.18 8.18 0 0 0 4.76 1.52V6.87a4.84 4.84 0 0 1-1-.18Z" />
                        </svg>
                      }
                      @default {
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                          <circle cx="12" cy="12" r="9" />
                          <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18" />
                        </svg>
                      }
                    }
                    <span>{{ social.label }}</span>
                  </a>
                }
                <a
                  href="/rss.xml"
                  class="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-[var(--text-on-sculpt)] transition-colors hover:bg-white/20"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                    <path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16" />
                    <circle cx="5" cy="19" r="1" fill="currentColor" />
                  </svg>
                  <span>RSS</span>
                </a>
              </div>
            </div>

            <button
              type="button"
              data-vlibras-trigger
              [disabled]="librasLoaded()"
              (click)="activateLibras()"
              class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--lamed-earth-800)] px-4 text-sm font-bold text-[var(--text-on-sculpt)] transition-colors hover:border-[var(--brand-action)] disabled:opacity-70"
            >
              {{ librasLoaded() ? 'VLibras Ativado' : 'Ativar Libras' }}
            </button>
          </div>
        </div>

        <div class="mx-auto mt-8 max-w-6xl border-t border-[var(--border-subtle)] pt-5 text-xs opacity-80">
          <p>Lamed — Estudos Bíblicos • &#64;Lamed148</p>
        </div>
      </footer>
      </div>
    </div>

    <lmd-back-to-top />
    <lmd-toast-region />
  `,
})
export class AppShellComponent {
  readonly navLinks = LAMED_NAV_LINKS;
  readonly institutionalLinks = LAMED_INSTITUTIONAL_LINKS;
  readonly socialLinks = LAMED_SOCIAL_LINKS;
  readonly contactEmail = LAMED_CONTACT_EMAIL;

  readonly mobileMenuOpen = signal(false);
  readonly librasLoaded = signal(false);

  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly toast = inject(ToastService, { optional: true });

  activateLibras(): void {
    if (!isPlatformBrowser(this.platformId) || this.librasLoaded()) {
      return;
    }

    if (!this.document.querySelector('[vw]')) {
      const container = this.document.createElement('div');
      container.setAttribute('vw', '');
      container.className = 'enabled';

      const accessBtn = this.document.createElement('div');
      accessBtn.setAttribute('vw-access-button', '');
      accessBtn.className = 'active';

      const pluginWrapper = this.document.createElement('div');
      pluginWrapper.setAttribute('vw-plugin-wrapper', '');
      const topWrapper = this.document.createElement('div');
      topWrapper.className = 'vw-plugin-top-wrapper';
      pluginWrapper.appendChild(topWrapper);

      container.appendChild(accessBtn);
      container.appendChild(pluginWrapper);
      this.document.body.appendChild(container);
    }

    if (!this.document.querySelector('script[data-lmd-vlibras]')) {
      const script = this.document.createElement('script');
      script.src = 'https://vlibras.gov.br/app/vlibras-plugin.js';
      script.async = true;
      script.setAttribute('data-lmd-vlibras', 'true');
      script.onload = () => {
        const win = this.document.defaultView as VLibrasWindow | null;
        if (win?.VLibras?.Widget) {
          new win.VLibras.Widget('https://vlibras.gov.br/app');
        }
      };
      this.document.body.appendChild(script);
    }

    this.librasLoaded.set(true);
    this.toast?.info('Tradutor VLibras carregado.');
  }
}
