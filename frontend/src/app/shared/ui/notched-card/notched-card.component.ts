import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

export type NotchedCardVariant = 'sculpt' | 'surface' | 'warm';

@Component({
  selector: 'lmd-notched-card',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    .lmd-notched-wrap {
      position: relative;
      height: 100%;
    }

    .lmd-notched-card {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      height: 100%;
      min-height: 16rem;
      border-radius: var(--card-radius, 1.5rem);
      padding: 1.5rem;
      border: 1px solid var(--border-subtle);
      box-shadow: var(--shadow-card);
      overflow: hidden;
      transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-notched-card[data-variant='sculpt'] {
      background-color: var(--bg-sculpt);
      color: var(--text-on-sculpt);
    }

    .lmd-notched-card[data-variant='surface'] {
      background-color: var(--notched-card-bg, var(--bg-surface));
      color: var(--text-body);
    }

    .lmd-notched-card[data-variant='warm'] {
      background-color: var(--bg-surface-warm);
      color: var(--text-body);
    }

    .lmd-notched-card::before {
      content: '';
      position: absolute;
      top: -1px;
      right: -1px;
      width: 4rem;
      height: 4rem;
      background-color: var(--notch-cutout-bg, var(--bg-canvas));
      border-bottom-left-radius: 1.75rem;
      z-index: 2;
    }

    .lmd-notch-action {
      position: absolute;
      top: 0.375rem;
      right: 0.375rem;
      z-index: 4;
      width: var(--notched-btn-size, 3rem);
      height: var(--notched-btn-size, 3rem);
      border-radius: var(--pill-radius);
      border: 1px solid transparent;
      background-color: var(--brand-action);
      color: var(--text-on-action);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      text-decoration: none;
      transition:
        transform 180ms cubic-bezier(0.22, 1, 0.36, 1),
        background-color 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-notch-arrow {
      transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @media (hover: hover) {
      .lmd-notched-wrap:hover .lmd-notched-card {
        transform: translateY(-4px);
      }

      .lmd-notched-wrap:hover .lmd-notch-action {
        transform: scale(1.06);
        background-color: var(--brand-action-hover);
        color: var(--text-on-sculpt);
      }

      .lmd-notched-wrap:hover .lmd-notch-arrow {
        transform: rotate(8deg);
      }
    }

    @container (max-width: 280px) {
      .lmd-notched-card {
        padding: 1.125rem;
        min-height: 13.5rem;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-notched-card,
      .lmd-notch-action,
      .lmd-notch-arrow {
        transition-duration: 0.01ms;
      }

      .lmd-notched-wrap:hover .lmd-notched-card,
      .lmd-notched-wrap:hover .lmd-notch-action,
      .lmd-notched-wrap:hover .lmd-notch-arrow {
        transform: none;
      }
    }
  `,
  template: `
    <article class="lmd-notched-wrap">
      @if (actionRouterLink()) {
        <a
          [routerLink]="actionRouterLink()"
          class="lmd-notch-action"
          [attr.aria-label]="actionLabel()"
        >
          <svg
            class="lmd-notch-arrow"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M7 17 17 7" />
            <path d="M7 7h10v10" />
          </svg>
        </a>
      } @else if (actionHref()) {
        <a
          [href]="actionHref()"
          class="lmd-notch-action"
          [attr.aria-label]="actionLabel()"
        >
          <svg
            class="lmd-notch-arrow"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M7 17 17 7" />
            <path d="M7 7h10v10" />
          </svg>
        </a>
      } @else {
        <button
          type="button"
          class="lmd-notch-action"
          [attr.aria-label]="actionLabel()"
          (click)="actionClick.emit()"
        >
          <svg
            class="lmd-notch-arrow"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M7 17 17 7" />
            <path d="M7 7h10v10" />
          </svg>
        </button>
      }

      <div class="lmd-notched-card" [attr.data-variant]="variant()">
        <div class="space-y-3">
          @if (eyebrow()) {
            <p class="pr-14 text-xs font-bold uppercase tracking-wider text-[var(--brand-action)]">
              {{ eyebrow() }}
            </p>
          }

          @if (title()) {
            <h3
              class="pr-14 text-lg font-extrabold leading-snug"
              [class.text-[var(--text-on-sculpt)]]="variant() === 'sculpt'"
              [class.text-[var(--text-primary)]]="variant() !== 'sculpt'"
            >
              {{ title() }}
            </h3>
          }

          <div class="text-sm leading-relaxed">
            <ng-content />
          </div>
        </div>

        <div class="mt-4 pt-3 text-xs opacity-90">
          <ng-content select="[card-footer]" />
        </div>
      </div>
    </article>
  `,
})
export class NotchedCardComponent {
  readonly title = input<string>('');
  readonly eyebrow = input<string>('');
  readonly variant = input<NotchedCardVariant>('sculpt');
  readonly actionLabel = input<string>('Abrir conteúdo');
  readonly actionHref = input<string | null>(null);
  readonly actionRouterLink = input<string | unknown[] | null>(null);

  readonly actionClick = output<void>();
}
