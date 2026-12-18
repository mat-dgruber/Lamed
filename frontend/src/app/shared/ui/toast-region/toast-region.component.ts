import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core';
import { ToastService, ToastTone } from './toast.service';

@Component({
  selector: 'lmd-toast-region',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-toast-region {
      position: fixed;
      right: calc(1.25rem + env(safe-area-inset-right, 0px));
      bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px));
      z-index: var(--z-toast);
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
      width: min(23rem, calc(100vw - 2rem));
      pointer-events: none;
    }

    .lmd-toast-card {
      pointer-events: auto;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      border-radius: 1rem;
      padding: 0.75rem 0.75rem 0.75rem 0.875rem;
      background-color: var(--glass-bg, var(--bg-surface));
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      color: var(--text-primary);
      border: 1px solid var(--border-strong);
      box-shadow: 0 12px 32px -8px rgba(0, 0, 0, 0.16), 0 4px 12px -4px rgba(0, 0, 0, 0.08);
      transition:
        opacity var(--dur-fast) var(--ease-out),
        transform var(--dur-fast) var(--ease-out);
    }

    .lmd-toast-icon {
      display: inline-flex;
      height: 2rem;
      width: 2rem;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      border-radius: 9999px;
      background-color: color-mix(in srgb, currentColor 14%, transparent);
    }

    @starting-style {
      .lmd-toast-card {
        opacity: 0;
        transform: translateY(10px) scale(0.97);
      }
    }

    .lmd-toast-card.is-leaving {
      opacity: 0;
      transform: translateY(6px) scale(0.97);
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
          [attr.role]="toast.tone === 'danger' ? 'alert' : 'status'"
        >
          <span class="lmd-toast-icon" [style.color]="toneColor(toast.tone)" aria-hidden="true">
            @switch (toast.tone) {
              @case ('success') {
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              }
              @case ('warning') {
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                  <path d="M12 9v4" />
                  <path d="M12 17h.01" />
                </svg>
              }
              @case ('danger') {
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <path d="m15 9-6 6" />
                  <path d="m9 9 6 6" />
                </svg>
              }
              @default {
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4" />
                  <path d="M12 8h.01" />
                </svg>
              }
            }
          </span>

          <div class="min-w-0 flex-1 space-y-0.5 text-sm leading-snug">
            @if (toast.title) {
              <p class="font-extrabold text-[var(--text-primary)]">{{ toast.title }}</p>
            }
            <p class="font-semibold text-[var(--text-primary)]">{{ toast.message }}</p>
          </div>

          <button
            type="button"
            aria-label="Fechar notificação"
            (click)="toastService.dismiss(toast.id)"
            class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-warm)] hover:text-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]"
          >
            <svg
              width="16"
              height="16"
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
