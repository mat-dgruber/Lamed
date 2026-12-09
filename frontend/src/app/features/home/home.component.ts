import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LAMED_CONTACT_EMAIL, LAMED_SOCIAL_LINKS } from '../../core/layout/lamed-navigation.constants';
import { SeoService } from '../../core/seo/seo.service';
import type { ArticleSummary } from '../../core/services/article.service';
import type { BundleDetail, BundleSummary } from '../../core/services/bundle.service';
import { HomeService, type HomeStats, type HomeSummary } from '../../core/services/home.service';
import type { TeenBasesKpis } from '../../core/services/teen-bases.service';
import type { VideoItem } from '../../core/services/video.service';
import {
  type AbracosKpisData,
  KpiAbracosComponent,
  KpiCardComponent,
  NotchedCardComponent,
  PillButtonComponent,
  SculptHeroComponent,
  StateViewComponent,
  VideoFacadeComponent,
  type ViewState,
} from '../../shared/ui';

interface TeamMemberAvatar {
  readonly name: string;
  readonly role: string;
  readonly photoUrl: string;
}

const TEAM_AVATARS: readonly TeamMemberAvatar[] = [
  { name: 'Matheus Diniz', role: 'Apresentador', photoUrl: '/assets/team/matheus-diniz.jpg' },
  { name: 'Neila Oliveira', role: 'Roteirista e Apresentadora', photoUrl: '/assets/team/neila-oliveira.jpg' },
  { name: 'Maria Izabela', role: 'Escritora e Pesquisadora', photoUrl: '/assets/team/maria-izabela.jpg' },
  { name: 'Levi Gruber', role: 'Diretor de Arte', photoUrl: '/assets/team/levi-gruber.jpg' },
  { name: 'Lucas Nóbrega', role: 'Design e Editor de Vídeos', photoUrl: '/assets/team/lucas-nobrega.jpg' },
];

const RESOURCE_TYPE_LABELS: Readonly<Record<string, string>> = {
  pdf: 'PDF',
  slides: 'Slides',
  infografico: 'Infográfico',
  audio: 'Áudio',
  video: 'Vídeo',
  mapa_mental: 'Mapa Mental',
  guia: 'Guia',
};

const DATE_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

