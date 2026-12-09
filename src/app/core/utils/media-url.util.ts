import { environment } from '../../../environments/environment';

/**
 * Rewrites persisted local MinIO URLs to the public MinIO endpoint configured
 * for this frontend build. Older exam records may still contain localhost URLs.
 */
export function resolveMediaUrl(value: string | null | undefined): string | null {
  const rawUrl = value?.trim();
  if (!rawUrl) return null;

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
