import { DEFAULT_VERTICAL, type Vertical } from '../core/models/vertical.model';
import type { LmdSelectOption } from '../shared/ui';

export type AdminVerticalFilter = 'all' | Vertical;

export const VERTICAL_FILTER_OPTIONS: readonly {
  readonly id: AdminVerticalFilter;
  readonly label: string;
}[] = [
  { id: 'all', label: 'Todas' },
  { id: 'adolescentes', label: 'Adolescentes' },
  { id: 'exploradores', label: 'Exploradores' },
];

export const VERTICAL_SELECT_OPTIONS: readonly LmdSelectOption[] = [
  { value: 'adolescentes', label: 'Adolescentes' },
  { value: 'exploradores', label: 'Exploradores' },
];

/** Normaliza valores ausentes ou desconhecidos para a vertical padrão. */
export function resolveVertical(vertical?: Vertical | null): Vertical {
  return vertical === 'exploradores' ? 'exploradores' : DEFAULT_VERTICAL;
}

/** Retorna o rótulo legível da vertical para badges e colunas de listagem. */
export function getVerticalLabel(vertical?: Vertical | null): string {
  return resolveVertical(vertical) === 'exploradores' ? 'Exploradores' : 'Adolescentes';
}
