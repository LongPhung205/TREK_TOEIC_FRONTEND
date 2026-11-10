import { Routes } from '@angular/router';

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
    path: 'sessions/:sessionId',
    redirectTo: 'sessions/:sessionId/lobby',
    pathMatch: 'full'
  }
];
