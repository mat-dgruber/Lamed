import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';

export interface BreadcrumbItem {
  label: string;
  url?: string;
}

const CANONICAL_ORIGIN = 'https://lamed148.com.br';

@Component({
  selector: 'lmd-breadcrumbs',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length > 0) {
      <nav aria-label="Breadcrumb" class="mb-4 text-sm text-[var(--text-muted)]">
        <ol class="flex flex-wrap items-center gap-2">
          @for (item of items(); track $index; let last = $last) {
            <li class="inline-flex items-center gap-2">
              @if (!last && item.url) {
                <a
                  [routerLink]="item.url"
                  class="inline-flex min-h-[44px] items-center rounded-md px-1 font-medium text-[var(--text-primary)] underline-offset-4 hover:underline"
                >
                  {{ item.label }}
                </a>
                <span aria-hidden="true" class="text-[var(--text-muted)]">/</span>
              } @else if (last) {
                <span aria-current="page" class="font-bold text-[var(--text-primary)]">
                  {{ item.label }}
                </span>
              } @else {
                <span>{{ item.label }}</span>
                <span aria-hidden="true" class="text-[var(--text-muted)]">/</span>
              }
            </li>
          }
        </ol>
      </nav>
    }
  `,
})
export class BreadcrumbsComponent {
  readonly items = input.required<BreadcrumbItem[]>();
  readonly emitJsonLd = input<boolean>(true);
  readonly currentPath = input<string | null>(null);

  private readonly router = inject(Router, { optional: true });
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly routerUrl = signal<string>(this.router?.url ?? '/');
  private scriptEl: HTMLScriptElement | null = null;

  readonly activePath = computed(() => this.currentPath() ?? this.routerUrl());

  readonly shouldEmitJsonLd = computed(() => {
    if (!this.emitJsonLd()) {
      return false;
    }
    const path = this.activePath();
    if (path.startsWith('/admin')) {
      return false;
    }
    return this.items().length > 0;
  });

  readonly jsonLdPayload = computed(() => {
    if (!this.shouldEmitJsonLd()) {
      return null;
    }

    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: this.items().map((item, index) => {
        const entry: Record<string, unknown> = {
          '@type': 'ListItem',
          position: index + 1,
          name: item.label,
        };
        if (item.url) {
          entry['item'] = item.url.startsWith('http')
            ? item.url
            : `${CANONICAL_ORIGIN}${item.url.startsWith('/') ? '' : '/'}${item.url}`;
        }
        return entry;
      }),
    };
  });

  constructor() {
    this.router?.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.routerUrl.set(event.urlAfterRedirects);
      });

    effect(() => {
      const payload = this.jsonLdPayload();
      this.syncJsonLdScript(payload);
    });

    this.destroyRef.onDestroy(() => {
      this.removeScript();
    });
  }

  private syncJsonLdScript(payload: Record<string, unknown> | null): void {
    const head = this.document.head;
    if (!head) {
      return;
    }

    if (!payload) {
      this.removeScript();
      return;
    }

    if (!this.scriptEl) {
      this.scriptEl = this.document.createElement('script');
      this.scriptEl.type = 'application/ld+json';
      this.scriptEl.setAttribute('data-lmd-breadcrumbs', 'true');
      head.appendChild(this.scriptEl);
    }

    this.scriptEl.textContent = JSON.stringify(payload);
  }

  private removeScript(): void {
    if (this.scriptEl) {
      this.scriptEl.remove();
      this.scriptEl = null;
    }
  }
}
