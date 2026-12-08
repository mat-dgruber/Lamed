export type BrazilianUfCode =
  | 'AC'
  | 'AL'
  | 'AM'
  | 'AP'
  | 'BA'
  | 'CE'
  | 'DF'
  | 'ES'
  | 'GO'
  | 'MA'
  | 'MG'
  | 'MS'
  | 'MT'
  | 'PA'
  | 'PB'
  | 'PE'
  | 'PI'
  | 'PR'
  | 'RJ'
  | 'RN'
  | 'RO'
  | 'RR'
  | 'RS'
  | 'SC'
  | 'SE'
  | 'SP'
  | 'TO';

export interface BrazilianStateMeta {
  readonly code: BrazilianUfCode;
  readonly name: string;
  readonly region: 'Norte' | 'Nordeste' | 'Centro-Oeste' | 'Sudeste' | 'Sul';
  readonly path: string;
  readonly labelX: number;
  readonly labelY: number;
}

export type HeatTier = 0 | 1 | 2 | 3 | 4;

/**
 * 27 Unidades Federativas do Brasil em coordenadas simplificadas (viewBox 0 0 600 600).
 * Geometrias contínuas, acessíveis por teclado e com alvos legíveis inclusive para DF/SE/AL/RJ.
 */
export const BRAZIL_STATES: readonly BrazilianStateMeta[] = [
  {
    code: 'RR',
    name: 'Roraima',
    region: 'Norte',
    path: 'M 185 32 L 228 24 L 245 58 L 236 96 L 195 100 L 175 68 Z',
    labelX: 210,
    labelY: 66,
  },
  {
    code: 'AP',
    name: 'Amapá',
    region: 'Norte',
    path: 'M 294 34 L 336 42 L 348 84 L 314 106 L 288 82 Z',
    labelX: 318,
    labelY: 72,
  },
  {
    code: 'AM',
    name: 'Amazonas',
    region: 'Norte',
    path: 'M 44 108 L 122 86 L 175 68 L 195 100 L 236 96 L 244 176 L 192 214 L 120 214 L 62 198 L 36 154 Z',
    labelX: 142,
    labelY: 156,
  },
  {
    code: 'PA',
    name: 'Pará',
    region: 'Norte',
    path: 'M 236 96 L 288 82 L 314 106 L 348 84 L 378 124 L 364 198 L 336 226 L 244 218 L 244 176 Z',
    labelX: 306,
    labelY: 162,
  },
  {
    code: 'AC',
    name: 'Acre',
    region: 'Norte',
    path: 'M 22 196 L 62 198 L 116 214 L 106 244 L 44 238 L 18 218 Z',
    labelX: 66,
    labelY: 222,
  },
  {
    code: 'RO',
    name: 'Rondônia',
    region: 'Norte',
    path: 'M 116 214 L 192 214 L 196 274 L 138 278 L 114 248 Z',
    labelX: 156,
    labelY: 248,
  },
  {
    code: 'TO',
    name: 'Tocantins',
    region: 'Norte',
    path: 'M 336 226 L 364 198 L 386 220 L 386 306 L 340 306 L 332 258 Z',
    labelX: 360,
    labelY: 266,
  },
  {
    code: 'MA',
    name: 'Maranhão',
    region: 'Nordeste',
    path: 'M 378 124 L 434 128 L 442 184 L 404 228 L 386 220 L 364 198 Z',
    labelX: 404,
    labelY: 174,
  },
  {
    code: 'PI',
    name: 'Piauí',
    region: 'Nordeste',
    path: 'M 434 128 L 466 140 L 466 216 L 424 252 L 386 242 L 404 228 L 442 184 Z',
    labelX: 438,
    labelY: 196,
  },
  {
    code: 'CE',
    name: 'Ceará',
    region: 'Nordeste',
    path: 'M 466 140 L 516 146 L 524 194 L 484 212 L 466 192 Z',
    labelX: 494,
    labelY: 176,
  },
  {
    code: 'RN',
    name: 'Rio Grande do Norte',
    region: 'Nordeste',
    path: 'M 518 162 L 564 166 L 566 196 L 524 194 Z',
    labelX: 542,
    labelY: 182,
  },
  {
    code: 'PB',
    name: 'Paraíba',
    region: 'Nordeste',
    path: 'M 516 194 L 566 196 L 566 220 L 512 220 Z',
    labelX: 540,
    labelY: 210,
  },
  {
    code: 'PE',
    name: 'Pernambuco',
    region: 'Nordeste',
    path: 'M 466 216 L 512 220 L 564 220 L 558 246 L 472 246 Z',
    labelX: 514,
    labelY: 236,
  },
  {
    code: 'AL',
    name: 'Alagoas',
    region: 'Nordeste',
    path: 'M 514 246 L 558 246 L 548 268 L 510 264 Z',
    labelX: 534,
    labelY: 259,
  },
  {
    code: 'SE',
    name: 'Sergipe',
    region: 'Nordeste',
    path: 'M 504 264 L 542 268 L 532 292 L 498 286 Z',
    labelX: 520,
    labelY: 280,
  },
  {
    code: 'BA',
    name: 'Bahia',
    region: 'Nordeste',
    path: 'M 386 242 L 424 252 L 472 246 L 504 264 L 498 286 L 502 356 L 456 368 L 398 338 L 386 306 Z',
    labelX: 448,
    labelY: 306,
  },
  {
    code: 'MT',
    name: 'Mato Grosso',
    region: 'Centro-Oeste',
    path: 'M 192 214 L 244 218 L 336 226 L 332 306 L 280 342 L 204 334 L 196 274 Z',
    labelX: 266,
    labelY: 280,
  },
  {
    code: 'GO',
    name: 'Goiás',
    region: 'Centro-Oeste',
    path: 'M 332 306 L 386 306 L 398 338 L 372 396 L 314 392 L 302 344 Z',
    labelX: 344,
    labelY: 356,
  },
  {
    code: 'DF',
    name: 'Distrito Federal',
    region: 'Centro-Oeste',
    path: 'M 358 330 L 382 330 L 382 350 L 358 350 Z',
    labelX: 370,
    labelY: 343,
  },
  {
    code: 'MS',
    name: 'Mato Grosso do Sul',
    region: 'Centro-Oeste',
    path: 'M 204 334 L 280 342 L 302 344 L 314 392 L 288 438 L 222 426 L 198 378 Z',
    labelX: 256,
    labelY: 386,
  },
  {
    code: 'MG',
    name: 'Minas Gerais',
    region: 'Sudeste',
    path: 'M 398 338 L 456 368 L 466 420 L 424 442 L 352 430 L 372 396 Z',
    labelX: 414,
    labelY: 396,
  },
  {
    code: 'ES',
    name: 'Espírito Santo',
    region: 'Sudeste',
    path: 'M 456 368 L 494 374 L 490 422 L 466 420 Z',
    labelX: 476,
    labelY: 398,
  },
  {
    code: 'RJ',
    name: 'Rio de Janeiro',
    region: 'Sudeste',
    path: 'M 424 442 L 466 420 L 484 444 L 444 464 L 418 456 Z',
    labelX: 452,
    labelY: 444,
  },
  {
    code: 'SP',
    name: 'São Paulo',
    region: 'Sudeste',
    path: 'M 314 392 L 372 396 L 424 442 L 418 456 L 372 474 L 304 456 L 288 438 Z',
    labelX: 356,
    labelY: 438,
  },
  {
    code: 'PR',
    name: 'Paraná',
    region: 'Sul',
    path: 'M 268 446 L 304 456 L 364 474 L 356 508 L 266 500 L 254 468 Z',
    labelX: 312,
    labelY: 482,
  },
  {
    code: 'SC',
    name: 'Santa Catarina',
    region: 'Sul',
    path: 'M 278 502 L 356 508 L 350 538 L 288 532 Z',
    labelX: 318,
    labelY: 521,
  },
  {
    code: 'RS',
    name: 'Rio Grande do Sul',
    region: 'Sul',
    path: 'M 248 526 L 288 532 L 350 538 L 326 586 L 254 578 L 222 548 Z',
    labelX: 288,
    labelY: 558,
  },
];

