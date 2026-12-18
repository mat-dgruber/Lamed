import { describe, expect, it } from 'vitest';
import { ApoieComponent } from './apoie.component';
import { ContatoComponent } from './contato.component';
import { INSTITUCIONAL_ROUTES } from './institucional.routes';
import { PrivacidadeComponent } from './privacidade.component';
import { SigaNosComponent } from './siga-nos.component';
import { SobreComponent } from './sobre.component';
import { TermosUsoComponent } from './termos-uso.component';

describe('INSTITUCIONAL_ROUTES', () => {
  it('exports all 6 institutional routes mapped to their standalone components', async () => {
    const byPath = new Map(INSTITUCIONAL_ROUTES.map((route) => [route.path, route]));

    expect(await byPath.get('sobre')?.loadComponent?.()).toBe(SobreComponent);
    expect(await byPath.get('apoie')?.loadComponent?.()).toBe(ApoieComponent);
    expect(await byPath.get('contato')?.loadComponent?.()).toBe(ContatoComponent);
    expect(await byPath.get('siga-nos')?.loadComponent?.()).toBe(SigaNosComponent);
    expect(await byPath.get('termos-de-uso')?.loadComponent?.()).toBe(TermosUsoComponent);
    expect(await byPath.get('politica-de-privacidade')?.loadComponent?.()).toBe(PrivacidadeComponent);
    expect(INSTITUCIONAL_ROUTES).toHaveLength(6);
  });

  it('defines descriptive page titles for every institutional route', () => {
    for (const route of INSTITUCIONAL_ROUTES) {
      expect(typeof route.title).toBe('string');
      expect((route.title as string).length).toBeGreaterThan(5);
    }
  });
});
