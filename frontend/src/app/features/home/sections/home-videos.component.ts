import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HomeVideoItem } from '../../../core/services/home.service';
import { RevealDirective, VideoFacadeComponent } from '../../../shared/ui';
import { formatHomeDate, youtubeThumbUrl } from '../home-formatters.utils';

@Component({
  selector: 'lmd-home-videos',
  standalone: true,
  imports: [RouterLink, VideoFacadeComponent, RevealDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-videos-band {
      background-color: var(--lamed-wine-800, #7a020f);
      color: var(--lamed-parchment-50, #fffaf2);
    }

    :host-context([data-theme='dark']) .lmd-videos-band {
      background-color: #54010a;
    }

    :host-context([data-theme='high-contrast']) .lmd-videos-band {
      background-color: #000000;
      border-top: 1px solid var(--lamed-hc-yellow);
      border-bottom: 1px solid var(--lamed-hc-yellow);
    }

    /* Exceção documentada (spec v4 §2): cantos assimétricos só em miniaturas. */
    .lmd-video-thumb-featured {
      border-radius: 24px 4px 24px 4px;
    }

    .lmd-video-thumb-side {
      border-radius: 4px 24px 4px 24px;
    }
  `,
  template: `
    <section
      lmdReveal
      aria-labelledby="home-videos-title"
      data-home-videos
      class="lmd-videos-band w-full"
    >
      <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div class="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/20 pb-4">
          <h2
            id="home-videos-title"
            class="font-serif text-2xl font-extrabold tracking-[-0.02em] text-[#fffaf2] [text-wrap:balance] sm:text-4xl"
          >
            Vídeos &amp; Shorts &#64;Lamed148
          </h2>
          <a
            routerLink="/videos"
            class="inline-flex min-h-[44px] items-center text-sm font-extrabold text-[#fbbf24] underline-offset-4 hover:underline"
          >
            Explorar vídeos →
          </a>
        </div>

        @if (videos().length > 0) {
        @if (featuredVideo(); as mainVideo) {
          <div class="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <!-- Episódio destaque (8 cols se houver secundários; 12 cols se for o único) -->
            <div [class]="secondaryVideos().length > 0 ? 'min-w-0 space-y-3 lg:col-span-8' : 'min-w-0 space-y-3 lg:col-span-12'">
              <div class="lmd-video-thumb-featured overflow-hidden border border-white/20">
                <lmd-video-facade [videoId]="mainVideo.id" [title]="mainVideo.title" />
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs font-bold text-[#fbbf24]">
                <span class="rounded-full bg-[#fbbf24] px-3 py-0.5 text-[#54010a]">{{ mainVideo.playlist_title || (mainVideo.is_short ? 'Short' : 'Estudo em Vídeo') }}</span>
                <span aria-hidden="true">·</span>
                <time class="tabular-nums text-[#fffaf2]" [attr.datetime]="mainVideo.published_at">
                  {{ formatDate(mainVideo.published_at) }}
                </time>
              </div>
              <h3 class="font-serif text-2xl font-extrabold leading-tight text-[#fffaf2] [text-wrap:balance] sm:text-3xl">
                {{ mainVideo.title }}
              </h3>
            </div>

            <!-- 2 vídeos/Shorts secundários empilhados (sem números decorativos) -->
            @if (secondaryVideos().length > 0) {
              <div class="divide-y divide-white/15 lg:col-span-4">
                @for (video of secondaryVideos(); track video.id) {
                  <article class="py-5 first:pt-0 last:pb-0">
                    <div class="lmd-video-thumb-side mb-3 overflow-hidden border border-white/20">
                      <lmd-video-facade [videoId]="video.id" [title]="video.title" />
                    </div>
                    <div class="space-y-1.5">
                      <div class="flex items-center gap-2 text-xs font-bold">
                        <span
                          [class]="video.is_short ? 'rounded-full bg-[#fbbf24] px-2.5 py-0.5 text-[#54010a]' : 'rounded-full border border-[#fbbf24]/60 px-2.5 py-0.5 text-[#fbbf24]'"
                        >
                          {{ video.is_short ? 'Short' : 'Episódio' }}
                        </span>
                        <time class="tabular-nums text-[#fffaf2]" [attr.datetime]="video.published_at">
                          {{ formatDate(video.published_at) }}
                        </time>
                      </div>
                      <h3 class="font-serif text-base font-extrabold leading-snug text-[#fffaf2]">
                        {{ video.title }}
                      </h3>
                    </div>
                  </article>
                }
              </div>
            }
          </div>
        }

        @if (shortVideos().length > 0) {
          <div data-home-shorts [class]="featuredVideo() ? 'mt-12 border-t border-white/20 pt-8' : ''">
            <h3 class="mb-5 font-serif text-xl font-extrabold text-[#fffaf2] sm:text-2xl">Shorts</h3>
            <ul class="grid grid-cols-2 gap-4 sm:grid-cols-4">
              @for (short of shortVideos(); track short.id; let i = $index) {
                <li>
                  <a
                    [href]="shortUrl(short)"
                    target="_blank"
                    rel="noopener noreferrer"
                    [class]="
                      (i % 2 === 0 ? 'lmd-video-thumb-featured' : 'lmd-video-thumb-side') +
                      ' group relative block aspect-[9/16] overflow-hidden border border-white/20 transition-shadow hover:ring-2 hover:ring-[#fbbf24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbf24]'
                    "
                  >
                    <img
                      [src]="shortThumb(short)"
                      alt=""
                      width="360"
                      height="640"
                      loading="lazy"
                      decoding="async"
                      class="absolute inset-0 h-full w-full object-cover"
                    />
                    <span class="absolute inset-0 bg-gradient-to-t from-[#54010a]/95 via-[#54010a]/30 to-transparent" aria-hidden="true"></span>
                    <span class="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-3">
                      <span class="w-fit rounded-full bg-[#fbbf24] px-2.5 py-0.5 text-xs font-extrabold text-[#54010a]">Short</span>
                      <span class="line-clamp-3 text-sm font-extrabold leading-snug text-[#fffaf2]">{{ short.title }}</span>
                    </span>
                  </a>
                </li>
              }
            </ul>
          </div>
        }
        } @else {
          <p data-home-videos-empty class="text-sm text-[#fffaf2]">
            Os próximos episódios do canal &#64;Lamed148 chegam em breve.
          </p>
        }
      </div>
    </section>
  `,
})
export class HomeVideosComponent {
  readonly videos = input<readonly HomeVideoItem[]>([]);

  private readonly episodes = computed(() => this.videos().filter((video) => !video.is_short));

  readonly featuredVideo = computed(() => this.episodes()[0] ?? null);
  readonly secondaryVideos = computed(() => this.episodes().slice(1, 3));
  readonly shortVideos = computed(() => this.videos().filter((video) => video.is_short).slice(0, 4));

  readonly formatDate = formatHomeDate;
  readonly shortThumb = (video: HomeVideoItem): string => youtubeThumbUrl(video.video_id ?? video.id);
  readonly shortUrl = (video: HomeVideoItem): string =>
    `https://www.youtube.com/shorts/${encodeURIComponent(video.video_id ?? video.id)}`;
}
