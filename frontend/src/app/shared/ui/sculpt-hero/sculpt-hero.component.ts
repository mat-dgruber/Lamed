import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type SculptHeroVariant = 'sculpt' | 'warm' | 'surface';

@Component({
  selector: 'lmd-sculpt-hero',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    .lmd-sculpt-hero {
      position: relative;
      border-radius: var(--card-radius, 1.5rem);
      padding: 1.5rem;
      border: 1px solid var(--border-subtle);
      box-shadow: var(--shadow-elevated);
      overflow: hidden;
    }

    .lmd-sculpt-hero[data-variant='sculpt'] {
      background-color: var(--bg-sculpt);
      color: var(--text-on-sculpt);
    }

    .lmd-sculpt-hero[data-variant='warm'] {
      background-color: var(--bg-surface-warm);
      color: var(--text-body);
    }

    .lmd-sculpt-hero[data-variant='surface'] {
      background-color: var(--bg-surface);
      color: var(--text-body);
    }

    .lmd-sculpt-grid {
      display: grid;
      gap: 1.5rem;
      grid-template-columns: 1fr;
      align-items: center;
    }

    @container (min-width: 960px) {
      .lmd-sculpt-hero {
        border-radius: var(--hero-radius, 1.75rem);
        padding: 2.5rem 2.75rem;
      }

      .lmd-sculpt-grid {
        grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.9fr);
        gap: 2.5rem;
      }
    }
  `,
  template: `
    <section class="lmd-sculpt-hero" [attr.data-variant]="variant()">
      <div class="lmd-sculpt-grid">
        <div class="space-y-4">
          <div class="empty:hidden">
            <ng-content select="[sculpt-badge]" />
          </div>

          @if (title()) {
            @if (headingLevel() === 2) {
              <h2
                class="font-extrabold tracking-tight"
                [class.text-[var(--text-on-sculpt)]]="variant() === 'sculpt'"
                [class.text-[var(--text-primary)]]="variant() !== 'sculpt'"
              >
                {{ title() }}
              </h2>
            } @else {
              <h1
                class="font-extrabold tracking-tight"
                [class.text-[var(--text-on-sculpt)]]="variant() === 'sculpt'"
                [class.text-[var(--text-primary)]]="variant() !== 'sculpt'"
              >
                {{ title() }}
              </h1>
            }
          }

          @if (subtitle()) {
            <p
              class="reading-measure text-base leading-relaxed sm:text-lg"
              [class.opacity-90]="variant() === 'sculpt'"
            >
              {{ subtitle() }}
            </p>
          }

          <ng-content />

          <div class="flex flex-wrap items-center gap-3 pt-1 empty:hidden">
            <ng-content select="[sculpt-actions]" />
          </div>
        </div>

        <div class="empty:hidden">
          <ng-content select="[sculpt-media]" />
        </div>
      </div>
    </section>
  `,
})
export class SculptHeroComponent {
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  readonly headingLevel = input<1 | 2>(1);
  readonly variant = input<SculptHeroVariant>('sculpt');
}
