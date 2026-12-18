import { ViewTransitionInfo } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onViewTransitionCreated } from './view-transitions';

function info(fromUrl: string, toUrl: string) {
  const skipTransition = vi.fn();
  let resolve!: () => void;
  const finished = new Promise<void>((r) => (resolve = r));
  const snap = (url: string) => ({
    url: url
      .split('?')[0]
      .split('/')
      .filter(Boolean)
      .map((path) => ({ path })),
  });
  const value = {
    transition: { skipTransition, finished },
    from: snap(fromUrl),
    to: snap(toUrl),
  } as unknown as ViewTransitionInfo;
  return { value, skipTransition, resolve };
}

describe('onViewTransitionCreated', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset['vt'];
  });

  it('skips when only the query changes', () => {
    // Arrange
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { value, skipTransition } = info('/artigos?page=1', '/artigos?page=2');

    // Act
    onViewTransitionCreated(value);

    // Assert
    expect(skipTransition).toHaveBeenCalled();
  });

  it('marks leave-home when navigating away from home and clears it when finished', async () => {
    // Arrange
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { value, skipTransition, resolve } = info('/', '/artigos');

    // Act
    onViewTransitionCreated(value);

    // Assert
    expect(skipTransition).not.toHaveBeenCalled();
    expect(document.documentElement.dataset['vt']).toBe('leave-home');
    resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.dataset['vt']).toBeUndefined();
  });

  it('skips under reduced motion', () => {
    // Arrange
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { value, skipTransition } = info('/', '/artigos');

    // Act
    onViewTransitionCreated(value);

    // Assert
    expect(skipTransition).toHaveBeenCalled();
  });

  it('silences AbortError rejections when skipTransition rejects finished', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const rejected = Promise.reject(new DOMException('Transition was skipped', 'AbortError'));
    const value = {
      transition: { skipTransition: vi.fn(), finished: rejected },
      from: { url: [{ path: 'artigos' }] },
      to: { url: [{ path: 'artigos' }] },
    } as unknown as ViewTransitionInfo;

    onViewTransitionCreated(value);
    await Promise.resolve();
    expect(document.documentElement.dataset['vt']).toBeUndefined();
  });
});
