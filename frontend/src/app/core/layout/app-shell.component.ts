import { DOCUMENT, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, fromEvent, map, startWith } from 'rxjs';
import { BackToTopComponent } from '../../shared/ui/back-to-top/back-to-top.component';
import { DrawerComponent } from '../../shared/ui/drawer/drawer.component';
import { PillButtonComponent } from '../../shared/ui/pill-button/pill-button.component';
import { RouteAnnouncerComponent } from '../../shared/ui/route-announcer/route-announcer.component';
import { SkipLinkComponent } from '../../shared/ui/skip-link/skip-link.component';
import { ThemeSwitcherComponent } from '../../shared/ui/theme-switcher/theme-switcher.component';
import { ToastRegionComponent } from '../../shared/ui/toast-region/toast-region.component';
import { ToastService } from '../../shared/ui/toast-region/toast.service';
import { VerticalSwitcherComponent } from '../../shared/ui/vertical-switcher/vertical-switcher.component';
import { isExploradoresPath } from '../models/vertical.model';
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
    NgTemplateOutlet,
    RouterLink,
    RouterLinkActive,
    SkipLinkComponent,
    RouteAnnouncerComponent,
    BackToTopComponent,
    ToastRegionComponent,
    ThemeSwitcherComponent,
    VerticalSwitcherComponent,
    DrawerComponent,
    PillButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-navbar-shell {
      position: sticky;
      top: 0;
      z-index: var(--z-sticky, 100);
      padding-top: calc(0.5rem + env(safe-area-inset-top, 0px));
      padding-bottom: 0.25rem;
      background: transparent;
      pointer-events: none;
    }

    .lmd-navbar {
      pointer-events: auto;
      background-color: var(--lamed-wine-800, #7a020f);
      color: var(--lamed-parchment-50, #fffaf2);
      transition:
        max-width var(--dur-slow) var(--ease-out),
        padding var(--dur-slow) var(--ease-out),
        border-radius var(--dur-slow) var(--ease-out),
        transform var(--dur-slow) var(--ease-out),
        box-shadow var(--dur-slow) var(--ease-out);
    }

    .lmd-navbar[data-scrolled='true'] {
      transform: translateY(2px);
      box-shadow: 0 12px 28px rgba(44, 30, 16, 0.22);
    }

    .lmd-navbar-logo-img {
      transition:
        width var(--dur-slow) var(--ease-out),
        height var(--dur-slow) var(--ease-out);
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-navbar,
      .lmd-navbar-logo-img {
        transition-duration: 0.01ms;
        transform: none;
      }
    }

    :host-context([data-theme='dark']) .lmd-navbar {
      background-color: #54010a;
    }

    :host-context([data-theme='high-contrast']) .lmd-navbar {
      background-color: var(--lamed-near-black);
      border: 1px solid var(--lamed-hc-yellow);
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
      @if (!isHomeRoute() && !isAdminRoute() && !isExploradoresRoute()) {
      <div class="lmd-navbar-shell px-3 sm:px-6">
        <header
          style="view-transition-name: lmd-navbar"
          [attr.data-scrolled]="isScrolled() ? 'true' : null"
          [class]="
            isScrolled()
              ? 'lmd-navbar mx-auto flex max-w-5xl items-center justify-between gap-2 rounded-full px-4 py-1.5'
              : 'lmd-navbar mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5'
          "
        >
          <a
            routerLink="/"
            aria-label="Lamed — Página inicial"
            class="inline-flex min-h-[44px] items-center gap-2.5 font-extrabold tracking-tight text-[var(--lamed-parchment-50)]"
          >
            <img
              src="/assets/brand/lamed-logo.png"
              alt="Logo Lamed"
              width="32"
              height="32"
              style="view-transition-name: lmd-logo"
              [class]="
                isScrolled()
                  ? 'lmd-navbar-logo-img h-7 w-7 rounded-full bg-[var(--lamed-parchment-50)] object-cover'
                  : 'lmd-navbar-logo-img h-8 w-8 rounded-full bg-[var(--lamed-parchment-50)] object-cover'
              "
            />
            <span [class]="isScrolled() ? 'text-base transition-all duration-200' : 'text-lg transition-all duration-200'">Lamed</span>
          </a>

          <nav
            aria-label="Navegação principal"
            class="hidden items-center gap-1 xl:flex"
          >
            @for (link of navLinks; track link.path) {
              <a
                [routerLink]="link.path"
                routerLinkActive="bg-white/15 text-[#fbbf24]"
                class="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-full px-3 text-sm font-extrabold text-[var(--lamed-parchment-50)] transition-colors hover:bg-white/15 hover:text-[#fbbf24]"
              >
                {{ link.label }}
              </a>
            }
          </nav>

          <div class="flex items-center gap-2">
            <lmd-vertical-switcher active="adolescentes" class="hidden xl:inline-flex" />
            <lmd-theme-switcher [iconOnly]="true" style="view-transition-name: lmd-theme-btn" />

            <a
              routerLink="/apoie"
              class="group hidden items-center gap-2 rounded-full bg-[var(--bg-surface)] py-1 pl-4 pr-1 text-xs font-extrabold uppercase tracking-wider text-[var(--apoie-pill-text)] transition-opacity hover:opacity-95 sm:inline-flex"
            >
              <span>Apoie</span>
              <span
                class="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--lamed-wine-800)] text-[var(--lamed-parchment-50)]"
                aria-hidden="true"
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor">
                  <circle cx="3" cy="3" r="1.4" /><circle cx="8" cy="3" r="1.4" /><circle cx="13" cy="3" r="1.4" />
                  <circle cx="3" cy="8" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle cx="13" cy="8" r="1.4" />
                  <circle cx="3" cy="13" r="1.4" /><circle cx="8" cy="13" r="1.4" /><circle cx="13" cy="13" r="1.4" />
                </svg>
              </span>
            </a>

            <button
              type="button"
              aria-label="Abrir menu de navegação"
              [attr.aria-expanded]="mobileMenuOpen()"
              (click)="mobileMenuOpen.set(true)"
              class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/25 bg-white/10 text-[var(--lamed-parchment-50)] xl:hidden"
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
        </header>
      </div>
      }

      <lmd-drawer [(open)]="mobileMenuOpen" title="Menu Lamed" mode="auto" position="end">
        <nav aria-label="Menu móvel" class="flex flex-col gap-2">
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

      <ng-template #projectedContent>
        <ng-content />
      </ng-template>

      @if (isExploradoresRoute()) {
        <div class="w-full flex-1">
          <ng-container *ngTemplateOutlet="projectedContent" />
        </div>
      } @else {
        <main
          id="main-content"
          tabindex="-1"
          [class]="isHomeRoute() || isAdminRoute() ? 'w-full flex-1' : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8'"
        >
          <ng-container *ngTemplateOutlet="projectedContent" />
        </main>
      }

      @if (!isAdminRoute() && !isExploradoresRoute()) {
      <div class="lmd-footer-shell">
      <footer class="lmd-footer mx-auto max-w-6xl px-6 py-10 sm:px-8">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-6">
          <div data-social-row class="flex flex-wrap gap-2">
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
          </div>

          <button
            type="button"
            data-vlibras-trigger
            [disabled]="librasLoaded()"
            (click)="activateLibras()"
            class="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--lamed-earth-800)] px-4 text-sm font-bold text-[var(--text-on-sculpt)] transition-colors hover:border-[var(--brand-action)] disabled:opacity-70 sm:w-auto"
          >
            {{ librasLoaded() ? 'VLibras Ativado' : 'Ativar Libras' }}
          </button>
        </div>

        <div class="mt-8 grid gap-8 md:grid-cols-2">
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
                class="font-bold text-[var(--text-on-sculpt)] underline underline-offset-4"
              >
                {{ contactEmail }}
              </a>
            </p>
          </div>

          <div>
            <h2 class="mb-3 text-sm font-extrabold uppercase tracking-wider text-[var(--text-on-sculpt)]">
              Institucional
            </h2>
            <ul data-institutional-list class="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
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
        </div>

        <div class="mt-8 border-t border-[var(--border-subtle)] pt-5 text-xs">
          <p>Lamed — Estudos Bíblicos • &#64;Lamed148</p>
        </div>
      </footer>
      </div>
      }
    </div>

    <lmd-back-to-top />
    <lmd-toast-region />
  `,
})
export class AppShellComponent implements OnInit {
  readonly navLinks = LAMED_NAV_LINKS;
  readonly institutionalLinks = LAMED_INSTITUTIONAL_LINKS;
  readonly socialLinks = LAMED_SOCIAL_LINKS;
  readonly contactEmail = LAMED_CONTACT_EMAIL;

  readonly mobileMenuOpen = signal(false);
  readonly librasLoaded = signal(false);
  readonly isScrolled = signal(false);

  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService, { optional: true });
  private readonly router = inject(Router, { optional: true });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const win = this.document.defaultView;
    if (!win) {
      return;
    }
    this.isScrolled.set(win.scrollY > 24);
    fromEvent(win, 'scroll', { passive: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const scrolled = win.scrollY > 24;
        if (this.isScrolled() !== scrolled) {
          this.isScrolled.set(scrolled);
        }
      });
  }

  private readonly initialPath = (): string => {
    const routerPath = this.router ? this.normalizePath(this.router.url) : '/';
    if (routerPath === '/' && isPlatformBrowser(this.platformId)) {
      const browserPath = this.document.location?.pathname;
      if (browserPath && browserPath !== '/') {
        return this.normalizePath(browserPath);
      }
    }
    return routerPath;
  };

  private readonly currentPath = this.router
    ? toSignal(
        this.router.events.pipe(
          filter((e): e is NavigationEnd => e instanceof NavigationEnd),
          map((e) => this.normalizePath(e.urlAfterRedirects)),
          startWith(this.initialPath()),
        ),
        { initialValue: this.initialPath() },
      )
    : signal(this.initialPath());

  readonly isHomeRoute = computed(() => {
    const path = this.currentPath();
    return path === '' || path === '/';
  });

  readonly isAdminRoute = computed(() => {
    const path = this.currentPath();
    return path === '/admin' || path.startsWith('/admin/');
  });

  readonly isExploradoresRoute = computed(() => isExploradoresPath(this.currentPath()));

  private normalizePath(url: string): string {
    return url.split('?')[0]?.split('#')[0] ?? '/';
  }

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
