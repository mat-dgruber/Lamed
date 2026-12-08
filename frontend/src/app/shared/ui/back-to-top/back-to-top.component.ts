import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'lmd-back-to-top',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-back-to-top-sentinel {
      position: absolute;
      top: 0;
      left: 0;
      width: 1px;
      pointer-events: none;
      visibility: hidden;
    }

    .lmd-back-to-top-btn {
      position: fixed;
      right: calc(1.25rem + env(safe-area-inset-right, 0px));
      bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px));
      z-index: var(--z-sticky);
      width: var(--notched-btn-size, 3rem);
      height: var(--notched-btn-size, 3rem);
      border-radius: var(--pill-radius);
      border: 1px solid var(--border-subtle);
      background-color: var(--brand-action);
      color: var(--text-on-action);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: var(--shadow-elevated);
      transition:
        opacity 200ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
        background-color 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-back-to-top-btn[data-visible='false'] {
      opacity: 0;
      pointer-events: none;
      transform: translateY(12px) scale(0.92);
    }

    .lmd-back-to-top-btn[data-visible='true'] {
      opacity: 1;
      pointer-events: auto;
      transform: translateY(0) scale(1);
    }

    @media (hover: hover) {
      .lmd-back-to-top-btn[data-visible='true']:hover {
        background-color: var(--brand-action-hover);
        color: var(--text-on-sculpt);
        transform: translateY(-2px);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-back-to-top-btn {
        transition-duration: 0.01ms;
      }
      .lmd-back-to-top-btn[data-visible='false'] {
        transform: none;
      }
    }
  `,
  template: `
    <div
      #sentinel
      aria-hidden="true"
      class="lmd-back-to-top-sentinel"
      [style.height.px]="thresholdPx()"
    ></div>

    <button
      type="button"
      class="lmd-back-to-top-btn"
      [attr.data-visible]="visible()"
      [attr.aria-hidden]="!visible()"
      [attr.tabindex]="visible() ? 0 : -1"
      [attr.aria-label]="ariaLabel()"
      (click)="scrollToTop()"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 19V5" />
        <path d="m5 12 7-7 7 7" />
      </svg>
    </button>
  `,
})
export class BackToTopComponent implements AfterViewInit {
  readonly thresholdPx = input<number>(400);
  readonly ariaLabel = input<string>('Voltar ao topo');
  readonly focusTargetId = input<string>('main-content');

  readonly visible = signal(false);

  private readonly sentinelRef = viewChild<ElementRef<HTMLElement>>('sentinel');
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const sentinel = this.sentinelRef()?.nativeElement;
    if (typeof IntersectionObserver !== 'undefined' && sentinel) {
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            this.visible.set(!entry.isIntersecting);
          }
        },
        { threshold: 0 },
      );

      observer.observe(sentinel);
      this.destroyRef.onDestroy(() => observer.disconnect());
      return;
    }

    const win = this.document.defaultView;
    if (!win) {
      return;
    }

    const onScroll = () => {
      this.visible.set(win.scrollY > this.thresholdPx());
    };

    win.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    this.destroyRef.onDestroy(() => win.removeEventListener('scroll', onScroll));
  }

  scrollToTop(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const win = this.document.defaultView;
    const prefersReducedMotion =
      typeof win?.matchMedia === 'function' &&
      win.matchMedia('(prefers-reduced-motion: reduce)').matches;

    win?.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });

    const target =
      this.document.getElementById(this.focusTargetId()) ??
      this.document.querySelector('header') ??
      this.document.body;

    if (target instanceof HTMLElement) {
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
      }
      target.focus({ preventScroll: true });
    }
  }
}
