import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { map } from 'rxjs';
import { getRuntimeMinioObjectUrl } from '../config/runtime-config';

const LEGACY_COURSE_IMAGES: Record<string, string> = {
  '/assets/images/courses/toeic-450.jpg': '/images/minio/courses/course-foundation-450.webp',
  '/assets/images/courses/toeic-650.jpg': '/images/minio/courses/course-breakthrough-650.webp',
  '/assets/images/courses/toeic-800.jpg': '/images/minio/courses/course-master-800.webp',
  '/assets/images/courses/toeic-practice.jpg': '/images/minio/courses/course-speed-30days.webp'
};

const BUNDLED_MINIO_IMAGES = new Set([
  'blog/blog-600-vocabulary.webp',
  'blog/blog-shadowing-method.webp',
  'blog/blog-tip-part-5.webp',
  'blog/blog-toeic-schedule-2025.webp',
  'courses/course-breakthrough-650.webp',
  'courses/course-foundation-450.webp',
  'courses/course-master-800.webp',
  'courses/course-master-900.webp',
  'courses/course-speed-30days.webp',
  'home/poster-showcase-900.webp',
  'instructors/instructor-david-miller.webp',
  'instructors/instructor-hoang-tuan.webp',
  'instructors/instructor-mai-huong.webp',
  'press/press-dantri.webp',
  'press/press-techinasia.webp',
  'press/press-tuoitre.webp',
  'press/press-vnexpress.webp',
  'series/series-ets-2024.webp',
  'testimonials/student-tuan-anh.webp'
]);

function normalizeMediaUrl(value: string): string {
  const withoutQuery = value.split(/[?#]/, 1)[0].replace(/\\/g, '/');
  const legacyCourseImage = LEGACY_COURSE_IMAGES[withoutQuery];
  if (legacyCourseImage) {
    return legacyCourseImage;
  }

  try {
    const parsed = new URL(value, window.location.origin);
    const isLocalMinio = ['localhost', '127.0.0.1', 'minio'].includes(parsed.hostname);
    const bucketPrefix = '/trek-toeic/';
    if (isLocalMinio && parsed.pathname.startsWith(bucketPrefix)) {
      const objectKey = parsed.pathname.slice(bucketPrefix.length);
      if (BUNDLED_MINIO_IMAGES.has(objectKey)) {
        return `/images/minio/${objectKey}`;
      }
      return getRuntimeMinioObjectUrl(objectKey);
    }
  } catch {
    // Leave non-URL strings unchanged.
  }

  return value;
}

function normalizeMediaValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return normalizeMediaUrl(value);
  }
  if (Array.isArray(value)) {
    return value.map(normalizeMediaValue);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [key, normalizeMediaValue(nestedValue)])
    );
  }
  return value;
}

export const mediaUrlInterceptor: HttpInterceptorFn = (_request, next) => next(_request).pipe(
  map(event => {
    if (event instanceof HttpResponse && event.body) {
      return event.clone({ body: normalizeMediaValue(event.body) });
    }
    return event;
  })
);
