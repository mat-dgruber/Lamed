import { Routes } from '@angular/router';
import { ABRACOS_ROUTES } from './features/abracos/abracos.routes';
import { ARTICLES_ROUTES } from './features/articles/articles.routes';
import { BUNDLES_ROUTES } from './features/bundles/bundles.routes';
import { GUIA_ROUTES } from './features/guia-de-estudos/guia-de-estudos.routes';
import { HOME_ROUTES } from './features/home/home.routes';
import { INSTITUCIONAL_ROUTES } from './features/institucional/institucional.routes';
import { VIDEOS_ROUTES } from './features/videos/videos.routes';

export const routes: Routes = [
  ...HOME_ROUTES,
  ...ARTICLES_ROUTES,
  ...BUNDLES_ROUTES,
  ...VIDEOS_ROUTES,
  ...ABRACOS_ROUTES,
  ...GUIA_ROUTES,
  ...INSTITUCIONAL_ROUTES,
  {
    path: 'admin',
    loadChildren: () => import('./admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
];
