import { describe, expect, it } from 'vitest';
import { BUNDLES_ROUTES } from './bundles.routes';

describe('BUNDLES_ROUTES', () => {
  it('defines /materiais-extras and /bundle/:id lazy routes', async () => {
    expect(BUNDLES_ROUTES).toHaveLength(2);
    expect(BUNDLES_ROUTES[0].path).toBe('materiais-extras');
    expect(BUNDLES_ROUTES[1].path).toBe('bundle/:id');

    const listCmp = await BUNDLES_ROUTES[0].loadComponent?.();
    const detailCmp = await BUNDLES_ROUTES[1].loadComponent?.();

    expect(listCmp).toBeDefined();
    expect(detailCmp).toBeDefined();
  });
});
