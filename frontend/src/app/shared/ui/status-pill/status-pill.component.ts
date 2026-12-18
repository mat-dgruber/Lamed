import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type PillTone = 'success' | 'warning' | 'neutral' | 'danger';

@Component({
  selector: 'lmd-status-pill',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
    }

    .lmd-status-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      border-radius: 9999px;
      border: 1px solid var(--border-subtle);
      padding: 0.125rem 0.625rem;
      font-size: 0.75rem;
      font-weight: 800;
      color: var(--text-primary);
      background-color: var(--bg-surface-warm);
    }

    .lmd-status-pill::before {
      content: '';
      width: 0.4375rem;
      height: 0.4375rem;
      border-radius: 9999px;
      background-color: currentColor;
    }

    .lmd-status-pill[data-tone='success'] {
      color: var(--status-success);
      background-color: var(--bg-surface);
    }

    .lmd-status-pill[data-tone='warning'] {
      color: var(--status-warning);
      background-color: var(--bg-surface);
    }

    .lmd-status-pill[data-tone='danger'] {
      color: var(--status-danger, var(--status-warning));
      background-color: var(--bg-surface);
    }
  `,
  template: `
    <span class="lmd-status-pill" [attr.data-tone]="tone()">
      <ng-content />
    </span>
  `,
})
export class LmdStatusPillComponent {
  readonly tone = input<PillTone>('neutral');
}
