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
    path: 'courses',
    loadChildren: () => import('./features/course/course.routes').then(m => m.COURSE_ROUTES)
  },
  {
    path: 'enrollments/success/:enrollmentCode',
    loadComponent: () =>
      import('./features/enrollment/enrollment-success/enrollment-success.component').then(
        m => m.EnrollmentSuccessComponent
      )
  },
  {
    path: 'my-courses',
    loadComponent: () =>
      import('./features/enrollment/my-enrollments/my-enrollments.component').then(
        m => m.MyEnrollmentsComponent
      ),
    canActivate: [authGuard]
  },
  {
    path: 'enrollments/my',
    redirectTo: 'my-courses',
    pathMatch: 'full'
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
    path: 'admin',
    loadComponent: () =>
      import('./features/admin/dashboard/admin-dashboard.component').then(
        m => m.AdminDashboardComponent
      ),
    canActivate: [authGuard],
    data: { roles: ['ADMIN'] }
  },
  {
    path: 'admin/dashboard',
    redirectTo: 'admin',
    pathMatch: 'full'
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
    path: 'admin/courses',
    loadComponent: () =>
      import('./features/admin/courses/admin-courses.component').then(
        m => m.AdminCoursesComponent
      ),
    canActivate: [authGuard],
    data: { roles: ['ADMIN'] }
  },
  {
    path: '**',
    redirectTo: ''
  }
];
