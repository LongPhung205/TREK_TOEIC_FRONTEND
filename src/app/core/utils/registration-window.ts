import { CourseClass } from '../models/course.model';

export function registrationCutoff(startDate: string): number {
  return Date.parse(startDate + 'T00:00:00+07:00') - 24 * 60 * 60 * 1000;
}

export function isRegistrationClosed(cls: CourseClass): boolean {
  return (cls.status !== 'OPEN' && cls.status !== 'FULL')
    || Date.now() >= registrationCutoff(cls.startDate);
}

export function canReserveClass(cls: CourseClass): boolean {
  return cls.status === 'OPEN' && cls.remainingSeats > 0 && !isRegistrationClosed(cls);
}
