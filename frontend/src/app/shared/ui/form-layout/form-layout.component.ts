import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

export interface FormSection {
  readonly id: string;
  readonly label: string;
}

@Component({
  selector: 'lmd-form-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .lmd-form-layout__body {
      display: grid;
      gap: 1.5rem;
    }

    @media (min-width: 1024px) {
      .lmd-form-layout__body {
        grid-template-columns: minmax(0, 1fr) 20rem;
        align-items: start;
      }

      .lmd-form-layout__aside {
        position: sticky;
        top: 5rem;
      }
    }

    .lmd-form-layout__actions {
      position: sticky;
      bottom: 0;
      z-index: 2;
      margin-top: 1.5rem;
      border-top: 1px solid var(--border-subtle);
      background-color: var(--bg-surface);
      padding: 0.75rem 1rem;
    }

    .lmd-form-layout__nav a {
      display: inline-flex;
      min-height: 44px;
      align-items: center;
      border-radius: 0.75rem;
      padding: 0 0.75rem;
      font-weight: 700;
      color: var(--text-muted);
    }

    .lmd-form-layout__nav a[aria-current='true'] {
      color: var(--brand-accent);
      background-color: var(--bg-surface-warm);
    }

    .lmd-form-layout__nav a:focus-visible {
      outline: 2px solid var(--brand-accent);
      outline-offset: 2px;
    }

    @media (prefers-reduced-motion: no-preference) {
      .lmd-form-layout__nav a {
        transition: background-color 120ms ease-out;
      }
    }
  `,
  template: `
    @if (sections().length > 0) {
      <nav aria-label="Seções do formulário" class="lmd-form-layout__nav mb-4 flex flex-wrap gap-1">
        @for (section of sections(); track section.id) {
          <a
            [href]="'#' + section.id"
            [attr.aria-current]="effectiveActiveId() === section.id ? 'true' : null"
            (click)="scrollToSection(section.id, $event)"
          >{{ section.label }}</a>
        }
      </nav>
    }

    <div class="lmd-form-layout__body">
      <div class="min-w-0 space-y-6">
        <ng-content />
      </div>
      <aside class="lmd-form-layout__aside space-y-4" aria-label="Publicação">
        <ng-content select="[aside]" />
      </aside>
    </div>

    <div role="region" aria-label="Ações do formulário" class="lmd-form-layout__actions">
      <ng-content select="[actions]" />
    </div>
  `,
})
export class LmdFormLayoutComponent {
  readonly sections = input<readonly FormSection[]>([]);
  readonly activeId = signal<string | null>(null);
  readonly effectiveActiveId = computed(() => this.activeId() ?? this.sections()[0]?.id ?? null);

  scrollToSection(id: string, event: Event): void {
    event.preventDefault();
    this.activeId.set(id);
    const target = typeof document !== 'undefined' ? document.getElementById(id) : null;
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
