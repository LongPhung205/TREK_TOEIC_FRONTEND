import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';

export const EXAM_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./tt01-exam-list/tt01-exam-list.component').then(m => m.Tt01ExamListComponent),
    title: 'Danh Sách Đề Thi TOEIC | TREK_TOEIC'
  },
  {
    path: 'start/:testId',
    loadComponent: () =>
      import('./tt02-device-check/tt02-device-check.component').then(m => m.Tt02DeviceCheckComponent),
    canActivate: [authGuard],
    title: 'Chuẩn Bị Phòng Thi | TREK_TOEIC'
  },
  {
    path: 'take/:attemptId',
    loadComponent: () =>
      import('./tt03-exam-room/tt03-exam-room.component').then(m => m.Tt03ExamRoomComponent),
    canActivate: [authGuard],
    title: 'Phòng Thi Trực Tuyến | TREK_TOEIC'
  },
  {
    path: 'result/:attemptId',
    loadComponent: () =>
      import('./tt04-exam-result/tt04-exam-result.component').then(m => m.Tt04ExamResultComponent),
    canActivate: [authGuard],
    title: 'Báo Cáo Kết Quả Thi | TREK_TOEIC'
  },
  {
    path: 'learning-plan/:planId',
    loadComponent: () =>
      import('../learning/remediation-plan/remediation-plan.component').then(m => m.RemediationPlanComponent),
    title: 'Lộ trình học TOEIC | TREK TOEIC'
  },
  {
    path: 'review/:attemptId',
    loadComponent: () =>
      import('./tt05-exam-review/tt05-exam-review.component').then(m => m.Tt05ExamReviewComponent),
    canActivate: [authGuard],
    title: 'Xem Lại Lời Giải Chi Tiết | TREK_TOEIC'
  }
];
