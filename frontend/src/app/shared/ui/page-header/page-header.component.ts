import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'lmd-page-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .lmd-page-header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
    }

    .lmd-page-header__eyebrow {
      font-size: 0.75rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--brand-accent);
    }

    .lmd-page-header__title {
      margin-top: 0.25rem;
      font-size: 1.5rem;
      font-weight: 800;
      line-height: 1.15;
      color: var(--text-primary);
    }

    @media (min-width: 640px) {
      .lmd-page-header__title {
        font-size: 1.875rem;
      }
    }

    .lmd-page-header__subtitle {
      margin-top: 0.25rem;
      font-size: 0.875rem;
      color: var(--text-muted);
    }

    .lmd-page-header__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.625rem;
    }
  `,
  template: `
    <header class="lmd-page-header">
      <div>
        @if (eyebrow()) {
          <p class="lmd-page-header__eyebrow" data-part="eyebrow">{{ eyebrow() }}</p>
        }
        <h1 class="lmd-page-header__title" [attr.id]="headingId() || null">{{ title() }}</h1>
        @if (subtitle()) {
          <p class="lmd-page-header__subtitle" data-part="subtitle">{{ subtitle() }}</p>
        }
      </div>
      <div class="lmd-page-header__actions">
        <ng-content select="[actions]" />
      </div>
    </header>
  `,
})
export class LmdPageHeaderComponent {
  readonly title = input.required<string>();
  readonly eyebrow = input<string>('');
  readonly subtitle = input<string>('');
  readonly headingId = input<string>('');
}
