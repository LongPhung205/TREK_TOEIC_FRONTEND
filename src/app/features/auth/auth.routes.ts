import { Routes } from '@angular/router';
import { guestGuard } from '../../core/guards/guest.guard';
import { pendingOtpGuard } from './pending-otp.guard';

export const AUTH_ROUTES: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./register/register.component').then(m => m.RegisterComponent)
  },
  {
    path: 'google/link',
    canActivate: [guestGuard],
    loadComponent: () => import('./google-link/google-link.component').then(m => m.GoogleLinkComponent)
  },
  {
    path: 'verify-otp',
    canActivate: [pendingOtpGuard],
    loadComponent: () => import('./verify-otp/verify-otp.component').then(m => m.VerifyOtpComponent)
  },
  {
    path: 'forgot-password',
    loadComponent: () => import('./forgot-password/forgot-password.component').then(m => m.ForgotPasswordComponent)
  },
  {
    path: 'reset-password',
    loadComponent: () => import('./reset-password/reset-password.component').then(m => m.ResetPasswordComponent)
  }
];
