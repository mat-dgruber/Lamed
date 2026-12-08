import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type KpiTone = 'default' | 'amber' | 'wine' | 'sculpt';

@Component({
  selector: 'lmd-kpi-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    .lmd-kpi-card {
      border-radius: var(--card-radius, 1.5rem);
      padding: 1.25rem;
      border: 1px solid var(--border-subtle);
      box-shadow: var(--shadow-card);
      background-color: var(--bg-surface);
      color: var(--text-body);
    }

    .lmd-kpi-card[data-tone='sculpt'] {
      background-color: var(--bg-sculpt);
      color: var(--text-on-sculpt);
    }

    .lmd-kpi-card[data-tone='amber'] {
      background-color: var(--bg-surface-warm);
    }

    .lmd-kpi-card[data-tone='wine'] {
      border-color: var(--brand-accent);
    }

    .lmd-kpi-value {
      font-size: clamp(1.75rem, 4cqw, 2.5rem);
      line-height: 1.1;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
  `,
  template: `
    <div class="lmd-kpi-card" [attr.data-tone]="tone()">
      <p
        class="text-xs font-bold uppercase tracking-wider"
        [class.text-[var(--text-muted)]]="tone() !== 'sculpt'"
        [class.opacity-85]="tone() === 'sculpt'"
      >
        {{ label() }}
      </p>

      <p
        class="lmd-kpi-value tabular-nums mt-2"
        [class.text-[var(--text-primary)]]="tone() !== 'sculpt'"
        [class.text-[var(--brand-action)]]="tone() === 'sculpt'"
      >
        {{ value() }}
      </p>

      @if (hint()) {
        <p
          class="mt-1.5 text-xs"
          [class.text-[var(--text-muted)]]="tone() !== 'sculpt'"
          [class.opacity-80]="tone() === 'sculpt'"
        >
          {{ hint() }}
        </p>
      }
    </div>
  `,
})
export class KpiCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input<string>('');
  readonly tone = input<KpiTone>('default');
}
