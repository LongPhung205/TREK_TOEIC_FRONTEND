import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/home.component').then(m => m.HomeComponent),
    pathMatch: 'full'
  },
  {
    path: 'home',
    redirectTo: '',
    pathMatch: 'full'
  },
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then(m => m.AUTH_ROUTES)
  },
  {
    path: 'account/settings',
    loadComponent: () =>
      import('./features/account/account-settings/account-settings.component').then(
        m => m.AccountSettingsComponent
      ),
    canActivate: [authGuard]
  },
  {
    path: 'admin/accounts',
    loadComponent: () =>
      import('./features/admin/accounts/admin-accounts.component').then(
        m => m.AdminAccountsComponent
      ),
    canActivate: [authGuard],
    data: { roles: ['ADMIN'] }
  },
  {
    path: '**',
    redirectTo: ''
  }
];
