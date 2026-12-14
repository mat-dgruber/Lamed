import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild,
  ElementRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { catchError, filter, finalize, of, timeout } from 'rxjs';
import { SeoService } from '../../core/seo/seo.service';
import {
  LmdIconComponent,
  LmdIconName,
  PillButtonComponent,
  ThemeSwitcherComponent,
  ToastService,
} from '../../shared/ui';
import { trapFocusInContainer } from '../../shared/ui/utils/focus-trap';
import { AdminApiService } from '../admin-api.service';
import { AdminCommandPaletteComponent, PaletteItem } from './admin-command-palette.component';

export interface AdminNavItem {
  readonly id: string;
  readonly label: string;
  readonly path: string;
  readonly exact: boolean;
  readonly adminOnly: boolean;
  readonly icon: LmdIconName;
  readonly group: 'editorial' | 'admin';
}

const OVERVIEW_TIMEOUT_MS = 5000;

const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { id: 'overview', icon: 'grid', label: 'Visão Geral', path: '/admin', exact: true, adminOnly: false, group: 'editorial' },
  { id: 'bundles', icon: 'box', label: 'Materiais da Semana', path: '/admin/bundles', exact: false, adminOnly: false, group: 'editorial' },
  { id: 'articles', icon: 'doc', label: 'Artigos', path: '/admin/articles', exact: false, adminOnly: false, group: 'editorial' },
  { id: 'videos', icon: 'video', label: 'Vídeos', path: '/admin/videos', exact: false, adminOnly: false, group: 'editorial' },
  { id: 'abracos', icon: 'heart', label: 'Abraços', path: '/admin/abracos', exact: false, adminOnly: false, group: 'editorial' },
  { id: 'storage', icon: 'database', label: 'Arquivos & Cache', path: '/admin/storage', exact: false, adminOnly: true, group: 'admin' },
  { id: 'settings', icon: 'shield', label: 'Equipe & Histórico', path: '/admin/settings', exact: false, adminOnly: true, group: 'admin' },
];

