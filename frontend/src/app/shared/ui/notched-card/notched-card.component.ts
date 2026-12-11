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

    .lmd-notched-wrap--clickable {
      cursor: pointer;
    }

    .lmd-notched-wrap--media .lmd-notch-action {
      top: auto;
      bottom: 1rem;
    }

    .lmd-notched-card {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      height: 100%;
      min-height: 14rem;
      border-radius: 1rem;
      --notched-pad: 1.375rem;
      padding: var(--notched-pad);
      border: 1px solid var(--border-subtle);
      overflow: hidden;
      transition:
        transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
        border-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
        background-color 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-notched-card[data-variant='sculpt'] {
      background-color: var(--bg-sculpt);
      color: var(--text-on-sculpt);
      border-color: transparent;
    }

    .lmd-notched-card[data-variant='surface'] {
      background-color: var(--notched-card-bg, var(--bg-surface));
      color: var(--text-body);
    }

    .lmd-notched-card[data-variant='warm'] {
      background-color: var(--bg-surface-warm);
      color: var(--text-body);
    }

    .lmd-notch-action {
      position: absolute;
      top: 1rem;
      right: 1rem;
      z-index: 4;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: var(--pill-radius);
      border: 1px solid var(--border-subtle);
      background-color: var(--bg-surface-warm);
      color: var(--brand-accent);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      text-decoration: none;
      transition:
        background-color var(--dur-fast) var(--ease-out),
        border-color var(--dur-fast) var(--ease-out),
        color var(--dur-fast) var(--ease-out);
    }

    .lmd-notch-arrow {
      transition: transform var(--dur-fast) var(--ease-out);
    }

    .lmd-notched-media {
      margin: calc(-1 * var(--notched-pad)) calc(-1 * var(--notched-pad)) 1.25rem;
      aspect-ratio: 16 / 10;
      overflow: hidden;
    }

    @media (hover: hover) {
      .lmd-notched-wrap:hover .lmd-notched-card {
        transform: translateY(-2px);
        border-color: var(--border-strong);
      }

      .lmd-notched-wrap:hover .lmd-notch-action {
        background-color: var(--brand-action);
        border-color: var(--brand-action);
        color: var(--text-on-action);
      }

      .lmd-notched-wrap:hover .lmd-notch-arrow {
        transform: translate(1px, -1px);
      }
    }

    @container (max-width: 280px) {
      .lmd-notched-card {
        --notched-pad: 1.125rem;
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
    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- teclado usa o botão .lmd-notch-action; o clique no card é atalho de mouse -->
    <article
      class="lmd-notched-wrap"
      [class.lmd-notched-wrap--clickable]="wholeCardAction()"
      [class.lmd-notched-wrap--media]="hasMedia()"
      (click)="onCardClick($event)"
    >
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
        @if (hasMedia()) {
          <div class="lmd-notched-media">
            <ng-content select="[card-media]" />
          </div>
        }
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

        <div class="mt-4 pt-3 text-xs opacity-90" [class.pr-14]="hasMedia()">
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
  readonly hasMedia = input(false);
  readonly wholeCardAction = input(false);

  readonly actionClick = output<void>();

  onCardClick(event: MouseEvent): void {
    if (!this.wholeCardAction()) {
      return;
    }
    const target = event.target as HTMLElement;
    if (target.closest('a, button')) {
      return;
    }
    this.actionClick.emit();
  }
}
