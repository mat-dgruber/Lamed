import { Routes } from '@angular/router';

export const HOME_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./home.component').then((m) => m.HomeComponent),
    title: 'Lamed — Estudos Bíblicos para Adolescentes, Jovens e Professores',
  },
];
