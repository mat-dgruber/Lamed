import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

function extractDeepestTitle(snapshot: ActivatedRouteSnapshot | undefined): string | undefined {
  let current = snapshot;
  let resolved: string | undefined;
  while (current) {
    if (typeof current.title === 'string' && current.title.trim()) {
      resolved = current.title.trim();
    }
    current = current.firstChild ?? undefined;
  }
  return resolved;
}

@Component({
  selector: 'lmd-route-announcer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {{ currentAnnouncement() }}
    </div>
  `,
})
export class RouteAnnouncerComponent {
  readonly prefix = input<string>('Página carregada: ');
  readonly currentAnnouncement = signal<string>('');

  private readonly router = inject(Router, { optional: true });
  private readonly title = inject(Title, { optional: true });
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.router?.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        const snapshotTitle = extractDeepestTitle(this.router?.routerState?.snapshot?.root);
        const docTitle = this.title?.getTitle()?.trim() || this.document.title?.trim();
        const resolved = snapshotTitle || docTitle || 'Nova página';
        this.currentAnnouncement.set(`${this.prefix()}${resolved}`);
      });
  }
}
