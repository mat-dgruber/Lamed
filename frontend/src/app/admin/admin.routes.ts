import { Routes } from '@angular/router';
import { AdminAbracosComponent } from './abracos/admin-abracos.component';
import { adminGuard, adminRoleGuard, unsavedChangesGuard } from './admin.guard';
import { AdminArticlesComponent } from './articles/admin-articles.component';
import { AdminBundlesComponent } from './bundles/admin-bundles.component';
import { AdminDashboardComponent } from './dashboard/admin-dashboard.component';
import { AdminLoginComponent } from './login/admin-login.component';
import { AdminSettingsComponent } from './settings/admin-settings.component';
import { AdminShellComponent } from './shell/admin-shell.component';
import { AdminStorageComponent } from './storage/admin-storage.component';
import { AdminVideosComponent } from './videos/admin-videos.component';

export const ADMIN_ROUTES: Routes = [
  {
    path: 'login',
    component: AdminLoginComponent,
    title: 'Login Admin — Lamed',
  },
  {
    path: '',
    component: AdminShellComponent,
    canActivate: [adminGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        component: AdminDashboardComponent,
        title: 'Visão Geral — Admin Lamed',
      },
      {
        path: 'bundles',
        component: AdminBundlesComponent,
        canDeactivate: [unsavedChangesGuard],
        title: 'Materiais da Semana — Admin Lamed',
      },
      {
        path: 'bundles/new',
        component: AdminBundlesComponent,
        canDeactivate: [unsavedChangesGuard],
        title: 'Novo Material da Semana — Admin Lamed',
      },
      {
        path: 'bundles/:id',
        component: AdminBundlesComponent,
        canDeactivate: [unsavedChangesGuard],
        title: 'Editar Material da Semana — Admin Lamed',
      },
      {
        path: 'articles',
        component: AdminArticlesComponent,
        canDeactivate: [unsavedChangesGuard],
        title: 'Artigos — Admin Lamed',
      },
      {
        path: 'articles/new',
        component: AdminArticlesComponent,
        canDeactivate: [unsavedChangesGuard],
        title: 'Novo Artigo — Admin Lamed',
      },
      {
        path: 'articles/:id',
        component: AdminArticlesComponent,
        canDeactivate: [unsavedChangesGuard],
        title: 'Editar Artigo — Admin Lamed',
      },
      {
        path: 'videos',
        component: AdminVideosComponent,
        title: 'Vídeos & Shorts — Admin Lamed',
      },
      {
        path: 'abracos',
        component: AdminAbracosComponent,
        title: 'Abraços & Bases Teen — Admin Lamed',
      },
      {
        path: 'storage',
        component: AdminStorageComponent,
        canActivate: [adminRoleGuard],
        data: { requiredRole: 'admin' },
        title: 'Arquivos & Cache — Admin Lamed',
      },
      {
        path: 'settings',
        component: AdminSettingsComponent,
        canActivate: [adminRoleGuard],
        data: { requiredRole: 'admin' },
        title: 'Equipe & Histórico — Admin Lamed',
      },
    ],
  },
];
