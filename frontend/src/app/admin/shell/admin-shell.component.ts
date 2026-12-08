import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { finalize } from 'rxjs';
import { SeoService } from '../../core/seo/seo.service';
import {
  PillButtonComponent,
  SearchBarComponent,
  ThemeSwitcherComponent,
  ToastService,
} from '../../shared/ui';
import { AdminApiService } from '../admin-api.service';

export interface AdminNavItem {
  readonly id: string;
  readonly label: string;
  readonly path: string;
  readonly exact: boolean;
  readonly adminOnly: boolean;
}

const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { id: 'overview', label: 'Visão Geral', path: '/admin', exact: true, adminOnly: false },
  { id: 'bundles', label: 'Bundles', path: '/admin/bundles', exact: false, adminOnly: false },
  { id: 'articles', label: 'Artigos', path: '/admin/articles', exact: false, adminOnly: false },
  { id: 'videos', label: 'Vídeos', path: '/admin/videos', exact: false, adminOnly: false },
  { id: 'abracos', label: 'Abraços', path: '/admin/abracos', exact: false, adminOnly: false },
  {
    id: 'storage',
    label: 'Armazenamento',
    path: '/admin/storage',
    exact: false,
    adminOnly: true,
  },
  {
    id: 'settings',
    label: 'Equipe & Auditoria',
    path: '/admin/settings',
    exact: false,
    adminOnly: true,
  },
];

