import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { DrawerComponent } from '../drawer/drawer.component';
import { SkeletonComponent } from '../state-view/skeleton.component';
import { ToastService } from '../toast-region/toast.service';

export interface BibleVerseItem {
  number: number;
  text: string;
}

export interface BiblePassageData {
  reference: string;
  version?: string;
  verses: BibleVerseItem[];
}

@Component({
  selector: 'lmd-bible-drawer',
  standalone: true,
  imports: [DrawerComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <lmd-drawer
      [open]="open()"
      (openChange)="onOpenChange($event)"
      [title]="drawerTitle()"
      mode="auto"
      position="end"
    >
      @if (loading()) {
        <div role="status" aria-live="polite">
          <span class="sr-only">Carregando texto bíblico...</span>
          <lmd-skeleton variant="reader" [count]="1" />
        </div>
      } @else if (error()) {
        <div
          role="alert"
          class="rounded-[var(--card-radius)] border border-[var(--status-danger)] bg-[var(--bg-surface-warm)] p-5"
        >
          <p class="font-bold text-[var(--text-primary)]">Não foi possível abrir o texto bíblico</p>
          <p class="mt-1 text-sm text-[var(--text-body)]">{{ error() }}</p>
          <button
            type="button"
            (click)="retry.emit()"
            class="mt-4 inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-5 text-sm font-bold text-[var(--text-on-action)]"
          >
            Tentar novamente
          </button>
        </div>
      } @else {
        @if (passage(); as data) {
          <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              @if (data.version) {
                <span class="rounded-full bg-[var(--bg-surface-warm)] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  {{ data.version }}
                </span>
              }

              <button
                type="button"
                data-bible-copy
                data-copy-reference
                [attr.data-copied]="copied() || null"
                (click)="copyPassage(data)"
                class="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
              >
                @if (copied()) {
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    class="lmd-pop"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Copiado</span>
                } @else {
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>Copiar passagem</span>
                }
                <span class="sr-only" aria-live="polite">{{ copied() ? 'Copiado' : '' }}</span>
              </button>
            </div>

            <div class="reading-measure space-y-3 text-[1.05rem] leading-[1.75] text-[var(--text-body)]">
              @for (verse of data.verses; track verse.number) {
                <p>
                  <sup class="tabular-nums mr-1.5 font-extrabold text-[var(--brand-accent)]">
                    {{ verse.number }}
                  </sup>
                  <span>{{ verse.text }}</span>
                </p>
              }
            </div>
          </div>
        } @else {
          <p class="text-sm text-[var(--text-muted)]">
            Selecione uma referência bíblica no estudo para ler o texto completo aqui.
          </p>
        }
      }
    </lmd-drawer>
  `,
})
export class BibleDrawerComponent {
  readonly open = model<boolean>(false);
  readonly reference = input<string>('');
  readonly passage = input<BiblePassageData | null>(null);
  readonly loading = input<boolean>(false);
  readonly error = input<string | null>(null);

  readonly closed = output<void>();
  readonly retry = output<void>();
  readonly copyReference = output<string>();

  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly toast = inject(ToastService, { optional: true });
  readonly copied = signal(false);

  readonly drawerTitle = computed(() => {
    return this.passage()?.reference || this.reference() || 'Leitura Bíblica';
  });

  onOpenChange(next: boolean): void {
    this.open.set(next);
    if (!next) {
      this.closed.emit();
    }
  }

  async copyPassage(data: BiblePassageData): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const formatted = `${data.reference}\n${data.verses.map((v) => `${v.number} ${v.text}`).join(' ')}`;
    try {
      await this.document.defaultView?.navigator?.clipboard?.writeText(formatted);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
      this.toast?.success(`Passagem ${data.reference} copiada!`);
      this.copyReference.emit(data.reference);
    } catch {
      this.toast?.danger('Não foi possível copiar a passagem.');
    }
  }
}
