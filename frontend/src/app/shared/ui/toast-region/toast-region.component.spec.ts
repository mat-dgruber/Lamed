import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastRegionComponent } from './toast-region.component';
import { ToastService } from './toast.service';

describe('ToastRegionComponent & ToastService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('adds, renders all tones and dismisses toasts via button, Escape, clear and timeout', async () => {
    await TestBed.configureTestingModule({
      imports: [ToastRegionComponent],
    }).compileComponents();

    const service = TestBed.inject(ToastService);
    const fixture = TestBed.createComponent(ToastRegionComponent);
    fixture.detectChanges();

    service.success('Link copiado!', { title: 'Sucesso', durationMs: 3000 });
    service.warning('Atenção ao campo', { durationMs: 0 });
    service.danger('Erro no campo E-mail', { durationMs: 0 });
    fixture.detectChanges();

    const items = fixture.nativeElement.querySelectorAll('[data-toast-item]');
    expect(items.length).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('Sucesso');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.advanceTimersByTime(150);
    fixture.detectChanges();
    expect(service.toasts().length).toBe(2);

    const closeBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Fechar notificação"]',
    ) as HTMLButtonElement;
    closeBtn.click();
    vi.advanceTimersByTime(150);
    fixture.detectChanges();
    expect(service.toasts().length).toBe(1);

    service.clear();
    fixture.detectChanges();
    expect(service.toasts().length).toBe(0);

    service.info('Temporário', { durationMs: 2000 });
    expect(service.toasts().length).toBe(1);
    vi.advanceTimersByTime(2200);
    expect(service.toasts().length).toBe(0);
  });
});
