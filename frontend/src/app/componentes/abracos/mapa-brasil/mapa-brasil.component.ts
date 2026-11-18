import { Component, EventEmitter, Input, Output } from '@angular/core';

// ponytail: tile-grid cartogram (grid grosseiro) — sem asset SVG no repo;
// geometria precisa não é requisito, choropleth + acessibilidade são.
// grade col0-5 (x=10+97c, w=90) x row0-7 (y=8+73r, h=66) em viewBox 600x600.
const UFS: ReadonlyArray<{ uf: string; d: string }> = [
  { uf: 'RR', d: 'M204 8 H294 V74 H204 Z' },
  { uf: 'AP', d: 'M398 8 H488 V74 H398 Z' },
  { uf: 'AC', d: 'M10 81 H100 V147 H10 Z' },
  { uf: 'AM', d: 'M107 81 H197 V147 H107 Z' },
  { uf: 'PA', d: 'M204 81 H294 V147 H204 Z' },
  { uf: 'MA', d: 'M301 81 H391 V147 H301 Z' },
  { uf: 'CE', d: 'M398 81 H488 V147 H398 Z' },
  { uf: 'RN', d: 'M495 81 H585 V147 H495 Z' },
  { uf: 'RO', d: 'M10 154 H100 V220 H10 Z' },
  { uf: 'MT', d: 'M107 154 H197 V220 H107 Z' },
  { uf: 'TO', d: 'M204 154 H294 V220 H204 Z' },
  { uf: 'PI', d: 'M301 154 H391 V220 H301 Z' },
  { uf: 'PB', d: 'M398 154 H488 V220 H398 Z' },
  { uf: 'PE', d: 'M495 154 H585 V220 H495 Z' },
  { uf: 'MS', d: 'M10 227 H100 V293 H10 Z' },
  { uf: 'DF', d: 'M107 227 H197 V293 H107 Z' },
  { uf: 'GO', d: 'M204 227 H294 V293 H204 Z' },
  { uf: 'BA', d: 'M301 227 H391 V293 H301 Z' },
  { uf: 'AL', d: 'M398 227 H488 V293 H398 Z' },
  { uf: 'SP', d: 'M107 300 H197 V366 H107 Z' },
  { uf: 'MG', d: 'M204 300 H294 V366 H204 Z' },
  { uf: 'ES', d: 'M301 300 H391 V366 H301 Z' },
  { uf: 'SE', d: 'M398 300 H488 V366 H398 Z' },
  { uf: 'PR', d: 'M107 373 H197 V439 H107 Z' },
  { uf: 'RJ', d: 'M204 373 H294 V439 H204 Z' },
  { uf: 'SC', d: 'M107 446 H197 V512 H107 Z' },
  { uf: 'RS', d: 'M107 519 H197 V585 H107 Z' },
];

@Component({
  selector: 'app-mapa-brasil',
  standalone: true,
  templateUrl: './mapa-brasil.component.html',
  styleUrl: './mapa-brasil.component.scss',
})
export class MapaBrasilComponent {
  @Input() ufCounts: Record<string, number> = {};
  @Output() ufSelected = new EventEmitter<string>();

  readonly ufs = UFS;

  selectUf(uf: string): void {
    this.ufSelected.emit(uf);
  }

  /** Faixas choropleth: 0 | 1-2 | 3-5 | 6-10 | >10 (documentado no scss). */
  level(uf: string): string {
    const n = this.ufCounts[uf] ?? 0;
    if (n <= 0) return 'level-0'; // <=0 cobre contagem negativa vinda da API
    if (n <= 2) return 'level-1';
    if (n <= 5) return 'level-2';
    if (n <= 10) return 'level-3';
    return 'level-4';
  }
}