@Component({
  selector: 'lmd-admin-shell',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    ThemeSwitcherComponent,
    SearchBarComponent,
    PillButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-admin-frame {
      min-height: 100dvh;
      display: flex;
      background-color: var(--bg-canvas);
      color: var(--text-body);
    }

    .lmd-admin-sidebar {
      display: none;
      flex-direction: column;
      border-right: 1px solid var(--border-subtle);
      background-color: var(--bg-surface);
      transition: width 180ms cubic-bezier(0.22, 1, 0.36, 1);
      flex-shrink: 0;
    }

    @media (min-width: 768px) {
      .lmd-admin-sidebar {
        display: flex;
        width: 4rem;
      }

      .lmd-admin-sidebar[data-collapsed='false'] {
        width: 4rem;
      }
    }

    @media (min-width: 1024px) {
      .lmd-admin-sidebar[data-collapsed='false'] {
        width: 16rem;
      }

      .lmd-admin-sidebar[data-collapsed='true'] {
        width: 4rem;
      }
    }

    .lmd-admin-rail-label {
      display: none;
    }

    @media (min-width: 1024px) {
      .lmd-admin-sidebar[data-collapsed='false'] .lmd-admin-rail-label {
        display: inline;
      }
    }

    .lmd-admin-topbar {
      position: sticky;
      top: 0;
      z-index: var(--z-sticky, 100);
      background-color: var(--glass-bg);
      backdrop-filter: var(--glass-blur);
      border-bottom: 1px solid var(--border-subtle);
    }

    .lmd-admin-drawer-backdrop {
      position: fixed;
      inset: 0;
      z-index: var(--z-backdrop, 300);
      background-color: var(--surface-overlay);
    }

    .lmd-admin-drawer-panel {
      position: fixed;
      top: 0;
      bottom: 0;
      left: 0;
      z-index: calc(var(--z-backdrop, 300) + 1);
      width: min(18.5rem, 86vw);
      background-color: var(--bg-surface);
      border-right: 1px solid var(--border-strong);
      padding: 1rem;
      overflow-y: auto;
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-admin-sidebar {
        transition-duration: 0.01ms;
      }
    }
  `,
  template: `
    <div class="lmd-admin-frame">
      <aside
        aria-label="Menu administrativo"
        class="lmd-admin-sidebar"
        [attr.data-collapsed]="sidebarCollapsed()"
      >
        <div class="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-3">
          <a
            routerLink="/admin"
            class="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl px-1 font-extrabold text-[var(--text-primary)]"
            aria-label="Lamed Admin — Visão Geral"
          >
            <span
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-action)] text-sm font-extrabold text-[var(--text-on-action)]"
              aria-hidden="true"
            >
              L
            </span>
            <span class="lmd-admin-rail-label truncate text-base">Lamed Admin</span>
          </a>

          <button
            type="button"
            aria-label="Alternar largura da barra lateral"
            [attr.aria-expanded]="!sidebarCollapsed()"
            (click)="toggleSidebar()"
            class="hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-warm)] hover:text-[var(--text-primary)] lg:inline-flex"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              @if (sidebarCollapsed()) {
                <path d="m9 18 6-6-6-6" />
              } @else {
                <path d="m15 18-6-6 6-6" />
              }
            </svg>
          </button>
        </div>

        <nav aria-label="Seções do painel" class="flex-1 space-y-1 p-2">
          @for (item of visibleNavItems(); track item.id) {
            <a
              [routerLink]="item.path"
              routerLinkActive="bg-[var(--bg-surface-warm)] text-[var(--brand-accent)] border-[var(--border-strong)]"
              [routerLinkActiveOptions]="{ exact: item.exact }"
              [attr.title]="item.label"
              class="flex min-h-[44px] items-center gap-3 rounded-xl border border-transparent px-3 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
            >
              <span class="inline-flex h-5 w-5 shrink-0 items-center justify-center" aria-hidden="true">
                @switch (item.id) {
                  @case ('overview') {
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="3" y="3" width="7" height="9" rx="1" />
                      <rect x="14" y="3" width="7" height="5" rx="1" />
                      <rect x="14" y="12" width="7" height="9" rx="1" />
                      <rect x="3" y="16" width="7" height="5" rx="1" />
                    </svg>
                  }
                  @case ('bundles') {
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                      <path d="m3.3 7 8.7 5 8.7-5" />
                      <path d="M12 22V12" />
                    </svg>
                  }
                  @case ('articles') {
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                      <path d="M14 2v6h6" />
                      <path d="M8 13h8" />
                      <path d="M8 17h8" />
                    </svg>
                  }
                  @case ('videos') {
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="2" y="5" width="20" height="14" rx="2" />
                      <polygon points="10 9 16 12 10 15 10 9" />
                    </svg>
                  }
                  @case ('abracos') {
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                    </svg>
                  }
                  @case ('storage') {
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <ellipse cx="12" cy="5" rx="9" ry="3" />
                      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
                      <path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3" />
                    </svg>
                  }
                  @default {
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                    </svg>
                  }
                }
              </span>
              <span class="lmd-admin-rail-label truncate">{{ item.label }}</span>
            </a>
          }
        </nav>

        <div class="border-t border-[var(--border-subtle)] p-2">
          <a
            routerLink="/"
            title="Voltar ao site público"
            class="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-xs font-bold text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-warm)] hover:text-[var(--text-primary)]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
            <span class="lmd-admin-rail-label truncate">Ver site público</span>
          </a>
        </div>
      </aside>

      @if (mobileDrawerOpen()) {
        <div
          aria-hidden="true"
          class="lmd-admin-drawer-backdrop md:hidden"
          (click)="mobileDrawerOpen.set(false)"
        ></div>

        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Menu administrativo móvel"
          class="lmd-admin-drawer-panel md:hidden"
        >
          <div class="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <span class="text-base font-extrabold text-[var(--text-primary)]">Lamed Admin</span>
            <button
              type="button"
              aria-label="Fechar menu administrativo"
              (click)="mobileDrawerOpen.set(false)"
              class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-primary)]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          <nav aria-label="Navegação móvel do painel" class="space-y-1">
            @for (item of visibleNavItems(); track item.id) {
              <a
                [routerLink]="item.path"
                routerLinkActive="bg-[var(--bg-surface-warm)] text-[var(--brand-accent)]"
                [routerLinkActiveOptions]="{ exact: item.exact }"
                (click)="mobileDrawerOpen.set(false)"
                class="flex min-h-[44px] items-center rounded-xl px-3 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
              >
                {{ item.label }}
              </a>
            }
          </nav>
        </aside>
      }

      <div class="flex min-w-0 flex-1 flex-col">
        <header class="lmd-admin-topbar">
          <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
            <div class="flex min-w-0 flex-1 items-center gap-3">
              <button
                type="button"
                aria-label="Abrir menu administrativo"
                [attr.aria-expanded]="mobileDrawerOpen()"
                (click)="mobileDrawerOpen.set(true)"
                class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] md:hidden"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>

              <div class="hidden w-full max-w-sm sm:block">
                <lmd-search-bar
                  label="Ir rápido para seção do painel"
                  placeholder="Ir para seção (ex.: bundles, artigos, vídeos)..."
                  [(value)]="quickQuery"
                  (submitted)="onQuickSearch($event)"
                />
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <lmd-theme-switcher [compact]="true" />

              @if (userRoleLabel()) {
                <span
                  class="inline-flex min-h-[36px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-3 text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]"
                >
                  {{ userRoleLabel() }}
                </span>
              }

              <lmd-pill-button
                variant="ghost"
                size="sm"
                [loading]="loggingOut()"
                ariaLabel="Encerrar sessão administrativa"
                (clicked)="onLogout()"
              >
                Sair
              </lmd-pill-button>
            </div>
          </div>
        </header>

        <main class="flex-1 px-4 py-6 lg:px-8">
          <div class="mx-auto max-w-7xl">
            <router-outlet />
          </div>
        </main>
      </div>
    </div>
  `,
})
export class AdminShellComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly seo = inject(SeoService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly sidebarCollapsed = signal(false);
  readonly mobileDrawerOpen = signal(false);
  readonly loggingOut = signal(false);
  readonly quickQuery = signal('');

  readonly visibleNavItems = computed(() => {
    const isAdmin = this.adminApi.isAdmin();
    return ADMIN_NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  });

  readonly userRoleLabel = computed(() => {
    const user = this.adminApi.sessionUser();
    if (!user) {
      return '';
    }
    return user.role === 'admin' ? 'Admin' : 'Editor';
  });

  ngOnInit(): void {
    this.seo.update({
      title: 'Painel Administrativo | Lamed',
      description: 'Área restrita de gestão editorial e observabilidade da plataforma Lamed.',
      path: '/admin',
      noindex: true,
      robots: 'noindex, nofollow',
      jsonLd: null,
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.mobileDrawerOpen()) {
      this.mobileDrawerOpen.set(false);
    }
  }

  toggleSidebar(): void {
    this.sidebarCollapsed.update((prev) => !prev);
  }

  onQuickSearch(term: string): void {
    const normalized = term.trim().toLowerCase();
    if (!normalized) {
      return;
    }

    const match = this.visibleNavItems().find(
      (item) =>
        item.label.toLowerCase().includes(normalized) ||
        item.id.toLowerCase().includes(normalized),
    );
    if (match) {
      void this.router.navigateByUrl(match.path);
      this.quickQuery.set('');
      return;
    }

    void this.router.navigate(['/admin/articles'], { queryParams: { q: term.trim() } });
  }

  onLogout(): void {
    if (this.loggingOut()) {
      return;
    }
    this.loggingOut.set(true);
    this.adminApi
      .logout()
      .pipe(finalize(() => this.loggingOut.set(false)))
      .subscribe({
        next: () => {
          this.toast.info('Sessão encerrada com segurança.');
          void this.router.navigate(['/admin/login']);
        },
        error: () => {
          this.adminApi.setSessionUser(null);
          void this.router.navigate(['/admin/login']);
        },
      });
  }
}
