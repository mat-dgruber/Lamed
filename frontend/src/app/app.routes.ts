import { Routes } from '@angular/router';
import { ARTICLES_ROUTES } from './features/articles/articles.routes';
import { BUNDLES_ROUTES } from './features/bundles/bundles.routes';
import { HOME_ROUTES } from './features/home/home.routes';
import { VIDEOS_ROUTES } from './features/videos/videos.routes';

export const routes: Routes = [
  ...HOME_ROUTES,
  ...ARTICLES_ROUTES,
  ...BUNDLES_ROUTES,
  ...VIDEOS_ROUTES,
];
