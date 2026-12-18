import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from './toast.service';

describe('ToastService.dismiss', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'browser' }] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('marks the toast as leaving before removing it', () => {
    // Arrange
    const service = TestBed.inject(ToastService);
    const id = service.show('Oi', { durationMs: 0 });

    // Act
    service.dismiss(id);

    // Assert
    expect(service.toasts()[0]?.leaving).toBe(true);
    vi.advanceTimersByTime(150);
    expect(service.toasts()).toHaveLength(0);
  });

  it('removes immediately under reduced motion', () => {
    // Arrange
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const service = TestBed.inject(ToastService);
    const id = service.show('Oi', { durationMs: 0 });

    // Act
    service.dismiss(id);

    // Assert
    expect(service.toasts()).toHaveLength(0);
  });
});