@Component({
  selector: 'lmd-admin-shell',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    ThemeSwitcherComponent,
    LmdIconComponent,
    AdminCommandPaletteComponent,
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
      <lmd-admin-command-palette #palette [items]="paletteItems()" />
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

        <nav aria-label="Seções do painel" class="flex-1 p-2">
          @for (group of navGroups(); track group.id) {
            <div [attr.data-part]="'group-' + group.id" class="mt-3 space-y-1 border-t border-[var(--border-subtle)] pt-3 first:mt-0 first:border-t-0 first:pt-0">
              <p class="lmd-admin-rail-label px-3 pb-1 text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">{{ group.label }}</p>
              @for (item of group.items; track item.id) {
            <a
              [routerLink]="item.path"
              routerLinkActive="bg-[var(--bg-surface-warm)] text-[var(--brand-accent)] border-[var(--border-control)]"
              [routerLinkActiveOptions]="{ exact: item.exact }"
              [attr.title]="item.label"
              class="flex min-h-[44px] items-center gap-3 rounded-xl border border-transparent px-3 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
            >
              <lmd-icon [name]="item.icon" [size]="18" />
              <span class="lmd-admin-rail-label truncate">{{ item.label }}</span>
              @if (countFor(item.id); as count) {
                <span class="lmd-admin-rail-label ml-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-2 text-xs font-extrabold tabular-nums text-[var(--text-muted)]">{{ count }}</span>
              }
            </a>
              }
            </div>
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

        @if (userDisplayName()) {
          <div data-testid="admin-user-footer" class="flex items-center gap-3 border-t border-[var(--border-subtle)] p-3">
            <span
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface-warm)] text-xs font-extrabold text-[var(--text-primary)]"
              aria-hidden="true"
            >
              {{ userInitials() }}
            </span>
            <div class="lmd-admin-rail-label min-w-0">
              <p class="truncate text-sm font-extrabold text-[var(--text-primary)]">{{ userDisplayName() }}</p>
              <p class="truncate text-xs text-[var(--text-muted)]">{{ userRoleLabel() }}</p>
            </div>
          </div>
        }
      </aside>

      @if (mobileDrawerOpen()) {
        <div
          aria-hidden="true"
          class="lmd-admin-drawer-backdrop md:hidden"
          (click)="closeDrawer()"
        ></div>

        <aside
          #drawerPanel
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
              (click)="closeDrawer()"
              class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-primary)]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          <nav aria-label="Navegação móvel do painel" class="space-y-4">
            @for (group of navGroups(); track group.id) {
              <div class="space-y-1">
                <p class="px-3 pb-1 text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">{{ group.label }}</p>
                @for (item of group.items; track item.id) {
              <a
                [routerLink]="item.path"
                routerLinkActive="bg-[var(--bg-surface-warm)] text-[var(--brand-accent)]"
                [routerLinkActiveOptions]="{ exact: item.exact }"
                (click)="closeDrawer()"
                class="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
              >
                <lmd-icon [name]="item.icon" [size]="18" />
                <span class="truncate">{{ item.label }}</span>
                @if (countFor(item.id); as count) {
                  <span class="ml-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-2 text-xs font-extrabold tabular-nums text-[var(--text-muted)]">{{ count }}</span>
                }
              </a>
                }
              </div>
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
                (click)="openDrawer($event)"
                class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] md:hidden"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>

              <nav aria-label="Você está em" class="hidden min-w-0 md:block">
                <p class="truncate text-sm text-[var(--text-muted)]">
                  Admin / <strong class="font-extrabold text-[var(--text-primary)]">{{ currentLabel() }}</strong>
                </p>
              </nav>

              <button
                type="button"
                aria-label="Buscar no painel (Ctrl ou Cmd K)"
                class="hidden min-h-[44px] w-full max-w-xs items-center gap-2 rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-warm)] sm:flex"
                (click)="palette.openPalette()"
              >
                <lmd-icon name="search" [size]="16" />
                <span class="truncate">Buscar no painel</span>
                <kbd class="ml-auto rounded-md border border-[var(--border-subtle)] px-1.5 text-xs">⌘K</kbd>
              </button>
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

  private readonly injector = inject(Injector);
  private readonly drawerPanel = viewChild<ElementRef<HTMLElement>>('drawerPanel');
  private drawerTrigger: HTMLElement | null = null;

  readonly sidebarCollapsed = signal(false);
  readonly mobileDrawerOpen = signal(false);
  readonly loggingOut = signal(false);
  readonly quickQuery = signal('');
  readonly counts = signal<{ bundles: number | null; articles: number | null }>({
    bundles: null,
    articles: null,
  });
  private readonly currentPath = signal(this.router.url);

  readonly currentLabel = computed(() => {
    const path = this.currentPath().split('?')[0];
    const match = ADMIN_NAV_ITEMS.find((item) =>
      item.exact ? path === item.path : path.startsWith(item.path),
    );
    return match?.label ?? 'Visão Geral';
  });

  readonly paletteItems = computed<readonly PaletteItem[]>(() => [
    ...this.visibleNavItems().map((item) => ({ label: item.label, path: item.path })),
    { label: 'Novo artigo', path: '/admin/articles?action=new' },
    { label: 'Importar do Drive', path: '/admin/bundles?importDrive=1' },
  ]);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => this.currentPath.set(event.urlAfterRedirects));
  }

  countFor(id: string): number | null {
    const counts = this.counts();
    if (id === 'bundles') return counts.bundles;
    if (id === 'articles') return counts.articles;
    return null;
  }

  readonly visibleNavItems = computed(() => {
    const isAdmin = this.adminApi.isAdmin();
    return ADMIN_NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  });

  readonly navGroups = computed(() =>
    [
      { id: 'editorial', label: 'Editorial', items: this.visibleNavItems().filter((i) => i.group === 'editorial') },
      { id: 'admin', label: 'Administração', items: this.visibleNavItems().filter((i) => i.group === 'admin') },
    ].filter((group) => group.items.length > 0),
  );

  readonly userDisplayName = computed(() => {
    const user = this.adminApi.sessionUser();
    return user?.display_name || user?.email || '';
  });

  readonly userInitials = computed(() => {
    const parts = this.userDisplayName().split(/[\s@.]+/).filter(Boolean);
    return parts.slice(0, 2).map((part) => part[0].toUpperCase()).join('') || '?';
  });

  readonly userRoleLabel = computed(() => {
    const user = this.adminApi.sessionUser();
    if (!user) {
      return '';
    }
    return user.role === 'admin' ? 'Admin' : 'Editor';
  });

  ngOnInit(): void {
    // Contagens são decorativas: falha ou lentidão apenas esconde os números.
    this.adminApi
      .getAnalyticsOverview()
      .pipe(
        timeout(OVERVIEW_TIMEOUT_MS),
        catchError(() => of(null)),
      )
      .subscribe((overview) => {
        if (overview) {
          this.counts.set({ bundles: overview.total_bundles, articles: overview.total_articles });
        }
      });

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
    this.closeDrawer();
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    const panel = this.drawerPanel()?.nativeElement;
    if (this.mobileDrawerOpen() && panel) {
      trapFocusInContainer(event, panel);
    }
  }

  openDrawer(event: Event): void {
    const trigger = event.currentTarget;
    this.drawerTrigger = trigger instanceof HTMLElement ? trigger : null;
    this.mobileDrawerOpen.set(true);
    afterNextRender(
      () => this.drawerPanel()?.nativeElement.querySelector<HTMLElement>('button')?.focus(),
      { injector: this.injector },
    );
  }

  closeDrawer(): void {
    if (!this.mobileDrawerOpen()) {
      return;
    }
    this.mobileDrawerOpen.set(false);
    this.drawerTrigger?.focus();
    this.drawerTrigger = null;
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
