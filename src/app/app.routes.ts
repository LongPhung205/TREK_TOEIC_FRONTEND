import {Routes} from '@angular/router';
import {authGuard} from './core/guards/auth.guard';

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
    path: 'payment/checkout/:enrollmentCode',
    loadComponent: () =>
      import('./features/payment/payment-checkout/payment-checkout.component').then(
        m => m.PaymentCheckoutComponent
      )
  },
  {
    path: 'payment/result',
    loadComponent: () =>
      import('./features/payment/payment-result/payment-result.component').then(
        m => m.PaymentResultComponent
      )
  },
  {
    path: 'payment/cancel',
    loadComponent: () =>
      import('./features/payment/payment-cancel/payment-cancel.component').then(
        m => m.PaymentCancelComponent
      )
  },
  {
    path: 'payment/history',
    loadComponent: () =>
      import('./features/payment/payment-history/payment-history.component').then(
        m => m.PaymentHistoryComponent
      ),
    canActivate: [authGuard]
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
    path: 'live',
    loadChildren: () => import('./features/live/live.routes').then(m => m.LIVE_ROUTES),
    canActivate: [authGuard]
  },
  {
    path: 'exam',
    loadChildren: () => import('./features/exam/exam.routes').then(m => m.EXAM_ROUTES)
  },
  {
    path: 'exams',
    redirectTo: 'exam',
    pathMatch: 'full'
  },
  {
    path: 'learning-plan',
    loadComponent: () => import('./features/student/plan/student-plan.component').then(m => m.StudentPlanComponent),
    canActivate: [authGuard],
    data: {roles: ['ADMIN', 'TEACHER', 'STUDENT']}
  },
  {
    path: 'admin',
    loadComponent: () =>
      import('./features/admin/layout/admin-layout.component').then(
        m => m.AdminLayoutComponent
      ),
    canActivate: [authGuard],
    data: {roles: ['ADMIN']},
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/admin/dashboard/admin-dashboard.component').then(
            m => m.AdminDashboardComponent
          )
      },
      {
        path: 'dashboard',
        redirectTo: '',
        pathMatch: 'full'
      },
      {
        path: 'learning-plan',
        loadComponent: () => import('./features/student/plan/student-plan.component').then(m => m.StudentPlanComponent)
      },
      {
        path: 'courses',
        loadComponent: () =>
          import('./features/admin/courses/admin-courses.component').then(
            m => m.AdminCoursesComponent
          )
      },
      {
        path: 'consultation-requests',
        loadComponent: () =>
          import('./features/admin/consultation-requests/admin-consultation-requests.component').then(
            m => m.AdminConsultationRequestsComponent
          )
      },
      {
        path: 'classes',
        loadComponent: () =>
          import('./features/admin/classes/admin-classes.component').then(
            m => m.AdminClassesComponent
          )
      },
      {
        path: 'attendance',
        loadComponent: () =>
          import('./features/admin/attendance/monitor/admin-attendance-monitor.component').then(
            m => m.AdminAttendanceMonitorComponent
          )
      },
      {
        path: 'attendance/geofence',
        loadComponent: () =>
          import('./features/admin/attendance/geofence/admin-geofence-config.component').then(
            m => m.AdminGeofenceConfigComponent
          )
      },
      {
        path: 'attendance/passkeys',
        loadComponent: () =>
          import('./features/admin/attendance/passkey-mgmt/admin-passkey-mgmt.component').then(
            m => m.AdminPasskeyMgmtComponent
          )
      },
      {
        path: 'classes/:id/roster',
        loadComponent: () =>
          import('./features/teacher/roster/teacher-roster.component').then(
            m => m.TeacherRosterComponent
          )
      },
      {
        path: 'classes/:id/curriculum',
        redirectTo: 'classes/:id/roster'
      },
      {
        path: 'classes/:id/homework',
        redirectTo: 'classes/:id/roster'
      },
      {
        path: 'timetable',
        loadComponent: () =>
          import('./features/admin/timetable/admin-timetable.component').then(
            m => m.AdminTimetableComponent
          )
      },
      {
        path: 'accounts',
        loadComponent: () =>
          import('./features/admin/accounts/admin-accounts.component').then(
            m => m.AdminAccountsComponent
          )
      },
      {
        path: 'classrooms',
        loadComponent: () =>
          import('./features/admin/classrooms/admin-classrooms.component').then(
            m => m.AdminClassroomsComponent
          )
      },
      {
        path: 'vouchers',
        loadComponent: () =>
          import('./features/admin/vouchers/admin-vouchers.component').then(
            m => m.AdminVouchersComponent
          )
      },
      {
        path: 'rag-documents',
        loadComponent: () =>
          import('./features/admin/rag-documents/admin-rag-documents.component').then(m => m.AdminRagDocumentsComponent)
      },
      {
        path: 'payments',
        loadComponent: () =>
          import('./features/admin/payments/admin-payments.component').then(
            m => m.AdminPaymentsComponent
          )
      },
      {
        path: 'tests',
        loadComponent: () =>
          import('./features/admin/tests/admin-tests.component').then(
            m => m.AdminTestsComponent
          )
      },
      {
        path: 'tests/:id/edit',
        loadComponent: () =>
          import('./features/admin/tests/test-edit/admin-test-edit.component').then(
            m => m.AdminTestEditComponent
          )
      },
      {
        path: 'tests/:id/preview',
        loadComponent: () =>
          import('./features/admin/tests/test-preview/admin-test-preview.component').then(
            m => m.AdminTestPreviewComponent
          )
      },
      {
        path: 'questions',
        loadComponent: () =>
          import('./features/admin/questions/admin-questions.component').then(
            m => m.AdminQuestionsComponent
          )
      }
    ]
  },
  {
    path: 'teacher',
    loadComponent: () =>
      import('./features/teacher/layout/teacher-layout.component').then(
        m => m.TeacherLayoutComponent
      ),
    canActivate: [authGuard],
    data: {roles: ['TEACHER', 'ADMIN']},
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/teacher/dashboard/teacher-dashboard.component').then(
            m => m.TeacherDashboardComponent
          )
      },
      {
        path: 'dashboard',
        redirectTo: '',
        pathMatch: 'full'
      },
      {
        path: 'learning-plan',
        loadComponent: () => import('./features/student/plan/student-plan.component').then(m => m.StudentPlanComponent)
      },
      {
        path: 'classes',
        loadComponent: () =>
          import('./features/teacher/classes/teacher-classes.component').then(
            m => m.TeacherClassesComponent
          )
      },
      {
        path: 'classes/:id/curriculum',
        redirectTo: 'classes/:id/roster'
      },
      {
        path: 'classes/:id/roster',
        loadComponent: () =>
          import('./features/teacher/roster/teacher-roster.component').then(
            m => m.TeacherRosterComponent
          )
      },
      {
        path: 'classes/:id/homework',
        redirectTo: 'classes/:id/roster'
      },
      {
        path: 'classes/:id/analytics/:studentId',
        loadComponent: () =>
          import('./features/teacher/analytics/teacher-student-analytics.component').then(
            m => m.TeacherStudentAnalyticsComponent
          )
      },
      {
        path: 'schedule',
        loadComponent: () =>
          import('./features/teacher/schedule/teacher-schedule.component').then(
            m => m.TeacherScheduleComponent
          )
      },
      {
        path: 'attendance',
        loadComponent: () =>
          import('./features/teacher/attendance/checkin/teacher-checkin.component').then(
            m => m.TeacherCheckinComponent
          )
      },
      {
        path: 'attendance/passkey',
        loadComponent: () =>
          import('./features/teacher/attendance/passkey/teacher-passkey.component').then(
            m => m.TeacherPasskeyComponent
          )
      },
      {
        path: 'attendance/history',
        loadComponent: () =>
          import('./features/teacher/attendance/history/teacher-history.component').then(
            m => m.TeacherHistoryComponent
          )
      }
    ]
  },
  {
    path: 'student',
    loadComponent: () =>
      import('./features/student/layout/student-layout.component').then(m => m.StudentLayoutComponent),
    canActivate: [authGuard],
    data: {roles: ['STUDENT']},
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/student/dashboard/student-dashboard.component').then(m => m.StudentDashboardComponent)
      },
      {
        path: 'plan',
        loadComponent: () => import('./features/student/plan/student-plan.component').then(m => m.StudentPlanComponent)
      },
      {
        path: 'classes',
        loadComponent: () => import('./features/student/classes/student-classes.component').then(m => m.StudentClassesComponent)
      },
      {
        path: 'results',
        loadComponent: () => import('./features/student/results/student-results.component').then(m => m.StudentResultsComponent)
      },
      {
        path: 'courses',
        loadComponent: () => import('./features/student/courses/student-courses.component').then(m => m.StudentCoursesComponent)
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/student/profile/student-profile.component').then(m => m.StudentProfileComponent)
      }
    ]
  },
  {
    path: '**',
    redirectTo: ''
  }
];
