import { Routes } from '@angular/router';

export const ARTICLES_ROUTES: Routes = [
  {
    path: 'artigos',
    loadComponent: () =>
      import('./article-list.component').then((m) => m.ArticleListComponent),
    title: 'Artigos Teológicos — Lamed',
  },
  {
    path: 'article/:id',
    loadComponent: () =>
      import('./article-detail.component').then((m) => m.ArticleDetailComponent),
    title: 'Artigo — Lamed',
  },
];
