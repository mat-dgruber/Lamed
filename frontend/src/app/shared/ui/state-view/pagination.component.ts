import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'lmd-pagination',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav
      [attr.aria-label]="label()"
      class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4"
    >
      <button
        type="button"
        data-dir="prev"
        [disabled]="!hasPrevious() || loading()"
        (click)="previous.emit()"
        class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] disabled:cursor-not-allowed disabled:opacity-45"
      >
        ← Anterior
      </button>

      @if (pageInfo()) {
        <span class="tabular-nums text-sm font-medium text-[var(--text-muted)]" aria-live="polite">
          {{ pageInfo() }}
        </span>
      }

      <button
        type="button"
        data-dir="next"
        [disabled]="!hasNext() || loading()"
        (click)="next.emit()"
        class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-5 text-sm font-bold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] hover:text-[var(--text-on-sculpt)] disabled:cursor-not-allowed disabled:opacity-45"
      >
        Próxima →
      </button>
    </nav>
  `,
})
export class PaginationComponent {
  readonly hasPrevious = input<boolean>(false);
  readonly hasNext = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly label = input<string>('Paginação');
  readonly pageInfo = input<string>('');

  readonly previous = output<void>();
  readonly next = output<void>();
}
