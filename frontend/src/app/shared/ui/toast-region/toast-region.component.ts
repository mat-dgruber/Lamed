import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core';
import { ToastService, ToastTone } from './toast.service';

@Component({
  selector: 'lmd-toast-region',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-toast-region {
      position: fixed;
      right: calc(1rem + env(safe-area-inset-right, 0px));
      bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
      z-index: var(--z-toast);
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      width: min(24rem, calc(100vw - 2rem));
      pointer-events: none;
    }

    .lmd-toast-card {
      pointer-events: auto;
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      border-radius: 1rem;
      padding: 0.875rem 1rem;
      background-color: var(--bg-surface);
      color: var(--text-primary);
      border: 1px solid var(--border-strong);
      border-left-width: 4px;
      box-shadow: var(--shadow-elevated);
      transition:
        opacity var(--dur-fast) var(--ease-out),
        transform var(--dur-fast) var(--ease-out);
    }

    @starting-style {
      .lmd-toast-card {
        opacity: 0;
        transform: translateY(8px);
      }
    }

    .lmd-toast-card.is-leaving {
      opacity: 0;
      transform: translateY(4px);
    }
  `,
  template: `
    <div
      class="lmd-toast-region"
      aria-live="polite"
      aria-label="Notificações"
    >
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          data-toast-item
          class="lmd-toast-card"
          [class.is-leaving]="toast.leaving"
          [style.border-left-color]="toneColor(toast.tone)"
          [attr.role]="toast.tone === 'danger' ? 'alert' : 'status'"
        >
          <div class="min-w-0 flex-1 space-y-0.5 text-sm">
            @if (toast.title) {
              <p class="font-bold text-[var(--text-primary)]">{{ toast.title }}</p>
            }
            <p class="text-[var(--text-body)]">{{ toast.message }}</p>
          </div>

          <button
            type="button"
            aria-label="Fechar notificação"
            (click)="toastService.dismiss(toast.id)"
            class="-mr-1 -mt-1 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-warm)] hover:text-[var(--text-primary)]"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastRegionComponent {
  readonly toastService = inject(ToastService);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.toastService.toasts().length > 0) {
      this.toastService.dismissLatest();
    }
  }

  toneColor(tone: ToastTone): string {
    switch (tone) {
      case 'success':
        return 'var(--status-success)';
      case 'warning':
        return 'var(--status-warning)';
      case 'danger':
        return 'var(--status-danger)';
      default:
        return 'var(--status-info)';
    }
  }
}
