import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  input,
  model,
  output,
  PLATFORM_ID,
  viewChild,
} from '@angular/core';
import {
  getFocusableElements,
  lockBodyScroll,
  trapFocusInContainer,
  unlockBodyScroll,
} from '../utils/focus-trap';

export type DrawerMode = 'auto' | 'side' | 'bottom-sheet';
export type DrawerPosition = 'start' | 'end';

let drawerIdSeq = 0;

@Component({
  selector: 'lmd-drawer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-drawer-portal {
      position: fixed;
      inset: 0;
      z-index: var(--z-drawer, 200);
      display: flex;
    }

    .lmd-drawer-backdrop {
      position: fixed;
      inset: 0;
      z-index: 0;
      background-color: var(--surface-overlay);
    }

    .lmd-drawer-panel {
      position: fixed;
      z-index: 1;
      background-color: var(--bg-surface);
      color: var(--text-body);
      border: 1px solid var(--border-strong);
      box-shadow: var(--shadow-elevated);
      overflow-y: auto;
      padding: 1.25rem 1.25rem calc(1.25rem + env(safe-area-inset-bottom, 0px));
      animation: lmd-drawer-in var(--dur-base) var(--ease-out);
    }

    /* Side mode (Desktop / explicit side) */
    .lmd-drawer-panel[data-mode='side'],
    .lmd-drawer-panel[data-mode='auto'] {
      top: 0;
      bottom: 0;
      width: min(28rem, 92vw);
      height: 100dvh;
    }

    .lmd-drawer-panel[data-mode='side'][data-position='end'],
    .lmd-drawer-panel[data-mode='auto'][data-position='end'] {
      right: 0;
      border-top-left-radius: var(--card-radius, 1.5rem);
      border-bottom-left-radius: var(--card-radius, 1.5rem);
    }

    .lmd-drawer-panel[data-mode='side'][data-position='start'],
    .lmd-drawer-panel[data-mode='auto'][data-position='start'] {
      left: 0;
      border-top-right-radius: var(--card-radius, 1.5rem);
      border-bottom-right-radius: var(--card-radius, 1.5rem);
    }

    /* Bottom sheet mode (explicit or auto < 768px) */
    .lmd-drawer-panel[data-mode='bottom-sheet'] {
      left: 0;
      right: 0;
      bottom: 0;
      width: 100%;
      max-height: 85dvh;
      border-top-left-radius: var(--hero-radius, 1.75rem);
      border-top-right-radius: var(--hero-radius, 1.75rem);
    }

    @media (max-width: 767px) {
      .lmd-drawer-panel[data-mode='auto'],
      .lmd-drawer-panel[data-mode='auto'][data-position='end'],
      .lmd-drawer-panel[data-mode='auto'][data-position='start'] {
        top: auto;
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        height: auto;
        max-height: 85dvh;
        border-radius: var(--hero-radius, 1.75rem) var(--hero-radius, 1.75rem) 0 0;
      }
    }

    @keyframes lmd-drawer-in {
      from {
        opacity: 0;
        transform: translateY(12px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-drawer-panel {
        animation-duration: 0.01ms;
      }
    }
  `,
  template: `
    @if (open()) {
      <div #portalRoot class="lmd-drawer-portal">
        <div
          aria-hidden="true"
          class="lmd-drawer-backdrop"
          (click)="onBackdropClick()"
        ></div>

        <aside
          #drawerPanel
          data-lmd-drawer-panel
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          class="lmd-drawer-panel"
          [attr.data-mode]="mode()"
          [attr.data-position]="position()"
          [attr.aria-labelledby]="title() ? titleId : null"
          (keydown)="onKeydown($event)"
        >
          <div class="mb-4 flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
            @if (title()) {
              <h2 [id]="titleId" class="text-lg font-extrabold text-[var(--text-primary)]">
                {{ title() }}
              </h2>
            } @else {
              <span></span>
            }

            <button
              type="button"
              aria-label="Fechar painel"
              (click)="close()"
              class="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          <ng-content />
        </aside>
      </div>
    }
  `,
})
export class DrawerComponent {
  readonly open = model<boolean>(false);
  readonly title = input<string>('');
  readonly mode = input<DrawerMode>('auto');
  readonly position = input<DrawerPosition>('end');
  readonly closeOnBackdrop = input<boolean>(true);

  readonly closed = output<void>();

  readonly titleId = `lmd-drawer-title-${++drawerIdSeq}`;

  private readonly portalRoot = viewChild<ElementRef<HTMLElement>>('portalRoot');
  private readonly drawerPanel = viewChild<ElementRef<HTMLElement>>('drawerPanel');
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private previousFocus: HTMLElement | null = null;
  private isLocked = false;
  private attachedPortal: HTMLElement | null = null;

  constructor() {
    effect(() => {
      const isOpen = this.open();
      const portalEl = this.portalRoot()?.nativeElement ?? null;
      const panelEl = this.drawerPanel()?.nativeElement ?? null;

      if (!isPlatformBrowser(this.platformId)) {
        return;
      }

      if (isOpen && portalEl) {
        if (!this.previousFocus && this.document.activeElement instanceof HTMLElement) {
          this.previousFocus = this.document.activeElement;
        }
        const vertical = this.elementRef.nativeElement
          .closest('[data-vertical]')
          ?.getAttribute('data-vertical');
        if (vertical) {
          portalEl.setAttribute('data-vertical', vertical);
        } else {
          portalEl.removeAttribute('data-vertical');
        }
        if (portalEl.parentElement !== this.document.body) {
          this.document.body.appendChild(portalEl);
        }
        this.attachedPortal = portalEl;
        if (!this.isLocked) {
          lockBodyScroll(this.document);
          this.isLocked = true;
        }
        if (panelEl) {
          const focusable = getFocusableElements(panelEl);
          (focusable[0] ?? panelEl).focus();
        }
      } else {
        this.cleanupPortalAndFocus();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.cleanupPortalAndFocus();
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) {
      this.close();
    }
  }

  onKeydown(event: KeyboardEvent): void {
    const panelEl = this.drawerPanel()?.nativeElement;
    if (panelEl) {
      trapFocusInContainer(event, panelEl);
    }
  }

  onBackdropClick(): void {
    if (this.closeOnBackdrop()) {
      this.close();
    }
  }

  close(): void {
    if (!this.open()) {
      return;
    }
    this.open.set(false);
    this.closed.emit();
  }

  private cleanupPortalAndFocus(): void {
    if (this.attachedPortal) {
      this.attachedPortal.remove();
      this.attachedPortal = null;
    }
    if (this.isLocked) {
      unlockBodyScroll(this.document);
      this.isLocked = false;
    }
    if (this.previousFocus && this.previousFocus.isConnected) {
      this.previousFocus.focus();
    }
    this.previousFocus = null;
  }
}
