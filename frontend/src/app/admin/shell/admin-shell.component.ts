import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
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

    .lmd-admin-sidebar-spacer {
      display: none;
      flex-shrink: 0;
      transition: width 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-admin-sidebar {
      display: none;
      flex-direction: column;
      border-right: 1px solid var(--admin-sidebar-border);
      background-color: var(--admin-sidebar-bg);
      color: var(--admin-sidebar-text);
      transition: width 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease;
      flex-shrink: 0;
      overflow-x: hidden;
    }

    @media (min-width: 768px) {
      .lmd-admin-sidebar-spacer {
        display: block;
        width: 4.25rem;
      }

      .lmd-admin-sidebar-spacer[data-pinned='true'] {
        width: 16rem;
      }

      .lmd-admin-sidebar {
        display: flex;
        position: fixed;
        top: 0;
        bottom: 0;
        left: 0;
        z-index: var(--z-drawer, 200);
        width: 4.25rem;
      }

      .lmd-admin-sidebar[data-expanded='true'] {
        width: 16rem;
      }

      .lmd-admin-sidebar[data-floating='true'] {
        box-shadow: var(--shadow-elevated);
      }
    }

    .lmd-admin-sidebar[data-expanded='false'] .lmd-admin-rail-label {
      display: none;
    }

    .lmd-admin-nav-link {
      color: var(--admin-sidebar-text);
      border: 1px solid transparent;
    }

    .lmd-admin-nav-link:hover {
      background-color: var(--admin-sidebar-hover);
    }

    .lmd-admin-nav-link.is-active {
      background-color: var(--admin-sidebar-active-bg);
      color: var(--admin-sidebar-active-text);
      border-color: var(--admin-sidebar-border);
      box-shadow: var(--shadow-card);
    }

    .lmd-admin-topbar {
      position: sticky;
      top: 0;
      z-index: var(--z-sticky, 100);
      background-color: var(--glass-bg);
      backdrop-filter: var(--glass-blur);
      border-bottom: 1px solid var(--border-subtle);
    }

    @media (prefers-reduced-transparency: reduce) {
      .lmd-admin-topbar {
        background-color: var(--bg-surface);
        backdrop-filter: none;
      }
    }

    .lmd-admin-topbar::before {
      content: '';
      display: block;
      height: 3px;
      width: 100%;
      background: var(--admin-topbar-stripe);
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
      background-color: var(--admin-sidebar-bg);
      color: var(--admin-sidebar-text);
      border-right: 1px solid var(--admin-sidebar-border);
      padding: 1rem;
      display: flex;
      flex-direction: column;
      overflow-y: auto;
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-admin-sidebar,
      .lmd-admin-sidebar-spacer {
        transition-duration: 0.01ms;
      }
    }
  `,
  template: `
    <div class="lmd-admin-frame">
      <lmd-admin-command-palette #palette [items]="paletteItems()" />
      <div
        class="lmd-admin-sidebar-spacer"
        aria-hidden="true"
        [attr.data-pinned]="!sidebarCollapsed()"
      ></div>
      <aside
        aria-label="Menu administrativo"
        class="lmd-admin-sidebar"
        [attr.data-collapsed]="!sidebarExpanded()"
        [attr.data-expanded]="sidebarExpanded()"
        [attr.data-floating]="sidebarCollapsed() && (sidebarHovered() || sidebarFocused())"
        (mouseenter)="onSidebarMouseEnter()"
        (mouseleave)="onSidebarMouseLeave()"
        (focusin)="onSidebarFocusIn()"
        (focusout)="onSidebarFocusOut($event)"
      >
        <div
          class="flex h-16 items-center border-b border-[var(--admin-sidebar-border)] px-2.5"
          [class.justify-between]="sidebarExpanded()"
          [class.justify-center]="!sidebarExpanded()"
        >
          <a
            routerLink="/admin"
            class="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl px-1 font-extrabold text-[var(--admin-sidebar-text)]"
            aria-label="Lamed Admin — Visão Geral"
          >
            <span
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-action)] text-sm font-extrabold text-[var(--text-on-action)] shadow-sm"
              aria-hidden="true"
            >
              L
            </span>
            <span class="lmd-admin-rail-label truncate text-base">Lamed Admin</span>
          </a>

          @if (sidebarExpanded()) {
            <button
              type="button"
              [attr.aria-label]="sidebarCollapsed() ? 'Fixar barra lateral aberta' : 'Recolher barra lateral'"
              [attr.title]="sidebarCollapsed() ? 'Fixar menu aberto' : 'Recolher menu (abrir no hover)'"
              [attr.aria-expanded]="!sidebarCollapsed()"
              (click)="toggleSidebar()"
              class="hidden min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-[var(--admin-sidebar-muted)] transition-colors hover:bg-[var(--admin-sidebar-hover)] hover:text-[var(--admin-sidebar-text)] md:inline-flex"
            >
              <lmd-icon [name]="sidebarCollapsed() ? 'chevron-right' : 'chevron-left'" [size]="18" />
            </button>
          }
        </div>

        <nav aria-label="Seções do painel" class="flex-1 overflow-y-auto p-2">
          @for (group of navGroups(); track group.id) {
            <div [attr.data-part]="'group-' + group.id" class="mt-3 space-y-1 border-t border-[var(--admin-sidebar-border)] pt-3 first:mt-0 first:border-t-0 first:pt-0">
              <p class="lmd-admin-rail-label px-3 pb-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--admin-sidebar-muted)]">{{ group.label }}</p>
              @for (item of group.items; track item.id) {
                <a
                  [routerLink]="item.path"
                  routerLinkActive="is-active"
                  [routerLinkActiveOptions]="{ exact: item.exact }"
                  [attr.title]="item.label"
                  class="lmd-admin-nav-link flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-sm font-bold transition-colors"
                  [class.justify-center]="!sidebarExpanded()"
                >
                  <lmd-icon [name]="item.icon" [size]="18" />
                  <span class="lmd-admin-rail-label truncate">{{ item.label }}</span>
                  @if (countFor(item.id); as count) {
                    <span class="lmd-admin-rail-label ml-auto rounded-full border border-[var(--admin-sidebar-border)] bg-[var(--admin-sidebar-surface)] px-2 text-xs font-extrabold tabular-nums text-[var(--admin-sidebar-text)]">{{ count }}</span>
                  }
                </a>
              }
            </div>
          }
        </nav>

        <div class="border-t border-[var(--admin-sidebar-border)] p-2">
          <a
            routerLink="/"
            title="Voltar ao site público"
            class="flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-xs font-bold text-[var(--admin-sidebar-muted)] transition-colors hover:bg-[var(--admin-sidebar-hover)] hover:text-[var(--admin-sidebar-text)]"
            [class.justify-center]="!sidebarExpanded()"
          >
            <lmd-icon name="external" [size]="16" />
            <span class="lmd-admin-rail-label truncate">Ver site público</span>
          </a>
        </div>

        @if (userDisplayName()) {
          <div data-testid="admin-user-footer" class="flex items-center gap-3 border-t border-[var(--admin-sidebar-border)] p-3" [class.justify-center]="!sidebarExpanded()">
            <span
              class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--admin-sidebar-surface)] text-xs font-extrabold text-[var(--admin-sidebar-text)] ring-1 ring-[var(--admin-sidebar-border)]"
              aria-hidden="true"
            >
              {{ userInitials() }}
            </span>
            <div class="lmd-admin-rail-label min-w-0">
              <p class="truncate text-sm font-extrabold text-[var(--admin-sidebar-text)]">{{ userDisplayName() }}</p>
              <p class="truncate text-xs text-[var(--admin-sidebar-muted)]">{{ userRoleLabel() }}</p>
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
          <div class="mb-4 flex items-center justify-between border-b border-[var(--admin-sidebar-border)] pb-3">
            <span class="text-base font-extrabold text-[var(--admin-sidebar-text)]">Lamed Admin</span>
            <button
              type="button"
              aria-label="Fechar menu administrativo"
              (click)="closeDrawer()"
              class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[var(--admin-sidebar-border)] text-[var(--admin-sidebar-text)]"
            >
              <lmd-icon name="close" [size]="18" />
            </button>
          </div>

          <nav aria-label="Navegação móvel do painel" class="flex-1 space-y-4">
            @for (group of navGroups(); track group.id) {
              <div class="space-y-1">
                <p class="px-3 pb-1 text-xs font-extrabold uppercase tracking-wider text-[var(--admin-sidebar-muted)]">{{ group.label }}</p>
                @for (item of group.items; track item.id) {
                  <a
                    [routerLink]="item.path"
                    routerLinkActive="is-active"
                    [routerLinkActiveOptions]="{ exact: item.exact }"
                    (click)="closeDrawer()"
                    class="lmd-admin-nav-link flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-bold"
                  >
                    <lmd-icon [name]="item.icon" [size]="18" />
                    <span class="truncate">{{ item.label }}</span>
                    @if (countFor(item.id); as count) {
                      <span class="ml-auto rounded-full border border-[var(--admin-sidebar-border)] bg-[var(--admin-sidebar-surface)] px-2 text-xs font-extrabold tabular-nums text-[var(--admin-sidebar-text)]">{{ count }}</span>
                    }
                  </a>
                }
              </div>
            }
          </nav>

          <div class="mt-4 border-t border-[var(--admin-sidebar-border)] pt-3">
            <a
              routerLink="/"
              (click)="closeDrawer()"
              class="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-xs font-bold text-[var(--admin-sidebar-muted)] hover:bg-[var(--admin-sidebar-hover)] hover:text-[var(--admin-sidebar-text)]"
            >
              <lmd-icon name="external" [size]="16" />
              <span class="truncate">Ver site público</span>
            </a>
          </div>

          @if (userDisplayName()) {
            <div class="mt-2 flex items-center gap-3 border-t border-[var(--admin-sidebar-border)] pt-3">
              <span
                class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--admin-sidebar-surface)] text-xs font-extrabold text-[var(--admin-sidebar-text)]"
                aria-hidden="true"
              >
                {{ userInitials() }}
              </span>
              <div class="min-w-0">
                <p class="truncate text-sm font-extrabold text-[var(--admin-sidebar-text)]">{{ userDisplayName() }}</p>
                <p class="truncate text-xs text-[var(--admin-sidebar-muted)]">{{ userRoleLabel() }}</p>
              </div>
            </div>
          }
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
                <lmd-icon name="menu" [size]="20" />
              </button>

              <nav aria-label="Você está em" class="hidden min-w-0 md:block">
                <ol class="flex items-center gap-1.5 truncate text-sm text-[var(--text-muted)]">
                  <li>
                    <a routerLink="/admin" class="hover:text-[var(--text-primary)] hover:underline">Admin</a>
                  </li>
                  <li aria-hidden="true">/</li>
                  @if (currentSubLabel(); as subLabel) {
                    <li>
                      <a [routerLink]="currentSection().path" class="hover:text-[var(--text-primary)] hover:underline">
                        {{ currentSection().label }}
                      </a>
                    </li>
                    <li aria-hidden="true">/</li>
                    <li aria-current="page" class="truncate font-extrabold text-[var(--text-primary)]">
                      {{ subLabel }}
                    </li>
                  } @else {
                    <li aria-current="page" class="truncate font-extrabold text-[var(--text-primary)]">
                      {{ currentSection().label }}
                    </li>
                  }
                </ol>
              </nav>

              <button
                type="button"
                aria-label="Buscar no painel (Ctrl ou Cmd K)"
                class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-warm)] sm:w-full sm:max-w-xs sm:justify-start sm:px-4"
                (click)="palette.openPalette()"
              >
                <lmd-icon name="search" [size]="16" />
                <span class="hidden truncate sm:inline">Buscar no painel</span>
                <kbd class="ml-auto hidden rounded-md border border-[var(--border-subtle)] px-1.5 text-xs sm:inline">⌘K</kbd>
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <lmd-theme-switcher [compact]="true" />

              <lmd-pill-button
                variant="ghost"
                size="sm"
                [loading]="loggingOut()"
                ariaLabel="Encerrar sessão administrativa"
                (clicked)="onLogout()"
              >
                <lmd-icon name="logout" [size]="15" />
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
  private readonly destroyRef = inject(DestroyRef);

  private readonly injector = inject(Injector);
  private readonly drawerPanel = viewChild<ElementRef<HTMLElement>>('drawerPanel');
  private drawerTrigger: HTMLElement | null = null;

  readonly sidebarCollapsed = signal(true);
  readonly sidebarHovered = signal(false);
  readonly sidebarFocused = signal(false);
  readonly sidebarExpanded = computed(
    () => !this.sidebarCollapsed() || this.sidebarHovered() || this.sidebarFocused(),
  );
  readonly mobileDrawerOpen = signal(false);
  readonly loggingOut = signal(false);
  readonly quickQuery = signal('');
  readonly counts = signal<{ bundles: number | null; articles: number | null }>({
    bundles: null,
    articles: null,
  });
  private readonly currentPath = signal(this.router.url);

  readonly currentSection = computed<AdminNavItem>(() => {
    const path = this.currentPath().split('?')[0];
    return (
      ADMIN_NAV_ITEMS.find((item) => (item.exact ? path === item.path : path.startsWith(item.path))) ??
      ADMIN_NAV_ITEMS[0]
    );
  });

  readonly currentLabel = computed(() => this.currentSection().label);

  readonly currentSubLabel = computed<string | null>(() => {
    const fullUrl = this.currentPath();
    const [path, queryString = ''] = fullUrl.split('?');
    const section = this.currentSection();
    if (section.exact || path === section.path) {
      if (queryString.includes('action=new') || queryString.includes('importDrive=1')) {
        return 'Novo';
      }
      return null;
    }
    const suffix = path.slice(section.path.length).replace(/^\/+/, '');
    if (suffix === 'new') return 'Novo';
    if (suffix.length > 0) return 'Editar';
    return null;
  });

  private static readonly PALETTE_KEYWORDS: Record<string, readonly string[]> = {
    overview: ['dashboard', 'inicio', 'resumo', 'metricas'],
    bundles: ['bundles', 'materiais', 'kit', 'drive', 'zip', 'licao'],
    articles: ['artigos', 'estudos', 'exegese', 'devocional'],
    videos: ['videos', 'youtube', 'shorts', 'aulas'],
    abracos: ['abracos', 'bases', 'teen', 'pedidos'],
    storage: ['storage', 'arquivos', 'cache', 'orfaos', 'buckets'],
    settings: ['configuracoes', 'equipe', 'usuarios', 'auditoria', 'logs', 'papeis'],
  };

  readonly paletteItems = computed<readonly PaletteItem[]>(() => [
    ...this.visibleNavItems().map((item) => ({
      label: item.label,
      path: item.path,
      icon: item.icon,
      category: item.group === 'admin' ? 'Administração' : 'Editorial',
      keywords: AdminShellComponent.PALETTE_KEYWORDS[item.id] ?? [],
    })),
    {
      label: 'Novo artigo',
      path: '/admin/articles?action=new',
      icon: 'plus',
      category: 'Ação rápida',
      keywords: ['criar', 'escrever', 'estudo', 'artigo'],
    },
    {
      label: 'Importar pasta do Drive',
      path: '/admin/bundles?importDrive=1',
      icon: 'upload',
      category: 'Ação rápida',
      keywords: ['drive', 'bundle', 'material', 'zip', 'novo'],
    },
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
        takeUntilDestroyed(this.destroyRef),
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

  onSidebarMouseEnter(): void {
    this.sidebarHovered.set(true);
  }

  onSidebarMouseLeave(): void {
    this.sidebarHovered.set(false);
  }

  onSidebarFocusIn(): void {
    this.sidebarFocused.set(true);
  }

  onSidebarFocusOut(event: FocusEvent): void {
    const container = event.currentTarget as HTMLElement | null;
    const nextTarget = event.relatedTarget as Node | null;
    if (!container || !nextTarget || !container.contains(nextTarget)) {
      this.sidebarFocused.set(false);
    }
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
