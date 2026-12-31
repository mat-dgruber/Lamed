import { Routes } from '@angular/router';
import { ExploradoresShellComponent } from './exploradores-shell.component';

export const EXPLORADORES_ROUTES: Routes = [
  {
    path: '',
    component: ExploradoresShellComponent,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./exploradores-home.component').then((m) => m.ExploradoresHomeComponent),
        title: 'Lamed Exploradores (10–12 anos) — Expedição Bíblica Semanal',
      },
      {
        path: 'videos',
        loadComponent: () =>
          import('../videos/videos-page.component').then((m) => m.VideosPageComponent),
        data: { vertical: 'exploradores' },
        title: 'Vídeos & Shorts — Lamed Exploradores',
      },
      {
        path: 'guia-de-estudos',
        loadComponent: () =>
          import('./exploradores-guia.component').then((m) => m.ExploradoresGuiaComponent),
        title: 'Guia de Estudos 1º Tri 2027 — Lamed Exploradores',
      },
      {
        path: 'materiais-extras',
        loadComponent: () =>
          import('../bundles/bundle-list.component').then((m) => m.BundleListComponent),
        data: { vertical: 'exploradores' },
        title: 'Materiais Extras & Kits da Aula — Lamed Exploradores',
      },
      {
        path: 'bundle/:id',
        loadComponent: () =>
          import('../bundles/bundle-detail.component').then((m) => m.BundleDetailComponent),
        data: { vertical: 'exploradores' },
        title: 'Kit da Aula — Lamed Exploradores',
      },
      {
        path: 'artigos',
        loadComponent: () =>
          import('../articles/article-list.component').then((m) => m.ArticleListComponent),
        data: { vertical: 'exploradores' },
        title: 'Artigos Teológicos — Lamed Exploradores',
      },
      {
        path: 'article/:id',
        loadComponent: () =>
          import('../articles/article-detail.component').then((m) => m.ArticleDetailComponent),
        data: { vertical: 'exploradores' },
        title: 'Artigo — Lamed Exploradores',
      },
      {
        path: 'apoie',
        loadComponent: () =>
          import('../institucional/apoie.component').then((m) => m.ApoieComponent),
        data: { vertical: 'exploradores' },
        title: 'Apoie o Lamed — Lamed Exploradores',
      },
    ],
  },
];
