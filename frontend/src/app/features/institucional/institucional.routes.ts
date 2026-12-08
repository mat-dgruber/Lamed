import { Routes } from '@angular/router';
import { ApoieComponent } from './apoie.component';
import { ContatoComponent } from './contato.component';
import { PrivacidadeComponent } from './privacidade.component';
import { SigaNosComponent } from './siga-nos.component';
import { SobreComponent } from './sobre.component';
import { TermosUsoComponent } from './termos-uso.component';

export const INSTITUCIONAL_ROUTES: Routes = [
  {
    path: 'sobre',
    component: SobreComponent,
    title: 'Sobre o Lamed — História, Letra Lamed e Equipe (@Lamed148)',
  },
  {
    path: 'apoie',
    component: ApoieComponent,
    title: 'Apoie o Lamed — Transparência 55%/45% e Clube de Membros',
  },
  {
    path: 'contato',
    component: ContatoComponent,
    title: 'Contato & Pedidos de Oração — Lamed (@Lamed148)',
  },
  {
    path: 'siga-nos',
    component: SigaNosComponent,
    title: 'Siga-nos — Links Oficiais do Lamed (@Lamed148)',
  },
  {
    path: 'termos-de-uso',
    component: TermosUsoComponent,
    title: 'Termos de Uso — Lamed (@Lamed148)',
  },
  {
    path: 'politica-de-privacidade',
    component: PrivacidadeComponent,
    title: 'Política de Privacidade & LGPD — Lamed (@Lamed148)',
  },
];
