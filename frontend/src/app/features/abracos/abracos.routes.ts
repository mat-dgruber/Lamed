import { Routes } from '@angular/router';
import { AbracosPageComponent } from './abracos-page.component';

export const ABRACOS_ROUTES: Routes = [
  {
    path: 'abracos',
    component: AbracosPageComponent,
    title: 'Abraços & Ranking Teen — Lamed Estudos Bíblicos',
  },
  {
    path: 'bases-adolescentes',
    redirectTo: 'abracos',
    pathMatch: 'full',
  },
];
