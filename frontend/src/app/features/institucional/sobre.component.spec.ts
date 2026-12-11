import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomeService, HomeSummary } from '../../core/services/home.service';
import { SobreComponent } from './sobre.component';

function makeSummaryFixture(overrides: Partial<HomeSummary> = {}): HomeSummary {
  return {
    latest_bundle: null,
    latest_articles: [],
    latest_videos: [],
    stats: {
      total_articles: 62,
      total_bundles: 44,
      total_videos: 386,
      total_playlists: 27,
    },
    abracos_kpis: {
      total_hugs: 1420,
      total_bases: 89,
      ufs_reached: 22,
      countries_reached: 5,
      uf_counts: { SP: 300 },
      international_counts: { PT: 12 },
    },
    ...overrides,
  };
}

describe('SobreComponent', () => {
  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"], link[rel="canonical"]')
      .forEach((el) => el.remove());
    document.querySelectorAll('.lmd-modal-portal').forEach((el) => el.remove());
    document.body.style.overflow = '';
  });

  const setup = async (homeServiceMock = { getSummary: vi.fn(() => of(makeSummaryFixture())) }) => {
    await TestBed.configureTestingModule({
      imports: [SobreComponent],
      providers: [provideRouter([]), { provide: HomeService, useValue: homeServiceMock }],
    }).compileComponents();

    const fixture = TestBed.createComponent(SobreComponent);
    const doc = TestBed.inject(DOCUMENT);
    fixture.detectChanges();
    return { fixture, doc, el: fixture.nativeElement as HTMLElement, homeServiceMock };
  };

  it('renders the 5 editorial blocks, live stats, Lamed manifesto, timeline, 50/50 split and closing CTAs', async () => {
    const { el } = await setup();

    // Bloco 1: Hero claro em moldura #2c1e10 + números vivos
    const heroFrame = el.querySelector('[data-sobre-hero-frame]');
    expect(heroFrame).not.toBeNull();
    expect(el.textContent).toContain('62');
    expect(el.textContent).toContain('44');
    expect(el.textContent).toContain('386');
    expect(el.textContent).toContain('1.420');

    // Bloco 2: Faixa Manifesto Lamed (ל)
    const manifesto = el.querySelector('[data-sobre-manifesto]');
    expect(manifesto).not.toBeNull();
    expect(manifesto?.textContent).toContain('ל');
    expect(manifesto?.textContent).toContain('Aprender');
    expect(manifesto?.textContent).toContain('lamad');
    expect(manifesto?.textContent).toContain('Ensinar');
    expect(manifesto?.textContent).toContain('limmed');
    expect(manifesto?.textContent).toContain('Elevar');

    // Bloco 3: Linha do Tempo 2020 -> Hoje + oração editorial
    const timeline = el.querySelector('[data-sobre-timeline]');
    expect(timeline?.textContent).toContain('Cultos Domésticos & O Povo da Bíblia');
    expect(timeline?.textContent).toContain('O Chamado para o YouTube');
    expect(timeline?.textContent).toContain('Mais de 11.700 Pessoas por Semana');
    expect(timeline?.textContent).toContain('Ecossistema Lamed (@Lamed148)');
    expect(el.querySelector('blockquote')?.textContent).toContain(
      'Todo vídeo ou artigo postado tem um propósito',
    );

    // Bloco 4: Split 50/50
    const split = el.querySelector('[data-sobre-split]');
    expect(split?.textContent).toContain('Como Estudamos');
    expect(split?.textContent).toContain('Para Quem Fazemos');

    // Fechamento: pontes de navegação
    expect(el.querySelector('a[href="/abracos"]')?.textContent).toContain('Mapa');
    expect(el.querySelector('a[href="/apoie"]')?.textContent).toContain('gratuito');
  });

  it('renders all 5 real team members with /assets/team/*.jpg and opens accessible modal with bio and full verse', async () => {
    const { fixture, doc, el } = await setup();

    const teamImages = Array.from(el.querySelectorAll<HTMLImageElement>('img[src*="/assets/team/"]'));
    expect(teamImages).toHaveLength(5);
    expect(teamImages.map((img) => img.getAttribute('src'))).toEqual([
      '/assets/team/matheus-diniz.jpg',
      '/assets/team/neila-oliveira.jpg',
      '/assets/team/maria-izabela.jpg',
      '/assets/team/levi-gruber.jpg',
      '/assets/team/lucas-nobrega.jpg',
    ]);

    const firstTrigger = el.querySelector<HTMLButtonElement>(
      '[data-team-card="matheus-diniz"] .lmd-notch-action',
    );
    expect(firstTrigger).not.toBeNull();
    firstTrigger!.click();
    fixture.detectChanges();

    const dialog = doc.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('Matheus Diniz');
    expect(dialog?.textContent).toContain('Apresentador');
    expect(dialog?.textContent).toContain('Atos 20:24');

    const closeBtn = dialog!.querySelector<HTMLButtonElement>('button[aria-label="Fechar janela"]');
    closeBtn!.click();
    fixture.detectChanges();

    expect(doc.querySelector('[role="dialog"]')).toBeNull();
  });

  it('handles HomeService failure gracefully without breaking rendering', async () => {
    const { el } = await setup({
      getSummary: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 503 }))),
    });

    expect(el.querySelector('h1')).not.toBeNull();
    expect(el.querySelectorAll('img[src*="/assets/team/"]')).toHaveLength(5);
  });

  it('emits AboutPage and 5 Person JSON-LD schemas via SeoService', async () => {
    const { doc } = await setup();

    const canonical = doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    expect(canonical?.getAttribute('href')).toBe('https://lamed148.com.br/sobre');

    const scripts = doc.head.querySelectorAll('script[type="application/ld+json"]');
    const payload = JSON.parse(scripts[0]?.textContent ?? '[]') as Array<Record<string, unknown>>;
    const types = payload.map((item) => item['@type']);
    expect(types).toContain('AboutPage');
    expect(types.filter((t) => t === 'Person')).toHaveLength(5);
  });

  it('oculta a estatística quando o valor é exatamente 0', async () => {
    const { el } = await setup({
      getSummary: vi.fn(() =>
        of(makeSummaryFixture({ abracos_kpis: { ...makeSummaryFixture().abracos_kpis, total_hugs: 0 } })),
      ),
    });

    const labels = Array.from(el.querySelectorAll('[data-stat] dt')).map((dt) => dt.textContent?.trim());
    expect(labels).not.toContain('Abraços Teen');
    expect(labels).toContain('Vídeos @Lamed148');
  });

  it('usa o fallback quando o valor está ausente (null), sem ocultar', async () => {
    const { el } = await setup({
      getSummary: vi.fn(() =>
        of(makeSummaryFixture({ abracos_kpis: null as unknown as HomeSummary['abracos_kpis'] })),
      ),
    });

    const labels = Array.from(el.querySelectorAll('[data-stat] dt')).map((dt) => dt.textContent?.trim());
    expect(labels).toContain('Abraços Teen');
    expect(el.textContent).toContain('1.400+');
  });

  it('abre o modal do integrante ao clicar no card da equipe', async () => {
    const { fixture, el } = await setup();

    el.querySelector<HTMLButtonElement>('[data-team-card="matheus-diniz"] .lmd-notch-action')?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedMember()?.name).toBe('Matheus Diniz');
  });

  it('abre o modal ao clicar em qualquer área do card da equipe, não só no botão', async () => {
    const { fixture, el } = await setup();

    el.querySelector<HTMLElement>('[data-team-card="matheus-diniz"] p.line-clamp-3')?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedMember()?.name).toBe('Matheus Diniz');
  });

  it('contém os blocos de produção: história, Foco/Missão/Meta e símbolos da letra', async () => {
    const { el } = await setup();
    const text = el.textContent as string;

    expect(text).toContain('Origem');
    expect(text).toContain('Nossa Missão');
    expect(text).toContain('Nossa Meta');
    expect(text).toContain('Nosso Foco');
    expect(text).toContain('Aguilhão/Cajado de Pastor');
  });

  it('não usa cor hex fixa no template', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/app/features/institucional/sobre.component.ts'),
      'utf8',
    );
    const template = source.slice(source.indexOf('template:'));

    expect(template.match(/#[0-9a-fA-F]{3,6}\b/g) ?? []).toEqual([]);
  });

  it('expande a história completa pelo botão e mantém a relação aria-controls', async () => {
    const { fixture, el } = await setup();

    const toggle = el.querySelector<HTMLButtonElement>('[aria-controls="sobre-story-full"]');
    const story = el.querySelector<HTMLElement>('#sobre-story-full');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(story?.hasAttribute('inert')).toBe(true);

    toggle!.click();
    fixture.detectChanges();

    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(story?.hasAttribute('inert')).toBe(false);
    expect(story?.textContent).toContain('Cresci em um lar');
    expect(story?.textContent).toContain('Outro Marco em Nossa Jornada');
  });

  it('renderiza a linha do tempo com 6 marcos e marca Hoje como etapa atual', async () => {
    const { el } = await setup();

    expect(el.querySelectorAll('[data-sobre-timeline] ol > li')).toHaveLength(6);
    expect(el.querySelector('[aria-current="step"]')?.textContent).toContain('Ecossistema Lamed (@Lamed148)');
    expect(el.textContent).toContain('2.700 inscritos');
  });

  it('mantém um único eyebrow (hero) na página', async () => {
    const { el } = await setup();

    expect(el.querySelectorAll('[data-eyebrow]')).toHaveLength(1);
  });
});
