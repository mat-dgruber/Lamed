import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Routes } from '@angular/router';

@Component({
  selector: 'lmd-foundation-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="foundation-heading" class="reading-measure space-y-4">
      <h1 id="foundation-heading">Lamed — Estudos Bíblicos</h1>
      <p>
        Fundação Angular SSR Híbrido inicializada com Tokens 3-Tier, acessibilidade WCAG 2.2 AAA e
        suporte multi-tema.
      </p>
    </section>
  `,
})
export class FoundationHomeComponent {}

export const routes: Routes = [
  {
    path: '',
    component: FoundationHomeComponent,
    title: 'Lamed — Estudos Bíblicos',
  },
];
