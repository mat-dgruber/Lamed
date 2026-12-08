import { Routes } from '@angular/router';

export const BUNDLES_ROUTES: Routes = [
  {
    path: 'materiais-extras',
    loadComponent: () =>
      import('./bundle-list.component').then((m) => m.BundleListComponent),
    title: 'Materiais Extras & Kits da Aula — Lamed',
  },
  {
    path: 'bundle/:id',
    loadComponent: () =>
      import('./bundle-detail.component').then((m) => m.BundleDetailComponent),
    title: 'Kit da Aula — Lamed',
  },
];
