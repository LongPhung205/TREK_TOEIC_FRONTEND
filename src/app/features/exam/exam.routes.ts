import { Routes } from '@angular/router';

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
    title: 'Chuẩn Bị Phòng Thi | TREK_TOEIC'
  }
];
