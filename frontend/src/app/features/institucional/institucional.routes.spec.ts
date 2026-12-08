import { describe, expect, it } from 'vitest';
import { ApoieComponent } from './apoie.component';
import { ContatoComponent } from './contato.component';
import { INSTITUCIONAL_ROUTES } from './institucional.routes';
import { PrivacidadeComponent } from './privacidade.component';
import { SigaNosComponent } from './siga-nos.component';
import { SobreComponent } from './sobre.component';
import { TermosUsoComponent } from './termos-uso.component';

describe('INSTITUCIONAL_ROUTES', () => {
  it('exports all 6 institutional routes mapped to their standalone components', () => {
    const byPath = new Map(INSTITUCIONAL_ROUTES.map((route) => [route.path, route]));

    expect(byPath.get('sobre')?.component).toBe(SobreComponent);
    expect(byPath.get('apoie')?.component).toBe(ApoieComponent);
    expect(byPath.get('contato')?.component).toBe(ContatoComponent);
    expect(byPath.get('siga-nos')?.component).toBe(SigaNosComponent);
    expect(byPath.get('termos-de-uso')?.component).toBe(TermosUsoComponent);
    expect(byPath.get('politica-de-privacidade')?.component).toBe(PrivacidadeComponent);
    expect(INSTITUCIONAL_ROUTES).toHaveLength(6);
  });

  it('defines descriptive page titles for every institutional route', () => {
    for (const route of INSTITUCIONAL_ROUTES) {
      expect(typeof route.title).toBe('string');
      expect((route.title as string).length).toBeGreaterThan(5);
    }
  });
});
