import { getRuntimeApiUrl, getRuntimeMinioUrl } from '../app/core/config/runtime-config';

export const environment = {
  production: false,
  get apiUrl(): string { return getRuntimeApiUrl(); },
  livekitUrl: 'ws://localhost:7880',
  get minioUrl(): string { return getRuntimeMinioUrl(); }
};

