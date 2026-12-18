import { Routes } from '@angular/router';

export const GUIA_ROUTES: Routes = [
  {
    path: 'guia-de-estudos',
    loadComponent: () =>
      import('./guia-de-estudos.component').then((m) => m.GuiaDeEstudosComponent),
    title: 'Guia de Estudos & Leitor Bíblico — Lamed',
  },
];
