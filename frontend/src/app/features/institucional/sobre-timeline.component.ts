import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RevealDirective } from '../../shared/ui';

export interface TimelineMilestone {
  readonly era: string;
  readonly title: string;
  readonly description: string;
  readonly current?: boolean;
}

const SPINE_X_BASE = 22;
const SPINE_X_SWING = 16;
const BLOB_SHAPES = [
  '60% 40% 55% 45% / 50% 60% 40% 50%',
  '40% 60% 35% 65% / 55% 40% 60% 45%',
  '55% 45% 40% 60% / 45% 55% 50% 50%',
  '45% 55% 65% 35% / 60% 40% 55% 45%',
  '65% 35% 45% 55% / 40% 60% 45% 55%',
  '50% 50% 60% 40% / 55% 45% 55% 45%',
];

@Component({
  selector: 'lmd-sobre-timeline',
  standalone: true,
  imports: [RevealDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .lmd-timeline-wrap {
      position: relative;
    }

    .lmd-timeline {
      display: flex;
      flex-direction: column;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .lmd-timeline-spine {
      display: none;
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
      pointer-events: none;
    }

    .lmd-timeline-spine path {
      fill: none;
      stroke: var(--border-strong);
      stroke-width: 2;
      stroke-linecap: round;
      vector-effect: non-scaling-stroke;
    }

    .lmd-timeline-item {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1.5rem;
      padding-block: 1.5rem;
    }

    .lmd-timeline-bubble-wrap {
      flex: 0 0 auto;
    }

    .lmd-timeline-item:not(.lmd-reveal) .lmd-timeline-bubble-wrap,
    .lmd-timeline-item.is-in .lmd-timeline-bubble-wrap {
      animation: lmd-timeline-grow 520ms var(--ease-out) backwards;
    }

    .lmd-timeline-bubble {
      display: grid;
      place-items: center;
      padding: 0.75rem;
      border: 2px solid var(--border-strong);
      background-color: var(--bg-surface-warm);
      color: var(--brand-accent);
      font-size: 0.8125rem;
      font-weight: 800;
      line-height: 1.15;
      text-align: center;
      animation: lmd-timeline-float 6s ease-in-out infinite;
    }

    .lmd-timeline-bubble--current {
      border-color: var(--brand-accent);
      background-color: var(--brand-accent);
      color: var(--text-on-sculpt);
    }

    .lmd-timeline-text {
      flex: 1 1 12rem;
      max-width: 40ch;
    }

    @media (min-width: 40rem) {
      .lmd-timeline-spine {
        display: block;
      }

      .lmd-timeline-item {
        flex-wrap: nowrap;
        height: 16rem;
        padding-block: 0;
      }

      .lmd-timeline-text {
        position: absolute;
        top: 50%;
        left: 52%;
        right: 0;
        max-width: none;
        transform: translateY(-50%);
      }
    }

    @keyframes lmd-timeline-grow {
      from {
        transform: scale(0.4);
      }
      to {
        transform: scale(1);
      }
    }

    @keyframes lmd-timeline-float {
      0%,
      100% {
        transform: translateY(0);
      }
      50% {
        transform: translateY(-8px);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-timeline-bubble-wrap,
      .lmd-timeline-bubble {
        animation: none;
      }
    }
  `,
  template: `
    <div class="lmd-timeline-wrap">
      <svg class="lmd-timeline-spine" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path [attr.d]="spinePath()" />
      </svg>
      <ol class="lmd-timeline">
        @for (milestone of milestones(); track milestone.title; let i = $index) {
          <li lmdReveal class="lmd-timeline-item" [attr.aria-current]="milestone.current ? 'step' : null">
            <span
              class="lmd-timeline-bubble-wrap"
              [style.margin-left]="bubbleMargin(i, milestone)"
            >
              <span
                class="lmd-timeline-bubble"
                [class.lmd-timeline-bubble--current]="milestone.current"
                [style.width.px]="bubbleSize(i, milestone)"
                [style.height.px]="bubbleSize(i, milestone)"
                [style.border-radius]="blobShape(i)"
                [style.animation-delay.s]="-i * 1.1"
              >
                {{ milestone.era }}
              </span>
            </span>
            <div class="lmd-timeline-text space-y-2">
              <h3 class="text-base font-extrabold text-[var(--text-primary)]">{{ milestone.title }}</h3>
              <p class="text-sm leading-relaxed text-[var(--text-body)]">{{ milestone.description }}</p>
            </div>
          </li>
        }
      </ol>
    </div>
  `,
})
export class SobreTimelineComponent {
  readonly milestones = input.required<readonly TimelineMilestone[]>();

  readonly spinePath = computed(() => {
    const n = this.milestones().length;
    const points = this.milestones().map((_, i) => ({
      x: this.xAt(i),
      y: ((i + 0.5) / n) * 100,
    }));
    return points.reduce((d, p, i, all) => {
      const prev = all[i - 1];
      if (!prev) {
        return `M ${p.x} ${p.y}`;
      }
      const midY = (prev.y + p.y) / 2;
      return `${d} C ${prev.x} ${midY}, ${p.x} ${midY}, ${p.x} ${p.y}`;
    }, '');
  });

  xAt(i: number): number {
    return SPINE_X_BASE + (SPINE_X_SWING * (1 + Math.sin(i * 1.3))) / 2;
  }

  blobShape(i: number): string {
    return BLOB_SHAPES[i % BLOB_SHAPES.length] ?? '';
  }

  bubbleSize(i: number, milestone: TimelineMilestone): number {
    return milestone.current ? 176 : Math.min(88 + i * 14, 158);
  }

  bubbleMargin(i: number, milestone: TimelineMilestone): string {
    return `calc(${this.xAt(i)}% - ${this.bubbleSize(i, milestone) / 2}px)`;
  }
}
