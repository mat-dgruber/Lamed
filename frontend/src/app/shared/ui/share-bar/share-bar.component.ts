import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { ToastService } from '../toast-region/toast.service';

export type ShareChannel = 'native' | 'copy' | 'whatsapp' | 'telegram' | 'facebook';

@Component({
  selector: 'lmd-share-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Compartilhar conteúdo">
      @if (canNativeShare()) {
        <button
          type="button"
          data-share="native"
          (click)="nativeShare()"
          [attr.aria-label]="compact() ? 'Compartilhar' : null"
          [attr.title]="compact() ? 'Compartilhar' : null"
          [class.px-4]="!compact()"
          [class.w-11]="compact()"
          class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--pill-radius)] bg-[var(--brand-action)] text-sm font-bold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)]"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
          @if (!compact()) {
            <span>Compartilhar</span>
          }
        </button>
      }

      <button
        type="button"
        data-share="copy"
        (click)="copyLink()"
        [attr.aria-label]="compact() ? 'Copiar link' : null"
        [attr.title]="compact() ? 'Copiar link' : null"
        [class.px-4]="!compact()"
        [class.w-11]="compact()"
        class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
      >
        @if (copied()) {
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        } @else {
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        }
        @if (!compact()) {
          <span>{{ copied() ? 'Link copiado!' : 'Copiar link' }}</span>
        }
      </button>

      <a
        data-share="whatsapp"
        [href]="whatsappUrl()"
        target="_blank"
        rel="noopener noreferrer"
        (click)="shared.emit('whatsapp')"
        [attr.aria-label]="compact() ? 'Compartilhar no WhatsApp' : null"
        [attr.title]="compact() ? 'Compartilhar no WhatsApp' : null"
        [class.px-4]="!compact()"
        [class.w-11]="compact()"
        class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
        </svg>
        @if (!compact()) {
          <span>WhatsApp</span>
        }
      </a>

      <a
        data-share="telegram"
        [href]="telegramUrl()"
        target="_blank"
        rel="noopener noreferrer"
        (click)="shared.emit('telegram')"
        [attr.aria-label]="compact() ? 'Compartilhar no Telegram' : null"
        [attr.title]="compact() ? 'Compartilhar no Telegram' : null"
        [class.px-4]="!compact()"
        [class.w-11]="compact()"
        class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="22" y1="2" x2="11" y2="13" />
          <polygon points="22 2 15 22 11 13 2 9 22 2" />
        </svg>
        @if (!compact()) {
          <span>Telegram</span>
        }
      </a>

      <a
        data-share="facebook"
        [href]="facebookUrl()"
        target="_blank"
        rel="noopener noreferrer"
        (click)="shared.emit('facebook')"
        [attr.aria-label]="compact() ? 'Compartilhar no Facebook' : null"
        [attr.title]="compact() ? 'Compartilhar no Facebook' : null"
        [class.px-4]="!compact()"
        [class.w-11]="compact()"
        class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
        </svg>
        @if (!compact()) {
          <span>Facebook</span>
        }
      </a>

      <span class="sr-only" aria-live="polite">
        {{ copied() ? 'Link copiado para a área de transferência.' : '' }}
      </span>
    </div>
  `,
})
export class ShareBarComponent {
  readonly title = input.required<string>();
  readonly url = input<string>('');
  readonly text = input<string>('');
  readonly compact = input<boolean>(false);

  readonly shared = output<ShareChannel>();
  readonly copied = signal(false);

  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly toast = inject(ToastService, { optional: true });

  readonly resolvedUrl = computed(() => {
    const explicit = this.url().trim();
    if (explicit) {
      return explicit;
    }
    if (isPlatformBrowser(this.platformId)) {
      return this.document.defaultView?.location?.href ?? 'https://lamed148.com.br';
    }
    return 'https://lamed148.com.br';
  });

  readonly whatsappUrl = computed(() => {
    const body = `${this.title()} — ${this.resolvedUrl()}`;
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(body)}`;
  });

  readonly telegramUrl = computed(() => {
    return `https://t.me/share/url?url=${encodeURIComponent(this.resolvedUrl())}&text=${encodeURIComponent(this.title())}`;
  });

  readonly facebookUrl = computed(() => {
    return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(this.resolvedUrl())}`;
  });

  canNativeShare(): boolean {
    if (!isPlatformBrowser(this.platformId)) {
      return false;
    }
    const nav = this.document.defaultView?.navigator;
    return typeof nav?.share === 'function';
  }

  async nativeShare(): Promise<void> {
    if (!this.canNativeShare()) {
      return;
    }
    try {
      await this.document.defaultView!.navigator.share({
        title: this.title(),
        text: this.text() || this.title(),
        url: this.resolvedUrl(),
      });
      this.shared.emit('native');
    } catch {
      // User dismissed share sheet; no error toast needed.
    }
  }

  async copyLink(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const targetUrl = this.resolvedUrl();
    const clipboard = this.document.defaultView?.navigator?.clipboard;

    try {
      if (clipboard?.writeText) {
        await clipboard.writeText(targetUrl);
      } else {
        const temp = this.document.createElement('textarea');
        temp.value = targetUrl;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        this.document.body.appendChild(temp);
        temp.select();
        this.document.execCommand('copy');
        temp.remove();
      }
      this.copied.set(true);
      this.toast?.success('Link copiado para a área de transferência!');
      this.shared.emit('copy');
    } catch {
      this.toast?.danger('Não foi possível copiar o link automaticamente.');
    }
  }
}
