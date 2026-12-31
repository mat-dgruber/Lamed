import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadChildren: () => import('./features/home/home.routes').then((m) => m.HOME_ROUTES),
  },
  {
    path: '',
    loadChildren: () => import('./features/articles/articles.routes').then((m) => m.ARTICLES_ROUTES),
  },
  {
    path: '',
    loadChildren: () => import('./features/bundles/bundles.routes').then((m) => m.BUNDLES_ROUTES),
  },
  {
    path: 'videos',
    loadChildren: () => import('./features/videos/videos.routes').then((m) => m.VIDEOS_ROUTES),
  },
  {
    path: 'exploradores',
    loadChildren: () =>
      import('./features/exploradores/exploradores.routes').then((m) => m.EXPLORADORES_ROUTES),
  },
  {
    path: 'abracos',
    loadChildren: () => import('./features/abracos/abracos.routes').then((m) => m.ABRACOS_ROUTES),
  },
  {
    path: 'bases-adolescentes',
    redirectTo: 'abracos',
    pathMatch: 'full',
  },
  {
    path: '',
    loadChildren: () =>
      import('./features/guia-de-estudos/guia-de-estudos.routes').then((m) => m.GUIA_ROUTES),
  },
  {
    path: '',
    loadChildren: () =>
      import('./features/institucional/institucional.routes').then((m) => m.INSTITUCIONAL_ROUTES),
  },
  {
    path: 'admin',
    loadChildren: () => import('./admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
];
