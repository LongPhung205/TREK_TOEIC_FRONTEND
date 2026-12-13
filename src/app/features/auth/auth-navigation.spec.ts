import { Router } from '@angular/router';
import { navigateForRole, safeInternalRedirect } from './auth-navigation';

describe('auth navigation', () => {
  it('keeps same-origin redirects and rejects external or protocol-relative URLs', () => {
    expect(safeInternalRedirect('/teacher/classes?tab=roster')).toBe('/teacher/classes?tab=roster');
    expect(safeInternalRedirect('//evil.example/path')).toBeNull();
    expect(safeInternalRedirect('https://evil.example')).toBeNull();
  });

  it('routes each supported role to its own landing page', () => {
    const router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    navigateForRole(router, 'ADMIN', null);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin');
    navigateForRole(router, 'TEACHER', null);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/teacher');
    navigateForRole(router, 'STUDENT', null);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/student');
    navigateForRole(router, 'USER', null);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('prefers a validated same-origin return route after login', () => {
    const router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    const redirect = safeInternalRedirect('/teacher/schedule?week=7');
    navigateForRole(router, 'STUDENT', redirect);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/teacher/schedule?week=7');
  });
});
