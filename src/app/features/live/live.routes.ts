import { Routes } from '@angular/router';
import { attendanceReportRedirectGuard } from './summary/attendance-report-redirect.guard';

export const LIVE_ROUTES: Routes = [
  {
    path: 'sessions/:sessionId/lobby',
    loadComponent: () => import('./lobby/live-lobby.component').then(m => m.LiveLobbyComponent)
  },
  {
    path: 'sessions/:sessionId/classroom',
    loadComponent: () => import('./classroom/live-classroom.component').then(m => m.LiveClassroomComponent)
  },
  {
    path: 'sessions/:sessionId/summary',
    canActivate: [attendanceReportRedirectGuard],
    loadComponent: () => import('./summary/live-summary.component').then(m => m.LiveSummaryComponent)
  },
  {
    path: 'sessions/:sessionId',
    redirectTo: 'sessions/:sessionId/lobby',
    pathMatch: 'full'
  }
];
