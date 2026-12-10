import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from '../toast-region/toast.service';
import { ShareBarComponent } from './share-bar.component';

describe('ShareBarComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders WhatsApp/Telegram/Facebook links, copies URL with toast and supports Web Share API', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    Object.defineProperty(navigator, 'share', {
      value: share,
      configurable: true,
    });

    await TestBed.configureTestingModule({
      imports: [ShareBarComponent],
    }).compileComponents();

    const toastService = TestBed.inject(ToastService);
    const fixture = TestBed.createComponent(ShareBarComponent);
    const sharedSpy = vi.fn();
    fixture.componentInstance.shared.subscribe(sharedSpy);
    fixture.componentRef.setInput('title', 'Estudo Daniel 6');
    fixture.componentRef.setInput('url', 'https://lamed148.com.br/article/daniel-6');
    fixture.detectChanges();

    const wa = fixture.nativeElement.querySelector('a[data-share="whatsapp"]') as HTMLAnchorElement;
    const tg = fixture.nativeElement.querySelector('a[data-share="telegram"]') as HTMLAnchorElement;
    const fb = fixture.nativeElement.querySelector('a[data-share="facebook"]') as HTMLAnchorElement;
    expect(wa.href).toContain('https://api.whatsapp.com/send');
    expect(tg.href).toContain('https://t.me/share/url');
    expect(fb.href).toContain('https://www.facebook.com/sharer/sharer.php');

    const nativeBtn = fixture.nativeElement.querySelector(
      'button[data-share="native"]',
    ) as HTMLButtonElement;
    nativeBtn.click();
    await Promise.resolve();
    expect(share).toHaveBeenCalled();
    expect(sharedSpy).toHaveBeenCalledWith('native');

    const copyBtn = fixture.nativeElement.querySelector(
      'button[data-share="copy"]',
    ) as HTMLButtonElement;
    copyBtn.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledWith('https://lamed148.com.br/article/daniel-6');
    expect(toastService.toasts().length).toBe(1);
    expect(toastService.toasts()[0].tone).toBe('success');
  });

  it('handles clipboard failure gracefully with danger toast', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });

    await TestBed.configureTestingModule({
      imports: [ShareBarComponent],
    }).compileComponents();

    const toastService = TestBed.inject(ToastService);
    const fixture = TestBed.createComponent(ShareBarComponent);
    fixture.componentRef.setInput('title', 'Estudo');
    fixture.detectChanges();

    const copyBtn = fixture.nativeElement.querySelector(
      'button[data-share="copy"]',
    ) as HTMLButtonElement;
    copyBtn.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(toastService.toasts().some((t) => t.tone === 'danger')).toBe(true);
  });

  it('keeps visible labels by default and switches to icon-only channels with accessible names when compact', async () => {
    await TestBed.configureTestingModule({
      imports: [ShareBarComponent],
    }).compileComponents();

    const defaultFixture = TestBed.createComponent(ShareBarComponent);
    defaultFixture.componentRef.setInput('title', 'Estudo');
    defaultFixture.detectChanges();
    const defaultWa = defaultFixture.nativeElement.querySelector(
      'a[data-share="whatsapp"]',
    ) as HTMLAnchorElement;
    expect(defaultWa.textContent).toContain('WhatsApp');
    expect(defaultWa.getAttribute('aria-label')).toBeNull();

    const compactFixture = TestBed.createComponent(ShareBarComponent);
    compactFixture.componentRef.setInput('title', 'Estudo');
    compactFixture.componentRef.setInput('compact', true);
    compactFixture.detectChanges();

    const compactWa = compactFixture.nativeElement.querySelector(
      'a[data-share="whatsapp"]',
    ) as HTMLAnchorElement;
    const compactCopy = compactFixture.nativeElement.querySelector(
      'button[data-share="copy"]',
    ) as HTMLButtonElement;
    expect(compactWa.getAttribute('aria-label')).toBe('Compartilhar no WhatsApp');
    expect(compactWa.querySelector('span')).toBeNull();
    expect(compactCopy.getAttribute('aria-label')).toBe('Copiar link');
    expect(compactCopy.querySelector('span')).toBeNull();
  });

  it('uses execCommand fallback when navigator.clipboard is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    document.execCommand = vi.fn().mockReturnValue(true);

    await TestBed.configureTestingModule({
      imports: [ShareBarComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShareBarComponent);
    fixture.componentRef.setInput('title', 'Estudo');
    fixture.detectChanges();

    const copyBtn = fixture.nativeElement.querySelector(
      'button[data-share="copy"]',
    ) as HTMLButtonElement;
    copyBtn.click();
    await Promise.resolve();

    expect(document.execCommand).toHaveBeenCalledWith('copy');
  });
});
