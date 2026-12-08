import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, PLATFORM_ID } from '@angular/core';

@Component({
  selector: 'lmd-skip-link',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      [href]="'#' + targetId()"
      (click)="focusTarget($event)"
      class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[var(--z-toast)] focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-[var(--pill-radius)] focus:bg-[var(--brand-action)] focus:px-5 focus:py-2.5 focus:text-sm focus:font-bold focus:text-[var(--text-on-action)] focus:shadow-[var(--shadow-elevated)]"
    >
      {{ label() }}
    </a>
  `,
})
export class SkipLinkComponent {
  readonly targetId = input<string>('main-content');
  readonly label = input<string>('Pular para o conteúdo principal');

  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  focusTarget(event: Event): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const target = this.document.getElementById(this.targetId());
    if (target) {
      event.preventDefault();
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
      }
      target.focus();
    }
  }
}
