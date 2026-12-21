import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { LiveRoomService } from '../../../core/services/live-room.service';
import { UserStateService } from '../../../core/services/user-state.service';

export const attendanceReportRedirectGuard: CanActivateFn = (route) => {
  const router = inject(Router);
  const liveRoomService = inject(LiveRoomService);
  const userState = inject(UserStateService);
  const sessionId = Number(route.paramMap.get('sessionId'));
  const rolePath = userState.userRole() === 'ADMIN' ? '/admin/classes' : '/teacher/classes';

  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return router.createUrlTree([rolePath]);
  }

  return liveRoomService.getSessionSummary(sessionId).pipe(
    map(({data}) => data?.classId && data?.sessionNumber
      ? router.createUrlTree([rolePath, data.classId, 'roster'], {
          queryParams: {attendanceSession: data.sessionNumber}
        })
      : router.createUrlTree([rolePath])),
    catchError(() => of(router.createUrlTree([rolePath])))
  );
};
