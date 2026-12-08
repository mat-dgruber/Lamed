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
          class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-4 text-sm font-bold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] hover:text-[var(--text-on-sculpt)]"
        >
          Compartilhar
        </button>
      }

      <button
        type="button"
        data-share="copy"
        (click)="copyLink()"
        class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
      >
        {{ copied() ? 'Link copiado!' : 'Copiar link' }}
      </button>

      <a
        data-share="whatsapp"
        [href]="whatsappUrl()"
        target="_blank"
        rel="noopener noreferrer"
        (click)="shared.emit('whatsapp')"
        class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
      >
        WhatsApp
      </a>

      <a
        data-share="telegram"
        [href]="telegramUrl()"
        target="_blank"
        rel="noopener noreferrer"
        (click)="shared.emit('telegram')"
        class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
      >
        Telegram
      </a>

      <a
        data-share="facebook"
        [href]="facebookUrl()"
        target="_blank"
        rel="noopener noreferrer"
        (click)="shared.emit('facebook')"
        class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
      >
        Facebook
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
