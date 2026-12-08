import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type SkeletonVariant = 'card' | 'line' | 'kpi' | 'avatar' | 'reader';

@Component({
  selector: 'lmd-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-skeleton-pulse {
      background-color: var(--border-subtle);
      animation: lmd-pulse 1.4s ease-in-out infinite;
    }

    @keyframes lmd-pulse {
      0%,
      100% {
        opacity: 0.55;
      }
      50% {
        opacity: 1;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-skeleton-pulse {
        animation: none;
      }
    }
  `,
  template: `
    <div aria-hidden="true" class="grid gap-4" [class]="gridClass()">
      @for (item of items(); track item) {
        @switch (variant()) {
          @case ('kpi') {
            <div class="lmd-skeleton-pulse h-28 rounded-[var(--card-radius)]"></div>
          }
          @case ('line') {
            <div class="lmd-skeleton-pulse h-4 w-full rounded-md"></div>
          }
          @case ('avatar') {
            <div class="lmd-skeleton-pulse h-12 w-12 rounded-full"></div>
          }
          @case ('reader') {
            <div class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] p-5">
              <div class="lmd-skeleton-pulse h-5 w-1/3 rounded-md"></div>
              <div class="lmd-skeleton-pulse h-4 w-full rounded-md"></div>
              <div class="lmd-skeleton-pulse h-4 w-5/6 rounded-md"></div>
              <div class="lmd-skeleton-pulse h-4 w-4/6 rounded-md"></div>
            </div>
          }
          @default {
            <div class="lmd-skeleton-pulse h-64 rounded-[var(--card-radius)]"></div>
          }
        }
      }
    </div>
  `,
})
export class SkeletonComponent {
  readonly variant = input<SkeletonVariant>('card');
  readonly count = input<number>(1);
  readonly columnsClass = input<string>('');

  readonly items = computed(() =>
    Array.from({ length: Math.max(1, this.count()) }, (_, idx) => idx),
  );

  readonly gridClass = computed(() => {
    const custom = this.columnsClass().trim();
    if (custom) {
      return custom;
    }
    if (this.variant() === 'kpi' && this.count() > 1) {
      return 'grid-cols-2 lg:grid-cols-4';
    }
    if (this.variant() === 'card' && this.count() > 1) {
      return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';
    }
    return 'grid-cols-1';
  });
}
