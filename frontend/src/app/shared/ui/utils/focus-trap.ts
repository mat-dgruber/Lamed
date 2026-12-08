const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
  );
}

export function trapFocusInContainer(event: KeyboardEvent, container: HTMLElement): void {
  if (event.key !== 'Tab') {
    return;
  }

  const focusable = getFocusableElements(container);
  if (focusable.length === 0) {
    event.preventDefault();
    container.focus();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = container.ownerDocument.activeElement;

  if (event.shiftKey) {
    if (active === first || !container.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (active === last || !container.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

const scrollLockCounts = new WeakMap<Document, number>();
const previousOverflows = new WeakMap<Document, string>();

export function lockBodyScroll(doc: Document): void {
  const count = scrollLockCounts.get(doc) ?? 0;
  if (count === 0) {
    previousOverflows.set(doc, doc.body.style.overflow);
    doc.body.style.overflow = 'hidden';
  }
  scrollLockCounts.set(doc, count + 1);
}

export function unlockBodyScroll(doc: Document): void {
  const count = scrollLockCounts.get(doc) ?? 0;
  if (count <= 1) {
    scrollLockCounts.delete(doc);
    doc.body.style.overflow = previousOverflows.get(doc) ?? '';
    previousOverflows.delete(doc);
    return;
  }
  scrollLockCounts.set(doc, count - 1);
}
