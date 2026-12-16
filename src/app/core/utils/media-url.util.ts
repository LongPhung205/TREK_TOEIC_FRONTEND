import {environment} from '../../../environments/environment';

/**
 * Rewrites persisted local MinIO URLs to the public MinIO endpoint configured
 * for this frontend build. Older exam records may still contain localhost URLs.
 */
export function resolveMediaUrl(value: string | null | undefined): string | null {
  const rawUrl = value?.trim();
  if (!rawUrl) return null;

  // Public media paths stored by the application use /images/minio/<object>.
  // They are not frontend assets: resolve them against the configured bucket URL.
  if (rawUrl.startsWith('/images/minio/')) {
    const minioBaseUrl = environment.minioUrl.replace(/\/+$/, '');
    return `${minioBaseUrl}${rawUrl.slice('/images/minio'.length)}`;
  }

  try {
    const parsedUrl = new URL(rawUrl);
    const isLocalMinio =
      (parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1') &&
      parsedUrl.port === '9000';

    if (!isLocalMinio) return rawUrl;

    const minioBaseUrl = environment.minioUrl.replace(/\/+$/, '');
    const mediaPath = parsedUrl.pathname.replace(/^\/trek-toeic(?=\/|$)/, '');
    return `${minioBaseUrl}${mediaPath}${parsedUrl.search}${parsedUrl.hash}`;
  } catch {
    return rawUrl;
  }
}
