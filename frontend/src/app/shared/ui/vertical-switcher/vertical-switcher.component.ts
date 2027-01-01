import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { isExploradoresPath, type Vertical } from '../../../core/models/vertical.model';

@Component({
  selector: 'lmd-vertical-switcher',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-vs-track {
      position: relative;
      display: inline-grid;
      grid-template-columns: 1fr 1fr;
      align-items: center;
      min-height: 2.75rem;
      padding: 0.2rem;
      border-radius: 9999px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background-color: rgba(255, 255, 255, 0.08);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    @media (prefers-reduced-transparency: reduce) {
      .lmd-vs-track {
        backdrop-filter: none;
        -webkit-backdrop-filter: none;
        background-color: var(--bg-sculpt);
      }
    }

    .lmd-vs-track[data-surface='light'] {
      border-color: var(--border-subtle);
      background-color: var(--bg-surface-warm);
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }

    .lmd-vs-thumb {
      position: absolute;
      inset-block: 0.2rem;
      inset-inline-start: 0.2rem;
      width: calc(50% - 0.2rem);
      border-radius: 9999px;
      background-color: rgba(255, 255, 255, 0.2);
      border: 1px solid rgba(255, 255, 255, 0.22);
      pointer-events: none;
      transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-vs-track[data-active='exploradores'] .lmd-vs-thumb {
      transform: translateX(100%);
    }

    .lmd-vs-track[data-surface='light'] .lmd-vs-thumb {
      background-color: var(--bg-surface);
      border-color: var(--border-subtle);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    }

    .lmd-vs-link {
      position: relative;
      z-index: 1;
      display: inline-flex;
      min-height: 2.75rem;
      align-items: center;
      justify-content: center;
      border-radius: 9999px;
      padding: 0 0.85rem;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.01em;
      white-space: nowrap;
      color: rgba(255, 250, 242, 0.78);
      transition: color 220ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-vs-link:hover {
      color: var(--text-on-sculpt, #fffaf2);
    }

    .lmd-vs-link[aria-current='page'] {
      color: var(--text-on-sculpt, #fffaf2);
    }

    .lmd-vs-link:focus-visible {
      outline: 2px solid var(--link-on-dark);
      outline-offset: 2px;
    }

    .lmd-vs-track[data-surface='light'] .lmd-vs-link {
      color: var(--text-muted);
    }

    .lmd-vs-track[data-surface='light'] .lmd-vs-link:hover,
    .lmd-vs-track[data-surface='light'] .lmd-vs-link[aria-current='page'] {
      color: var(--text-primary);
    }

    .lmd-vs-track[data-surface='light'] .lmd-vs-link:focus-visible {
      outline-color: var(--border-focus);
    }

    @media (forced-colors: active) {
      .lmd-vs-thumb {
        display: none;
      }

      .lmd-vs-link[aria-current='page'] {
        background-color: Highlight;
        color: HighlightText;
        forced-color-adjust: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-vs-thumb,
      .lmd-vs-link {
        transition: none;
      }
    }
  `,
  template: `
    <div
      role="group"
      aria-label="Alternar público-alvo"
      class="lmd-vs-track"
      [attr.data-active]="activeVertical()"
      [attr.data-surface]="surface()"
    >
      <span class="lmd-vs-thumb" aria-hidden="true"></span>
      <a
        routerLink="/"
        [attr.aria-current]="activeVertical() === 'adolescentes' ? 'page' : null"
        (click)="selected.emit('adolescentes')"
        class="lmd-vs-link min-h-[2.75rem]"
      >
        Adolescentes
      </a>
      <a
        routerLink="/exploradores"
        [attr.aria-current]="activeVertical() === 'exploradores' ? 'page' : null"
        (click)="selected.emit('exploradores')"
        class="lmd-vs-link min-h-[2.75rem]"
      >
        Exploradores
      </a>
    </div>
  `,
})
export class VerticalSwitcherComponent {
  readonly active = input<Vertical | undefined>(undefined);
  readonly surface = input<'header' | 'light'>('header');
  readonly selected = output<Vertical>();

  private readonly router = inject(Router, { optional: true });
  private readonly currentPath = this.router
    ? toSignal(
        this.router.events.pipe(
          filter((e): e is NavigationEnd => e instanceof NavigationEnd),
          map((e) => e.urlAfterRedirects),
          startWith(this.router.url),
        ),
        { initialValue: this.router.url },
      )
    : signal('/');

  readonly activeVertical = computed<Vertical>(
    () => this.active() ?? (isExploradoresPath(this.currentPath()) ? 'exploradores' : 'adolescentes'),
  );
}
