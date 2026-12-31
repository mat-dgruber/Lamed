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
import {
  HomeService,
  type HomeStats,
  type HomeSummary,
  type HomeVideoItem,
} from '../../core/services/home.service';
import type { TeenBasesKpis } from '../../core/services/teen-bases.service';
import { StateViewComponent, type ViewState } from '../../shared/ui';
import { HomeArticlesComponent } from './sections/home-articles.component';
import { HomeCommunityApoieComponent } from './sections/home-community-apoie.component';
import { HomeHeroComponent } from './sections/home-hero.component';
import { HomeVideosComponent } from './sections/home-videos.component';
import { HomeWeeklyKitComponent } from './sections/home-weekly-kit.component';

@Component({
  selector: 'lmd-home',
  standalone: true,
  imports: [
    RouterLink,
    StateViewComponent,
    HomeHeroComponent,
    HomeWeeklyKitComponent,
    HomeArticlesComponent,
    HomeVideosComponent,
    HomeCommunityApoieComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-motion': 'lively' },
  styles: `
    :host {
      display: block;
    }

    :host-context([data-theme='high-contrast']) .lmd-exploradores-banner {
      background-color: #111111;
      border: 1px solid #facc15;
    }
  `,
  template: `
    <div class="pb-16">
      <!-- Faixa 1: Primeira Dobra (renderização imediata, não-bloqueante) -->
      <lmd-home-hero
        [latestBundle]="latestBundle()"
        [stats]="stats()"
        [abracosKpis]="abracosKpis()"
        [latestVideoId]="latestVideoId()"
        [latestArticle]="latestArticle()"
      />

      <!-- Faixas 2–6: Conteúdo Dinâmico com Loading / Error / Success -->
      <div class="pt-14 sm:pt-16">
        <lmd-state-view
          [state]="viewState()"
          skeletonVariant="card"
          [skeletonCount]="3"
          errorTitle="Não foi possível carregar o resumo da semana"
          errorDetail="Você pode tentar novamente agora ou navegar pelos menus acima."
          [errorCode]="errorStatus()"
          (retry)="loadSummary()"
        >
          <div class="space-y-16 lg:space-y-24 [&>*]:block">
            <lmd-home-weekly-kit [bundle]="latestBundle()" />

            <lmd-home-articles
              [articles]="latestArticles()"
              [totalArticles]="stats()?.total_articles ?? null"
            />

            <lmd-home-videos [videos]="latestVideos()" />

            <lmd-home-community-apoie [abracosKpis]="abracosKpis()" />
          </div>
        </lmd-state-view>
      </div>

      <!-- Faixa 7: Convite cruzado para Lamed Exploradores (10–12 anos) -->
      <section
        aria-labelledby="home-exploradores-title"
        data-home-exploradores
        class="mx-auto mt-16 max-w-6xl px-4 sm:px-6 lg:mt-24 lg:px-8"
      >
        <div
          class="lmd-exploradores-banner flex flex-col justify-between gap-6 rounded-2xl bg-[#0b4a57] p-6 text-[#fffaf2] sm:p-8 lg:flex-row lg:items-center lg:p-10"
        >
          <div class="max-w-2xl space-y-2.5">
            <p class="text-xs font-extrabold uppercase tracking-[0.14em] text-[#fde68a]">
              Exploradores · 10–12 anos
            </p>
            <h2
              id="home-exploradores-title"
              class="font-serif text-2xl font-extrabold tracking-[-0.02em] text-[#fffaf2] [text-wrap:balance] sm:text-3xl"
            >
              Pais, professores e irmãos mais novos: conheçam os Exploradores
            </h2>
            <p class="reading-measure text-sm leading-relaxed text-[#fffaf2]/95 [text-wrap:pretty] sm:text-base">
              Um espaço dedicado à faixa de <strong class="text-[#fde68a]">10 a 12 anos</strong>,
              com estudos bíblicos visuais, guias semanais e vídeos curtos pensados para a jornada
              dos pré-adolescentes.
            </p>
          </div>

          <a
            routerLink="/exploradores"
            class="inline-flex min-h-[48px] w-full shrink-0 items-center justify-center rounded-full bg-[#fbbf24] px-6 py-2.5 text-sm font-extrabold text-[#071c22] transition-colors hover:bg-[#fcd34d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fde68a] active:opacity-85 sm:w-auto"
          >
            Explorar para 10–12 anos →
          </a>
        </div>
      </section>
    </div>
  `,
})
export class HomeComponent implements OnInit {
  private readonly homeService = inject(HomeService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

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
    (this.summary()?.latest_articles ?? []).slice(0, 5),
  );

  readonly latestArticle = computed<ArticleSummary | null>(() => this.latestArticles()[0] ?? null);

  readonly latestVideos = computed<readonly HomeVideoItem[]>(() =>
    (this.summary()?.latest_videos ?? []).slice(0, 7),
  );

  readonly latestVideoId = computed<string | null>(() => {
    const bundleVideoId = this.latestBundle()?.video_id ?? null;
    return (
      this.latestVideos()
        .map((video) => video.video_id ?? video.id)
        .find((videoId) => videoId && videoId !== bundleVideoId) ?? null
    );
  });

  readonly stats = computed<HomeStats | null>(() => this.summary()?.stats ?? null);

  readonly abracosKpis = computed<TeenBasesKpis | null>(
    () => this.summary()?.abracos_kpis ?? null,
  );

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
          hasPart: [
            {
              '@type': 'WebSite',
              name: 'Lamed Exploradores (10–12 anos)',
              url: 'https://lamed148.com.br/exploradores',
              inLanguage: 'pt-BR',
            },
          ],
        },
      ],
    });
  }
}
