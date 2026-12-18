import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { AnalyticsService } from '../../../core/analytics/analytics.service';

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{6,20}$/;

@Component({
  selector: 'lmd-video-facade',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-video-box {
      position: relative;
      width: 100%;
      overflow: hidden;
      border-radius: var(--card-radius, 1.5rem);
      background-color: var(--bg-sculpt);
      border: 1px solid var(--border-subtle);
      aspect-ratio: 16 / 9;
    }

    .lmd-video-box[data-short='true'] {
      aspect-ratio: 9 / 16;
      max-width: 22rem;
      margin-inline: auto;
    }
  `,
  template: `
    <div class="lmd-video-box" [attr.data-short]="isShort()">
      @if (activated() && embedUrl(); as safeUrl) {
        <iframe
          [src]="safeUrl"
          [title]="title()"
          class="h-full w-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
        ></iframe>
      } @else {
        <img
          [src]="thumbnailUrl()"
          [alt]="'Miniatura do vídeo: ' + title()"
          loading="lazy"
          decoding="async"
          (error)="onThumbnailError()"
          class="h-full w-full object-cover"
        />

        <button
          type="button"
          [attr.aria-label]="'Assistir vídeo: ' + title()"
          (click)="activate()"
          class="absolute inset-0 flex h-full w-full items-center justify-center bg-[var(--surface-overlay)]/35 transition-colors hover:bg-[var(--surface-overlay)]/50"
        >
          <span
            class="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[var(--brand-action)] text-[var(--text-on-action)] shadow-[var(--shadow-elevated)] transition-transform duration-200 hover:scale-105"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </button>
      }
    </div>
  `,
})
export class VideoFacadeComponent {
  readonly videoId = input.required<string>();
  readonly title = input.required<string>();
  readonly isShort = input<boolean>(false);
  readonly autoplay = input<boolean>(true);

  readonly played = output<string>();

  readonly activated = signal(false);
  private readonly useFallbackThumb = signal(false);

  private readonly sanitizer = inject(DomSanitizer);
  private readonly analytics = inject(AnalyticsService);

  readonly safeVideoId = computed(() => {
    const raw = this.videoId().trim();
    return YOUTUBE_ID_PATTERN.test(raw) ? raw : '';
  });

  readonly thumbnailUrl = computed(() => {
    const id = this.safeVideoId();
    if (!id) {
      return '';
    }
    const quality = this.useFallbackThumb() ? 'sddefault.jpg' : 'maxresdefault.jpg';
    return `https://i.ytimg.com/vi/${id}/${quality}`;
  });

  readonly embedUrl = computed<SafeResourceUrl | null>(() => {
    const id = this.safeVideoId();
    if (!id) {
      return null;
    }
    const autoplayParam = this.autoplay() ? '?autoplay=1&rel=0' : '?rel=0';
    const rawUrl = `https://www.youtube-nocookie.com/embed/${id}${autoplayParam}`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(rawUrl);
  });

  onThumbnailError(): void {
    if (!this.useFallbackThumb()) {
      this.useFallbackThumb.set(true);
    }
  }

  activate(): void {
    const id = this.safeVideoId();
    if (!id) {
      return;
    }
    this.activated.set(true);
    this.played.emit(id);
    this.analytics.trackEvent('video_play', {
      video_id: id,
      video_title: this.title(),
      is_short: this.isShort(),
    });
  }
}
