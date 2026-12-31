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

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

let modalIdSeq = 0;

@Component({
  selector: 'lmd-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-modal-portal {
      position: fixed;
      inset: 0;
      z-index: var(--z-modal, 400);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
      min-height: 100dvh;
    }

    .lmd-modal-backdrop {
      position: fixed;
      inset: 0;
      background-color: var(--surface-overlay);
    }

    .lmd-modal-panel {
      position: relative;
      z-index: 1;
      width: 100%;
      max-height: calc(100dvh - 2rem);
      overflow-y: auto;
      border-radius: var(--card-radius, 1.5rem);
      background-color: var(--bg-surface);
      color: var(--text-body);
      border: 1px solid var(--border-strong);
      box-shadow: var(--shadow-elevated);
      padding: 1.5rem;
      animation: lmd-modal-in var(--dur-base) var(--ease-out);
    }

    .lmd-modal-panel[data-size='sm'] {
      max-width: 24rem;
    }

    .lmd-modal-panel[data-size='md'] {
      max-width: 34rem;
    }

    .lmd-modal-panel[data-size='lg'] {
      max-width: 48rem;
    }

    .lmd-modal-panel[data-size='xl'] {
      max-width: 64rem;
    }

    @keyframes lmd-modal-in {
      from {
        opacity: 0;
        transform: translateY(8px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-modal-panel {
        animation-duration: 0.01ms;
      }
    }
  `,
  template: `
    @if (open()) {
      <div #portalRoot class="lmd-modal-portal">
        <div
          aria-hidden="true"
          class="lmd-modal-backdrop"
          (click)="onBackdropClick()"
        ></div>

        <div
          #dialogPanel
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          class="lmd-modal-panel"
          [attr.data-size]="size()"
          [attr.aria-labelledby]="title() ? titleId : null"
          [attr.aria-describedby]="description() ? descId : null"
          (keydown)="onKeydown($event)"
        >
          <div class="mb-4 flex items-start justify-between gap-4">
            <div class="min-w-0 space-y-1">
              @if (title()) {
                <h2 [id]="titleId" class="text-xl font-extrabold text-[var(--text-primary)]">
                  {{ title() }}
                </h2>
              }
              @if (description()) {
                <p [id]="descId" class="text-sm text-[var(--text-muted)]">
                  {{ description() }}
                </p>
              }
            </div>

            <button
              type="button"
              aria-label="Fechar janela"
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
        </div>
      </div>
    }
  `,
})
export class ModalComponent {
  readonly open = model<boolean>(false);
  readonly title = input<string>('');
  readonly description = input<string>('');
  readonly closeOnBackdrop = input<boolean>(true);
  readonly size = input<ModalSize>('md');

  readonly closed = output<void>();

  readonly titleId = `lmd-modal-title-${++modalIdSeq}`;
  readonly descId = `lmd-modal-desc-${modalIdSeq}`;

  private readonly portalRoot = viewChild<ElementRef<HTMLElement>>('portalRoot');
  private readonly dialogPanel = viewChild<ElementRef<HTMLElement>>('dialogPanel');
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
      const panelEl = this.dialogPanel()?.nativeElement ?? null;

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
    const panelEl = this.dialogPanel()?.nativeElement;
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
