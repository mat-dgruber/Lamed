import { Routes } from '@angular/router';

export const INSTITUCIONAL_ROUTES: Routes = [
  {
    path: 'sobre',
    loadComponent: () => import('./sobre.component').then((m) => m.SobreComponent),
    title: 'Sobre o Lamed — História, Letra Lamed e Equipe (@Lamed148)',
  },
  {
    path: 'apoie',
    loadComponent: () => import('./apoie.component').then((m) => m.ApoieComponent),
    title: 'Apoie o Lamed — Transparência 55%/45% e Clube de Membros',
  },
  {
    path: 'contato',
    loadComponent: () => import('./contato.component').then((m) => m.ContatoComponent),
    title: 'Contato & Pedidos de Oração — Lamed (@Lamed148)',
  },
  {
    path: 'siga-nos',
    loadComponent: () => import('./siga-nos.component').then((m) => m.SigaNosComponent),
    title: 'Siga-nos — Links Oficiais do Lamed (@Lamed148)',
  },
  {
    path: 'termos-de-uso',
    loadComponent: () => import('./termos-uso.component').then((m) => m.TermosUsoComponent),
    title: 'Termos de Uso — Lamed (@Lamed148)',
  },
  {
    path: 'politica-de-privacidade',
    loadComponent: () => import('./privacidade.component').then((m) => m.PrivacidadeComponent),
    title: 'Política de Privacidade & LGPD — Lamed (@Lamed148)',
  },
];
