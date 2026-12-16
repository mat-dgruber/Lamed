import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

export type PillButtonVariant = 'amber' | 'wine' | 'dark' | 'ghost' | 'inverse';
export type PillButtonSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'lmd-pill-button',
  standalone: true,
  imports: [RouterLink, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-pill-btn {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      min-height: var(--touch-target-min, 2.75rem);
      min-width: var(--touch-target-min, 2.75rem);
      border-radius: var(--pill-radius, 9999px);
      font-weight: 700;
      text-decoration: none;
      border: 1px solid transparent;
      cursor: pointer;
      transition:
        transform 160ms cubic-bezier(0.22, 1, 0.36, 1),
        background-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
        border-color 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-pill-btn[data-size='sm'] {
      padding: 0.5rem 1rem;
      font-size: 0.875rem;
    }

    .lmd-pill-btn[data-size='md'] {
      padding: 0.625rem 1.25rem;
      font-size: 0.9375rem;
    }

    .lmd-pill-btn[data-size='lg'] {
      padding: 0.75rem 1.625rem;
      font-size: 1rem;
    }

    .lmd-pill-btn[data-variant='amber'] {
      background-color: var(--brand-action);
      color: var(--text-on-action);
    }

    .lmd-pill-btn[data-variant='wine'] {
      background-color: var(--brand-accent);
      color: var(--text-on-wine);
    }

    .lmd-pill-btn[data-variant='dark'] {
      background-color: var(--bg-sculpt);
      color: var(--text-on-sculpt);
      border-color: var(--border-strong);
    }

    .lmd-pill-btn[data-variant='ghost'] {
      background-color: transparent;
      color: var(--text-primary);
      border-color: var(--border-strong);
    }

    .lmd-pill-btn[data-variant='inverse'] {
      background-color: transparent;
      color: var(--text-on-sculpt);
      border-color: var(--text-on-sculpt);
    }

    .lmd-pill-btn:active:not(:disabled):not([aria-disabled='true']) {
      transform: scale(0.98);
    }

    .lmd-pill-btn:disabled,
    .lmd-pill-btn[aria-disabled='true'] {
      opacity: 0.58;
      cursor: not-allowed;
    }

    @media (hover: hover) {
      .lmd-pill-btn[data-variant='amber']:hover:not(:disabled):not([aria-disabled='true']) {
        background-color: var(--brand-action-hover);
        color: var(--text-on-action);
        transform: translateY(-1px);
      }

      .lmd-pill-btn[data-variant='wine']:hover:not(:disabled):not([aria-disabled='true']),
      .lmd-pill-btn[data-variant='dark']:hover:not(:disabled):not([aria-disabled='true']),
      .lmd-pill-btn[data-variant='ghost']:hover:not(:disabled):not([aria-disabled='true']) {
        background-color: var(--bg-surface-warm);
        color: var(--text-primary);
        transform: translateY(-1px);
      }

      .lmd-pill-btn[data-variant='inverse']:hover:not(:disabled):not([aria-disabled='true']) {
        background-color: var(--text-on-sculpt);
        color: var(--bg-sculpt);
        transform: translateY(-1px);
      }
    }

    .lmd-spinner {
      position: absolute;
      width: 1.125rem;
      height: 1.125rem;
      border-radius: 9999px;
      border: 2px solid currentColor;
      border-right-color: transparent;
      animation: lmd-spin 650ms linear infinite;
    }

    @keyframes lmd-spin {
      to {
        transform: rotate(360deg);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-pill-btn {
        transition-duration: 0.01ms;
      }
      .lmd-spinner {
        animation-duration: 0.01ms;
      }
    }
  `,
  template: `
    <ng-template #btnLabel>
      <span [class.opacity-0]="loading()" class="inline-flex items-center gap-2">
        <ng-content />
      </span>
      @if (loading()) {
        <span class="lmd-spinner" aria-hidden="true"></span>
      }
    </ng-template>

    @if (routerLink()) {
      <a
        [routerLink]="routerLink()"
        class="lmd-pill-btn"
        [class.w-full]="fullWidth()"
        [attr.data-variant]="variant()"
        [attr.data-size]="size()"
        [attr.aria-label]="ariaLabel()"
        [attr.aria-disabled]="disabled() || loading() ? 'true' : null"
        [attr.aria-busy]="loading() ? 'true' : null"
      >
        <ng-container *ngTemplateOutlet="btnLabel" />
      </a>
    } @else if (href()) {
      <a
        [href]="href()"
        [attr.target]="target()"
        [attr.rel]="target() === '_blank' ? 'noopener noreferrer' : null"
        class="lmd-pill-btn"
        [class.w-full]="fullWidth()"
        [attr.data-variant]="variant()"
        [attr.data-size]="size()"
        [attr.aria-label]="ariaLabel()"
        [attr.aria-disabled]="disabled() || loading() ? 'true' : null"
        [attr.aria-busy]="loading() ? 'true' : null"
      >
        <ng-container *ngTemplateOutlet="btnLabel" />
      </a>
    } @else {
      <button
        [type]="type()"
        [disabled]="disabled() || loading()"
        class="lmd-pill-btn"
        [class.w-full]="fullWidth()"
        [attr.data-variant]="variant()"
        [attr.data-size]="size()"
        [attr.aria-label]="ariaLabel()"
        [attr.aria-busy]="loading() ? 'true' : null"
        (click)="onClick($event)"
      >
        <ng-container *ngTemplateOutlet="btnLabel" />
      </button>
    }
  `,
})
export class PillButtonComponent {
  readonly variant = input<PillButtonVariant>('amber');
  readonly size = input<PillButtonSize>('md');
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly disabled = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly href = input<string | null>(null);
  readonly routerLink = input<string | unknown[] | null>(null);
  readonly target = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly fullWidth = input<boolean>(false);

  readonly clicked = output<MouseEvent>();

  onClick(event: MouseEvent): void {
    if (this.disabled() || this.loading()) {
      event.preventDefault();
      return;
    }
    this.clicked.emit(event);
  }
}
