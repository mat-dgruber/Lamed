import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BibleService } from '../../core/services/bible.service';
import { HomeService, type HomeSummary } from '../../core/services/home.service';
import { ExploradoresGuiaComponent } from './exploradores-guia.component';
import { ExploradoresHomeComponent } from './exploradores-home.component';
import {
  EXPLORADORES_2027_Q1_LESSONS,
  EXPLORADORES_WEEKLY_STAGES,
} from './exploradores-quarter.data';
import { ExploradoresShellComponent } from './exploradores-shell.component';
import { EXPLORADORES_ROUTES } from './exploradores.routes';

@Component({ standalone: true, template: '<p>Rota filha</p>' })
class DummyChildComponent {}

function makeSummaryFixture(overrides: Partial<HomeSummary> = {}): HomeSummary {
  return {
    latest_bundle: {
      id: 'exp-bundle-2027-q1-w01',
      title: 'Serviço de espionagem — Kit Exploradores',
      description: 'Mapa da expedição, guia de leitura e atividades da semana.',
      week_number: 1,
      year: 2027,
      quarter: 1,
      lesson_key: '2027-Q1-L01',
      author: 'Lamed Exploradores',
      video_id: 'abc123456',
      thumbnail_url: null,
      zip_url: 'https://storage.googleapis.com/lamed-bundles/exp-2027-q1-w01.zip',
      resource_types: ['pdf', 'infografico'],
      is_active: true,
      published_at: '2027-01-02T10:00:00Z',
    },
    latest_articles: [
      {
        id: 'exp-art-1',
        slug: 'raabe-e-os-espias',
        title: 'Raabe e os espias em Jericó',
        summary: 'Como a fé muda histórias.',
        tags: ['Josué'],
        author: 'Lamed',
        is_active: true,
        published_at: '2027-01-02T10:00:00Z',
      },
    ],
    latest_videos: [
      {
        id: 'expVid123',
        title: 'Lição 01 — Serviço de espionagem',
        is_short: false,
        is_active: true,
        published_at: '2027-01-02T09:00:00Z',
      },
    ],
    stats: {
      total_articles: 4,
      total_bundles: 2,
      total_videos: 6,
      total_playlists: 1,
    },
    abracos_kpis: {
      total_hugs: 120,
      total_bases: 15,
      ufs_reached: 8,
      countries_reached: 1,
      uf_counts: { SP: 40 },
      international_counts: {},
      updated_at: '2027-01-02T12:00:00Z',
    },
    ...overrides,
  };
}

