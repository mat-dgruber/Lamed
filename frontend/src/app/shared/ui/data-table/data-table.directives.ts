import { Directive, inject, input, TemplateRef } from '@angular/core';

/** Célula customizada de uma coluna. Contexto: `{ $implicit: row }`. */
@Directive({ selector: 'ng-template[lmdCell]', standalone: true })
export class LmdCellDirective {
  readonly columnId = input.required<string>({ alias: 'lmdCell' });
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/** Ações da linha (ícones/botões). Contexto: `{ $implicit: row }`. */
@Directive({ selector: 'ng-template[lmdRowActions]', standalone: true })
export class LmdRowActionsDirective {
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/**
 * Barra de ações em lote, mostrada com seleção > 0.
 * Contexto: `{ $implicit: selectedIds, rows: selectedRowObjects }`.
 * Ids vêm de `selectedIds`; objetos completos (para publicar/arquivar) vêm de `rows`.
 */
@Directive({ selector: 'ng-template[lmdBulk]', standalone: true })
export class LmdBulkDirective {
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/** Título da linha no modo cards (mobile). Contexto: `{ $implicit: row }`. */
@Directive({ selector: 'ng-template[lmdCardTitle]', standalone: true })
export class LmdCardTitleDirective {
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/** Cabeçalho de grupo (ex.: "Semana 3"). Contexto: `{ $implicit: label }`. */
@Directive({ selector: 'ng-template[lmdGroupHeader]', standalone: true })
export class LmdGroupHeaderDirective {
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}