@Component({
  selector: 'lmd-home',
  standalone: true,
  imports: [
    RouterLink,
    SculptHeroComponent,
    NotchedCardComponent,
    PillButtonComponent,
    KpiCardComponent,
    KpiAbracosComponent,
    VideoFacadeComponent,
    StateViewComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-bento-top {
      display: grid;
      gap: 1.25rem;
      grid-template-columns: 1fr;
    }

    @media (min-width: 960px) {
      .lmd-bento-top {
        grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
        align-items: stretch;
      }
    }

    .lmd-kpi-tile-link {
      display: block;
      border-radius: var(--card-radius, 1.5rem);
      text-decoration: none;
      transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @media (hover: hover) {
      .lmd-kpi-tile-link:hover {
        transform: translateY(-2px);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-kpi-tile-link {
        transition-duration: 0.01ms;
      }

      .lmd-kpi-tile-link:hover {
        transform: none;
      }
    }

    .lmd-apoie-frame {
      background-color: var(--bg-sculpt);
      background-image:
        linear-gradient(var(--surface-overlay), var(--surface-overlay)),
        url('/assets/brand/Fundo_Lamed.png');
      background-size: cover;
      background-position: center;
    }

    :host-context([data-theme='high-contrast']) .lmd-apoie-frame {
      background-image: none;
    }
  `,
  template: `
    <div class="space-y-12">
      <!-- 1. Topo Bento (Headline Caecilia 800 + 2 KPI Tiles escuros) -->
      <section aria-labelledby="home-hero-heading" class="lmd-bento-top">
        <div
          class="flex flex-col justify-between gap-6 rounded-[var(--hero-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-8"
        >
          <div class="space-y-4">
            <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
              Escola Sabatina &amp; Exegese Bíblica
            </p>
            <h1 id="home-hero-heading" class="font-extrabold tracking-tight text-[var(--text-primary)]">
              Onde você estuda a Bíblia de um jeito diferenciado
            </h1>
            <p class="reading-measure text-base leading-relaxed text-[var(--text-body)]">
              Materiais semanais gratuitos — slides, PDFs, infográficos e guias — junto com estudos
              bíblicos e exegéticos para adolescentes, jovens e professores mergulharem nas
              Escrituras.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <lmd-pill-button [routerLink]="primaryCtaRoute()" variant="amber" size="lg">
              Explorar Lição Atual ↗
            </lmd-pill-button>
            <lmd-pill-button routerLink="/guia-de-estudos" variant="ghost" size="lg">
              Guia de Estudos
            </lmd-pill-button>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <a
            routerLink="/materiais-extras"
            class="lmd-kpi-tile-link"
            aria-label="Acessar biblioteca de Bundles e Recursos em Materiais Extras"
          >
            <lmd-kpi-card
              label="Bundles & Recursos"
              [value]="bundlesDisplayValue()"
              [hint]="bundlesHint()"
              tone="sculpt"
            />
          </a>

          <a
            routerLink="/videos"
            class="lmd-kpi-tile-link"
            aria-label="Acessar acervo de Vídeos do canal @Lamed148"
          >
            <lmd-kpi-card
              label="Vídeos @Lamed148"
              [value]="videosDisplayValue()"
              hint="Aulas semanais, séries e Shorts"
              tone="sculpt"
            />
          </a>
        </div>
      </section>

      <!-- Conteúdo Dinâmico com Loading / Error / Success -->
      <lmd-state-view
        [state]="viewState()"
        skeletonVariant="card"
        [skeletonCount]="3"
        errorTitle="Não foi possível carregar o resumo da semana"
        errorDetail="Você pode tentar novamente agora ou navegar pelos menus acima."
        [errorCode]="errorStatus()"
        (retry)="loadSummary()"
      >
        <div class="space-y-12">
          <!-- 2. Hero Escultural da Semana -->
          @if (latestBundle(); as bundle) {
            <lmd-sculpt-hero
              [headingLevel]="2"
              variant="sculpt"
              [title]="bundle.title"
              [subtitle]="bundle.description"
            >
              <span
                sculpt-badge
                class="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--lamed-earth-800)] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--brand-action)]"
              >
                {{ bundleBadgeLabel(bundle) }}
              </span>

              @if (bundleResourceLabels(bundle).length > 0) {
                <ul
                  aria-label="Recursos inclusos no kit da semana"
                  class="flex flex-wrap gap-2 pt-1"
                >
                  @for (resource of bundleResourceLabels(bundle); track resource) {
                    <li
                      class="rounded-full border border-[var(--border-strong)] px-3 py-1 text-xs font-bold text-[var(--text-on-sculpt)]"
                    >
                      {{ resource }}
                    </li>
                  }
                </ul>
              }

              <div sculpt-actions class="flex flex-wrap items-center gap-3">
                <lmd-pill-button [routerLink]="['/bundle', bundle.id]" variant="amber" size="md">
                  Abrir Kit da Semana
                </lmd-pill-button>

                @if (bundle.zip_url) {
                  <lmd-pill-button
                    [href]="bundle.zip_url"
                    target="_blank"
                    variant="wine"
                    size="md"
                    ariaLabel="Baixar todos os materiais do kit em arquivo ZIP"
                  >
                    Baixar Tudo (.ZIP)
                  </lmd-pill-button>
                }

                <a
                  routerLink="/materiais-extras"
                  class="inline-flex min-h-[44px] items-center px-2 text-sm font-bold text-[var(--link-on-dark)] underline-offset-4 hover:underline"
                >
                  Ver todos os bundles →
                </a>
              </div>

              <div
                sculpt-media
                class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-[var(--text-body)] shadow-[var(--shadow-card)]"
              >
                @if (bundle.video_id) {
                  <lmd-video-facade [videoId]="bundle.video_id" [title]="bundle.title" />
                } @else if (bundle.thumbnail_url) {
                  <img
                    [src]="bundle.thumbnail_url"
                    [alt]="'Capa do kit: ' + bundle.title"
                    decoding="async"
                    class="aspect-video w-full rounded-xl object-cover"
                  />
                } @else {
                  <div
                    class="flex aspect-video w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-6 text-center"
                  >
                    <p class="text-sm font-bold text-[var(--text-primary)]">
                      Kit completo com slides, PDFs e materiais de apoio para a classe.
                    </p>
                  </div>
                }

                <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span>{{ bundle.author || 'Equipe Lamed' }}</span>
                  <time class="tabular-nums" [attr.datetime]="bundle.published_at">
                    {{ formatDate(bundle.published_at) }}
                  </time>
                </div>
              </div>
            </lmd-sculpt-hero>
          } @else {
            <lmd-sculpt-hero
              [headingLevel]="2"
              variant="sculpt"
              title="Estudo da Semana em Preparação"
              subtitle="Enquanto o próximo kit semanal é publicado, explore toda a biblioteca de slides, PDFs e infográficos."
            >
              <span
                sculpt-badge
                class="inline-flex items-center rounded-full border border-[var(--border-strong)] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--brand-action)]"
              >
                Biblioteca Lamed
              </span>
              <div sculpt-actions>
                <lmd-pill-button routerLink="/materiais-extras" variant="amber" size="md">
                  Ver todos os bundles →
                </lmd-pill-button>
              </div>
            </lmd-sculpt-hero>
          }

          <!-- 3. Vitrine de Artigos (Intro à esquerda + 3 Notched Cards) -->
          <section
            aria-labelledby="home-articles-heading"
            class="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,2.1fr)] lg:items-start"
          >
            <div class="space-y-4">
              <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                Estudos Exegéticos
              </p>
              <h2 id="home-articles-heading" class="font-extrabold text-[var(--text-primary)]">
                Últimos Artigos
              </h2>
              <p class="reading-measure text-sm leading-relaxed text-[var(--text-body)]">
                Análises bíblicas com contexto histórico, termos originais e aplicação prática para
                sua jornada e classe.
              </p>
              <lmd-pill-button routerLink="/artigos" variant="dark" size="md">
                Ver todos os artigos →
              </lmd-pill-button>
            </div>

            @if (latestArticles().length > 0) {
              <div class="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                @for (article of latestArticles(); track article.id) {
                  <lmd-notched-card
                    variant="surface"
                    [eyebrow]="articlePrimaryTag(article)"
                    [title]="article.title"
                    [actionRouterLink]="['/article', article.slug || article.id]"
                    [actionLabel]="'Ler artigo: ' + article.title"
                  >
                    <p class="line-clamp-2 text-[var(--text-body)]">
                      {{ article.summary }}
                    </p>

                    <div
                      card-footer
                      class="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--text-muted)]"
                    >
                      <span>{{ article.author }}</span>
                      <time class="tabular-nums" [attr.datetime]="article.published_at">
                        {{ formatDate(article.published_at) }}
                      </time>
                    </div>
                  </lmd-notched-card>
                }
              </div>
            } @else {
              <div
                data-home-articles-empty
                class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-muted)]"
              >
                Novos artigos estão sendo revisados. Acesse o
                <a routerLink="/artigos" class="font-bold text-[var(--brand-accent)] underline">
                  acervo completo de artigos
                </a>
                .
              </div>
            }
          </section>

          <!-- 4. Vídeos em Destaque (3 VideoFacades + link /videos) -->
          <section data-home-videos aria-labelledby="home-videos-heading" class="space-y-6">
            <div class="flex flex-wrap items-end justify-between gap-4">
              <div class="space-y-1">
                <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                  Canal &#64;Lamed148
                </p>
                <h2 id="home-videos-heading" class="font-extrabold text-[var(--text-primary)]">
                  Vídeos em Destaque
                </h2>
              </div>

              <a
                routerLink="/videos"
                class="inline-flex min-h-[44px] items-center text-sm font-bold text-[var(--brand-accent)] underline-offset-4 hover:underline"
              >
                Ver todos os vídeos →
              </a>
            </div>

            @if (latestVideos().length > 0) {
              <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                @for (video of latestVideos(); track video.id) {
                  <article
                    class="flex flex-col justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]"
                  >
                    <lmd-video-facade
                      [videoId]="video.id"
                      [title]="video.title"
                      [isShort]="video.is_short"
                    />

                    <div class="space-y-1.5 pt-1">
                      <div class="flex items-center justify-between gap-2 text-xs">
                        <span
                          class="rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-0.5 font-bold uppercase tracking-wide text-[var(--brand-accent)]"
                        >
                          {{ video.is_short ? 'Short' : 'Aula' }}
                        </span>
                        <time
                          class="tabular-nums text-[var(--text-muted)]"
                          [attr.datetime]="video.published_at"
                        >
                          {{ formatDate(video.published_at) }}
                        </time>
                      </div>
                      <h3 class="line-clamp-2 text-base font-extrabold text-[var(--text-primary)]">
                        {{ video.title }}
                      </h3>
                    </div>
                  </article>
                }
              </div>
            } @else {
              <div
                data-home-videos-empty
                class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-muted)]"
              >
                Nenhum vídeo recente disponível no momento. Confira a
                <a routerLink="/videos" class="font-bold text-[var(--brand-accent)] underline">
                  galeria completa de vídeos
                </a>
                .
              </div>
            }
          </section>

          <!-- 5. Indicadores Abraços Teen -->
          <section aria-labelledby="home-abracos-heading" class="space-y-5">
            <div class="flex flex-wrap items-end justify-between gap-4">
              <div class="space-y-1">
                <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                  Impacto Regional
                </p>
                <h2 id="home-abracos-heading" class="font-extrabold text-[var(--text-primary)]">
                  Abraços Teen pelo Brasil e no Mundo
                </h2>
              </div>

              <a
                routerLink="/abracos"
                class="inline-flex min-h-[44px] items-center text-sm font-bold text-[var(--brand-accent)] underline-offset-4 hover:underline"
              >
                Ver mapa e ranking completo →
              </a>
            </div>

            @if (abracosKpis(); as kpis) {
              <lmd-kpi-abracos [kpis]="kpis" />
            } @else {
              <div
                class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-muted)]"
              >
                Indicadores em atualização. Visite a página
                <a routerLink="/abracos" class="font-bold text-[var(--brand-accent)] underline">
                  Abraços Teen
                </a>
                para explorar o mapa completo.
              </div>
            }
          </section>
        </div>
      </lmd-state-view>

      <!-- 6. Banner Escuro com Card Claro Interno (Apoie + Equipe) -->
      <section
        data-home-apoie
        aria-labelledby="home-apoie-heading"
        class="lmd-apoie-frame rounded-[var(--hero-radius)] border border-[var(--border-subtle)] p-5 shadow-[var(--shadow-elevated)] sm:p-8"
      >
        <div
          class="grid gap-8 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6 text-[var(--text-body)] sm:p-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-center"
        >
          <div class="space-y-4">
            <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
              Transparência &amp; Comunidade
            </p>
            <h2 id="home-apoie-heading" class="font-extrabold text-[var(--text-primary)]">
              Ajude a manter o Lamed 100% gratuito
            </h2>
            <p class="reading-measure text-sm leading-relaxed sm:text-base">
              Com transparência total: <strong class="tabular-nums text-[var(--text-primary)]">55%</strong>
              dos recursos são destinados a projetos sociais e missionários e
              <strong class="tabular-nums text-[var(--text-primary)]">45%</strong> mantêm a operação
              e produção de novos estudos.
            </p>
            <p
              class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-4 py-3 text-xs font-bold leading-relaxed text-[var(--text-primary)]"
            >
              Segurança anti-golpe: apoios financeiros ocorrem exclusivamente pelo ecossistema do
              YouTube (Clube de Membros e Valeu). O Lamed não realiza cobranças nem recebe PIX ou
              transferências avulsas.
            </p>

            <div class="flex flex-wrap items-center gap-3 pt-1">
              <lmd-pill-button routerLink="/apoie" variant="amber" size="md">
                Clube de Membros &amp; Apoie
              </lmd-pill-button>
              <lmd-pill-button routerLink="/abracos" variant="wine" size="md">
                Veja Nosso Impacto
              </lmd-pill-button>
              <a
                routerLink="/sobre"
                class="inline-flex min-h-[44px] items-center px-2 text-sm font-bold text-[var(--text-primary)] underline-offset-4 hover:underline"
              >
                Conheça a equipe →
              </a>
            </div>
          </div>

          <div class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              Quem faz o Lamed acontecer
            </p>

            <div class="flex items-center -space-x-3">
              @for (member of teamAvatars; track member.name) {
                <img
                  [src]="member.photoUrl"
                  [alt]="member.name + ' — ' + member.role"
                  width="52"
                  height="52"
                  loading="lazy"
                  decoding="async"
                  class="h-12 w-12 rounded-full border-2 border-[var(--bg-canvas)] object-cover sm:h-14 sm:w-14"
                />
              }
            </div>

            <ul class="grid grid-cols-1 gap-1.5 text-xs text-[var(--text-muted)] sm:grid-cols-2">
              @for (member of teamAvatars; track member.name) {
                <li>
                  <strong class="text-[var(--text-primary)]">{{ member.name }}</strong> · {{ member.role }}
                </li>
              }
            </ul>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class HomeComponent implements OnInit {
  private readonly homeService = inject(HomeService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly teamAvatars = TEAM_AVATARS;

  readonly loading = signal<boolean>(true);
  readonly errorStatus = signal<number | string | null>(null);
  readonly summary = signal<HomeSummary | null>(null);

  readonly viewState = computed<ViewState>(() => {
    if (this.loading()) {
      return 'loading';
    }
    if (this.errorStatus() !== null && !this.summary()) {
      return 'error';
    }
    return 'success';
  });

  readonly latestBundle = computed<BundleSummary | BundleDetail | null>(
    () => this.summary()?.latest_bundle ?? null,
  );

  readonly latestArticles = computed<readonly ArticleSummary[]>(() =>
    (this.summary()?.latest_articles ?? []).slice(0, 3),
  );

  readonly latestVideos = computed<readonly VideoItem[]>(() =>
    (this.summary()?.latest_videos ?? []).slice(0, 3),
  );

  readonly stats = computed<HomeStats | null>(() => this.summary()?.stats ?? null);

  readonly abracosKpis = computed<AbracosKpisData | null>(() => {
    const raw: TeenBasesKpis | undefined = this.summary()?.abracos_kpis;
    if (!raw) {
      return null;
    }
    return {
      total_hugs: raw.total_hugs,
      total_bases: raw.total_bases,
      ufs_reached: raw.ufs_reached,
      countries_reached: raw.countries_reached,
      updated_at: raw.updated_at,
    };
  });

  readonly primaryCtaRoute = computed<string | unknown[]>(() => {
    const bundle = this.latestBundle();
    return bundle ? ['/bundle', bundle.id] : '/materiais-extras';
  });

  readonly bundlesDisplayValue = computed<string | number>(() => {
    const total = this.stats()?.total_bundles;
    return total !== undefined ? total : '—';
  });

  readonly bundlesHint = computed<string>(() => {
    const articles = this.stats()?.total_articles;
    return articles !== undefined
      ? `Slides, PDFs, Infográficos · ${articles} Artigos`
      : 'Slides, PDFs e Infográficos gratuitos';
  });

  readonly videosDisplayValue = computed<string | number>(() => {
    const total = this.stats()?.total_videos;
    return total !== undefined ? total : '—';
  });

  ngOnInit(): void {
    this.configureSeo();
    this.loadSummary();
  }

  loadSummary(): void {
    this.loading.set(true);
    this.errorStatus.set(null);

    this.homeService
      .getSummary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.summary.set(data);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          const status = err instanceof HttpErrorResponse && err.status > 0 ? err.status : 503;
          this.errorStatus.set(status);
          this.loading.set(false);
        },
      });
  }

  bundleBadgeLabel(bundle: BundleSummary | BundleDetail): string {
    if (bundle.quarter && bundle.year && bundle.week_number) {
      return `Lição ${bundle.week_number} · ${bundle.quarter}º Trim ${bundle.year}`;
    }
    if (bundle.lesson_key) {
      return `Lição ${bundle.lesson_key}`;
    }
    return 'Kit da Semana';
  }

  bundleResourceLabels(bundle: BundleSummary | BundleDetail): readonly string[] {
    const types = bundle.resource_types ?? [];
    return types.map((type) => RESOURCE_TYPE_LABELS[type] ?? type.toUpperCase());
  }

  articlePrimaryTag(article: ArticleSummary): string {
    return article.tags[0] ?? 'Artigo';
  }

  formatDate(isoDate: string): string {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) {
      return isoDate;
    }
    return DATE_FORMATTER.format(parsed);
  }

  private configureSeo(): void {
    const sameAs = LAMED_SOCIAL_LINKS.map((item) => item.url);

    this.seo.update({
      title: 'Lamed — Estudos Bíblicos para Adolescentes, Jovens e Professores',
      description:
        'Plataforma gratuita de estudos bíblicos exegéticos, kits semanais para Escola Sabatina, vídeos @Lamed148 e comunidade Abraços Teen.',
      path: '/',
      type: 'website',
      keywords: [
        'Lamed',
        'Estudos Bíblicos',
        'Escola Sabatina',
        'Roteiro Teen',
        'Exegese Bíblica',
        'Lamed148',
      ],
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          '@id': 'https://lamed148.com.br/#organization',
          name: 'Lamed — Estudos Bíblicos',
          alternateName: 'Lamed',
          url: 'https://lamed148.com.br',
          logo: 'https://lamed148.com.br/assets/brand/lamed-logo.png',
          email: LAMED_CONTACT_EMAIL,
          sameAs,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          '@id': 'https://lamed148.com.br/#website',
          name: 'Lamed — Estudos Bíblicos',
          url: 'https://lamed148.com.br/',
          inLanguage: 'pt-BR',
          publisher: {
            '@id': 'https://lamed148.com.br/#organization',
          },
          potentialAction: {
            '@type': 'SearchAction',
            target: {
              '@type': 'EntryPoint',
              urlTemplate: 'https://lamed148.com.br/artigos?q={search_term_string}',
            },
            'query-input': 'required name=search_term_string',
          },
        },
      ],
    });
  }
}