describe('ExploradoresShellComponent', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-vertical');
    document.body.style.overflow = '';
  });

  it('renders declarative [data-vertical="exploradores"] wrapper without mutating <html>', async () => {
    await TestBed.configureTestingModule({
      imports: [ExploradoresShellComponent],
      providers: [
        provideRouter([
          {
            path: 'exploradores',
            component: ExploradoresShellComponent,
            children: [
              { path: '', component: DummyChildComponent },
              { path: 'artigos', component: DummyChildComponent },
            ],
          },
        ]),
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/exploradores');

    const fixture = TestBed.createComponent(ExploradoresShellComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const wrapper = el.querySelector('.exploradores-shell[data-vertical="exploradores"]');
    expect(wrapper).not.toBeNull();
    expect(document.documentElement.getAttribute('data-vertical')).toBeNull();

    const logo = el.querySelector('header img[src="/assets/exploradores/logo-lamed-exploradores.webp"]');
    expect(logo).not.toBeNull();

    const nav = el.querySelector('header nav[aria-label="Navegação Exploradores"]');
    expect(nav).not.toBeNull();
    for (const href of [
      '/exploradores',
      '/exploradores/videos',
      '/exploradores/guia-de-estudos',
      '/exploradores/materiais-extras',
      '/exploradores/artigos',
      '/exploradores/apoie',
    ]) {
      expect(nav?.querySelector(`a[href="${href}"]`)).not.toBeNull();
    }

    expect(el.querySelector('main#main-content[tabindex="-1"].flex-1')).not.toBeNull();
    expect(el.querySelector('main')?.className).not.toContain('max-w-7xl');

    await router.navigateByUrl('/exploradores/artigos');
    fixture.detectChanges();
    expect(el.querySelector('main')?.className).toContain('max-w-7xl');
    expect(el.querySelector('main')?.className).toContain('px-4');

    const footerBackLink = el.querySelector('footer a[href="/"]');
    expect(footerBackLink).not.toBeNull();
    expect(footerBackLink?.textContent).toContain('Lamed Adolescentes');

    const privacyLink = el.querySelector('footer a[href="/politica-de-privacidade"]');
    expect(privacyLink).not.toBeNull();
    expect(privacyLink?.textContent).toContain('LGPD');
  });

  it('renders lmd-vertical-switcher with aria-current="page" on Exploradores and accessible mobile menu', async () => {
    await TestBed.configureTestingModule({
      imports: [ExploradoresShellComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(ExploradoresShellComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const switcher = el.querySelector('header lmd-vertical-switcher');
    expect(switcher).not.toBeNull();

    const exploradoresLink = switcher?.querySelector('a[href="/exploradores"]');
    const adolescentesLink = switcher?.querySelector('a[href="/"]');
    expect(exploradoresLink?.getAttribute('aria-current')).toBe('page');
    expect(adolescentesLink?.getAttribute('aria-current')).toBeNull();

    const menuBtn = el.querySelector('button[aria-label="Abrir menu Exploradores"]') as HTMLButtonElement;
    expect(menuBtn.className).toContain('min-h-[2.75rem]');
    menuBtn.click();
    fixture.detectChanges();

    const drawerPortal = document.body.querySelector('.lmd-drawer-portal') as HTMLElement;
    expect(drawerPortal?.getAttribute('data-vertical')).toBe('exploradores');

    const drawer = document.body.querySelector('[data-lmd-drawer-panel]') as HTMLElement;
    expect(drawer).not.toBeNull();
    const mobileLinks = Array.from(drawer.querySelectorAll('nav a')) as HTMLAnchorElement[];
    expect(mobileLinks.length).toBe(6);
    for (const link of mobileLinks) {
      expect(link.className).toContain('min-h-[2.75rem]');
    }
  });
});

describe('ExploradoresHomeComponent (4 states & sections)', () => {
  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"], link[rel="canonical"]')
      .forEach((el) => el.remove());
  });

  const setupHome = async (getSummaryImpl: ReturnType<typeof vi.fn>) => {
    await TestBed.configureTestingModule({
      imports: [ExploradoresHomeComponent],
      providers: [
        provideRouter([]),
        { provide: HomeService, useValue: { getSummary: getSummaryImpl } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ExploradoresHomeComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, doc: TestBed.inject(DOCUMENT) };
  };

  it('renders Skeleton state while HomeService.getSummary("exploradores") is pending', async () => {
    const pending$ = new Subject<HomeSummary>();
    const getSummary = vi.fn().mockReturnValue(pending$.asObservable());
    const { el } = await setupHome(getSummary);

    expect(getSummary).toHaveBeenCalledWith('exploradores');
    expect(el.querySelector('[data-video-state="loading"]')).not.toBeNull();
    expect(el.querySelector('lmd-skeleton')).not.toBeNull();
  });

  it('renders Empty state when summary has no video, bundle, or articles', async () => {
    const emptySummary = makeSummaryFixture({
      latest_bundle: null,
      latest_articles: [],
      latest_videos: [],
    });
    const getSummary = vi.fn().mockReturnValue(of(emptySummary));
    const { el } = await setupHome(getSummary);

    expect(el.querySelector('[data-video-state="empty"]')).not.toBeNull();
  });

  it('renders Error state with "Tentar novamente" button and retries on click', async () => {
    const getSummary = vi
      .fn()
      .mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 503, statusText: 'Service Unavailable' })),
      )
      .mockReturnValueOnce(of(makeSummaryFixture()));

    const { fixture, el } = await setupHome(getSummary);

    const errorBox = el.querySelector('[data-video-state="error"]') as HTMLElement;
    expect(errorBox).not.toBeNull();

    const retryBtn = Array.from(errorBox.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Tentar novamente'),
    ) as HTMLButtonElement;
    expect(retryBtn).toBeDefined();

    retryBtn.click();
    fixture.detectChanges();

    expect(getSummary).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[data-video-state="ready"]')).not.toBeNull();
  });

  it('renders Partial state when summary has partial data (video without bundle or bundle without video)', async () => {
    const partialVideoOnly = makeSummaryFixture({
      latest_bundle: null,
      latest_articles: [],
    });
    const getSummary = vi.fn().mockReturnValue(of(partialVideoOnly));
    const { el } = await setupHome(getSummary);

    const partialBox = el.querySelector('[data-video-state="partial"]');
    expect(partialBox).not.toBeNull();
    expect(partialBox?.querySelector('lmd-video-facade')).not.toBeNull();
  });

  it('renders all 5 cartographic sections, 8 weekly stages, zero SVG <animate>, and indexable SEO', async () => {
    const getSummary = vi.fn().mockReturnValue(of(makeSummaryFixture()));
    const { el, doc } = await setupHome(getSummary);

    expect(el.querySelector('img[src="/assets/exploradores/banner-lamed-exploradores-2048x1152.jpg"]')).not.toBeNull();
    expect(el.querySelector('a[href="/exploradores/videos"]')).not.toBeNull();
    expect(el.querySelector('a[href="/exploradores/guia-de-estudos"]')).not.toBeNull();
    expect(el.querySelectorAll('svg animate').length).toBe(0);

    for (const stage of EXPLORADORES_WEEKLY_STAGES) {
      expect(el.textContent).toContain(stage.title);
      expect(el.textContent).toContain(stage.dayLabel);
    }

    expect(el.textContent).toContain('Para Pais, Professores e Líderes');
    expect(el.textContent).toContain('Já fez 13 anos? Continue a jornada no Lamed Adolescentes');
    expect(el.querySelector('a[href="/"]')).not.toBeNull();

    const canonical = doc.head.querySelector('link[rel="canonical"]') as HTMLLinkElement;
    expect(canonical.getAttribute('href')).toBe('https://lamed148.com.br/exploradores');
    const robots = doc.head.querySelector('meta[name="robots"]') as HTMLMetaElement;
    expect(robots.getAttribute('content')).toContain('index');
  });
});

describe('ExploradoresGuiaComponent & EXPLORADORES_ROUTES', () => {
  it('renders all 13 lessons of 1º Tri 2027 ("Graça que Salva") and queries BibleService.listStudyTrails("exploradores")', async () => {
    const listStudyTrails = vi.fn().mockReturnValue(
      of({
        items: [
          {
            id: 'trail-exp-1',
            title: 'Jornada em Josué',
            description: 'Estudos extras sobre a travessia do Jordão.',
            articles_count: 3,
            vertical: 'exploradores',
          },
        ],
      }),
    );

    await TestBed.configureTestingModule({
      imports: [ExploradoresGuiaComponent],
      providers: [
        provideRouter([]),
        { provide: BibleService, useValue: { listStudyTrails } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ExploradoresGuiaComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Graça que Salva');
    expect(EXPLORADORES_2027_Q1_LESSONS.length).toBe(13);
    for (const lesson of EXPLORADORES_2027_Q1_LESSONS) {
      expect(el.textContent).toContain(lesson.title);
    }

    expect(listStudyTrails).toHaveBeenCalledWith('exploradores');
    expect(el.textContent).toContain('Jornada em Josué');
  });

  it('defines all expected child routes with vertical="exploradores" on shared routes', () => {
    const rootRoute = EXPLORADORES_ROUTES[0];
    expect(rootRoute?.component).toBe(ExploradoresShellComponent);

    const children = rootRoute?.children ?? [];
    const byPath = new Map(children.map((r) => [r.path, r]));

    expect(byPath.has('')).toBe(true);
    expect(byPath.get('videos')?.data?.['vertical']).toBe('exploradores');
    expect(byPath.has('guia-de-estudos')).toBe(true);
    expect(byPath.get('materiais-extras')?.data?.['vertical']).toBe('exploradores');
    expect(byPath.get('bundle/:id')?.data?.['vertical']).toBe('exploradores');
    expect(byPath.get('artigos')?.data?.['vertical']).toBe('exploradores');
    expect(byPath.get('article/:id')?.data?.['vertical']).toBe('exploradores');
    expect(byPath.get('apoie')?.data?.['vertical']).toBe('exploradores');
  });
});
