import { Routes } from '@angular/router';

export const VIDEOS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./videos-page.component').then((m) => m.VideosPageComponent),
    title: 'Vídeos & Shorts (@Lamed148) — Lamed Estudos Bíblicos',
  },
];