export const BRAZIL_STATE_BY_CODE: Readonly<Record<string, BrazilianStateMeta>> = Object.fromEntries(
  BRAZIL_STATES.map((state) => [state.code, state]),
);

const COUNTRY_NAMES_PT: Readonly<Record<string, string>> = {
  BR: 'Brasil',
  PT: 'Portugal',
  US: 'Estados Unidos',
  AR: 'Argentina',
  PY: 'Paraguai',
  UY: 'Uruguai',
  BO: 'Bolívia',
  CL: 'Chile',
  PE: 'Peru',
  ES: 'Espanha',
  GB: 'Reino Unido',
  FR: 'França',
  DE: 'Alemanha',
  IT: 'Itália',
  AO: 'Angola',
  MZ: 'Moçambique',
  CV: 'Cabo Verde',
  JP: 'Japão',
  CA: 'Canadá',
  AU: 'Austrália',
};

export function formatCountryName(countryCode: string): string {
  const normalized = countryCode.trim().toUpperCase();
  if (!normalized) {
    return 'Internacional';
  }
  const known = COUNTRY_NAMES_PT[normalized];
  if (known) {
    return known;
  }
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      const display = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
      const resolved = display.of(normalized);
      if (resolved) {
        return resolved;
      }
    }
  } catch {
    // Fallback para o código ISO quando Intl.DisplayNames não suportar o código.
  }
  return normalized;
}

export function computeHeatTier(count: number, maxCount: number): HeatTier {
  if (count <= 0 || maxCount <= 0) {
    return 0;
  }
  const ratio = count / maxCount;
  if (ratio <= 0.25) {
    return 1;
  }
  if (ratio <= 0.55) {
    return 2;
  }
  if (ratio <= 0.85) {
    return 3;
  }
  return 4;
}
