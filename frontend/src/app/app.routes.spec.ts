import { describe, expect, it } from 'vitest';
import { routes } from './app.routes';

describe('App Routes (Lazy Loading & /videos)', () => {
  it('defines lazy-loaded public routes including /videos and /admin', () => {
    const paths = routes.map((r) => r.path);
    expect(paths).toContain('');
    expect(paths).toContain('videos');
    expect(paths).toContain('admin');

    const videosRoute = routes.find((r) => r.path === 'videos');
    expect(videosRoute?.loadChildren).toBeDefined();
    expect(videosRoute?.component).toBeUndefined();

    const homeRoute = routes.find((r) => r.path === '');
    expect(homeRoute?.loadChildren).toBeDefined();
    expect(homeRoute?.component).toBeUndefined();
  });
});
