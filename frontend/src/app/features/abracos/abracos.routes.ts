import { Routes } from '@angular/router';

export const ABRACOS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./abracos-page.component').then((m) => m.AbracosPageComponent),
    title: 'Abraços & Ranking Teen — Lamed Estudos Bíblicos',
  },
];
