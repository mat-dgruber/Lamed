import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AdminAnalyticsOverview,
  AdminApiService,
  AdminSystemHealth,
} from '../admin-api.service';
import { AdminDashboardComponent } from './admin-dashboard.component';

const MOCK_OVERVIEW: AdminAnalyticsOverview = {
  visitors_30d: 4820,
  realtime_users: 27,
  total_bundles: 44,
  total_articles: 19,
  bases_reached: 68,
  top_contents: [
    { title: 'Lição 10 — Esperança', path: '/bundle/l10', views: 1420, type: 'bundle' },
    { title: 'Salmos 119: Lamed', path: '/article/salmos-119', views: 980, type: 'article' },
  ],
  traffic_sources: [
    { source: 'Instagram', sessions: 2100, percentage: 52 },
    { source: 'Busca Orgânica', sessions: 1350, percentage: 33 },
  ],
  ga4_available: true,
  updated_at: '2026-12-08T15:00:00Z',
};

const MOCK_HEALTH: AdminSystemHealth = {
  firestore_ok: true,
  drive_ok: true,
  last_youtube_sync_at: '2026-12-08T12:00:00Z',
  last_cache_rebuild_at: '2026-12-08T14:30:00Z',
};

describe('AdminDashboardComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup(options?: {
    overview?: AdminAnalyticsOverview | Error;
    health?: AdminSystemHealth | Error;
  }) {
    const adminApiMock = {
      getAnalyticsOverview: vi.fn().mockImplementation(() => {
        if (options?.overview instanceof Error) {
          return throwError(() => options.overview);
        }
        return of(options?.overview ?? MOCK_OVERVIEW);
      }),
      getSystemHealth: vi.fn().mockImplementation(() => {
        if (options?.health instanceof Error) {
          return throwError(() => options.health);
        }
        return of(options?.health ?? MOCK_HEALTH);
      }),
      getReadiness: vi.fn().mockReturnValue(of({ status: 'ok' })),
    };

    TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [provideRouter([]), { provide: AdminApiService, useValue: adminApiMock }],
    });

    const fixture: ComponentFixture<AdminDashboardComponent> =
      TestBed.createComponent(AdminDashboardComponent);
    fixture.detectChanges();
    return { fixture, adminApiMock };
  }

  it('renders 1+N hierarchy with 4 KPI cards, Top 5 contents, traffic sources and weekly shortcuts', () => {
    const { fixture } = setup();
    const host = fixture.nativeElement as HTMLElement;

    const kpis = host.querySelectorAll('lmd-kpi-card');
    expect(kpis.length).toBe(4);
    expect(host.textContent).toContain('4.820');
    expect(host.textContent).toContain('27');
    expect(host.textContent).toContain('63');
    expect(host.textContent).toContain('68');

    expect(host.textContent).toContain('Lição 10 — Esperança');
    expect(host.textContent).toContain('Instagram');
    expect(host.textContent).toContain('Importar Pasta do Drive');
    expect(host.textContent).toContain('Novo Artigo');
    expect(host.textContent).toContain('Sincronizar YouTube');
    expect(host.textContent).toContain('+1 Abraço');
  });

  it('renders degraded fallback when GA4 is unavailable while keeping Firestore KPIs and shortcuts', () => {
    const { fixture } = setup({
      overview: {
        ...MOCK_OVERVIEW,
        visitors_30d: null,
        realtime_users: null,
        top_contents: [],
        traffic_sources: [],
        ga4_available: false,
        ga4_status_message: 'Credencial GA4 não configurada.',
      },
    });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('GA4 indisponível');
    expect(host.textContent).toContain('63');
    expect(host.textContent).toContain('68');
    expect(host.textContent).toContain('Importar Pasta do Drive');
  });

  it('falls back gracefully even if analytics endpoint throws while system health responds', () => {
    const { fixture } = setup({
      overview: new Error('GA4 timeout'),
      health: MOCK_HEALTH,
    });
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.viewState()).toBe('success');
    expect(fixture.componentInstance.ga4Degraded()).toBe(true);
    expect(host.textContent).toContain('Firestore');
    expect(host.textContent).toContain('Importar Pasta do Drive');
  });

  it('shows error state with retry when both analytics and health fail', () => {
    const { fixture, adminApiMock } = setup({
      overview: new Error('503'),
      health: new Error('503'),
    });
    expect(fixture.componentInstance.viewState()).toBe('error');

    const retryBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'lmd-state-view button',
    ) as HTMLButtonElement;
    retryBtn.click();
    expect(adminApiMock.getAnalyticsOverview).toHaveBeenCalledTimes(2);
  });

  it('renders an icon in each weekly shortcut', () => {
    const { fixture } = setup();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelectorAll('[aria-label="Atalhos rápidos da semana"] lmd-icon').length).toBe(4);
  });

  it('integration status shows pill with text, not only color', () => {
    const { fixture } = setup();
    const host = fixture.nativeElement as HTMLElement;

    const pills = host.querySelectorAll('[aria-label="Saúde do sistema"] lmd-status-pill');
    expect(pills.length).toBe(2);
    expect(pills[1].textContent?.trim()).toBe('Funcionando');
  });
});

