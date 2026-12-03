import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface RuntimeConfig {
  apiBaseUrl: string;
  minioPublicUrl: string;
  minioBucket: string;
}

const DEFAULT_CONFIG: RuntimeConfig = {
  apiBaseUrl: 'http://localhost:8080/api',
  minioPublicUrl: 'http://localhost:9000',
  minioBucket: 'trek-toeic'
};

let activeConfig: RuntimeConfig = { ...DEFAULT_CONFIG };

@Injectable({ providedIn: 'root' })
export class RuntimeConfigService {
  private readonly http = new HttpClient(inject(HttpBackend));
  private config: RuntimeConfig = { ...DEFAULT_CONFIG };
  private loadPromise?: Promise<void>;

  load(): Promise<void> {
    if (!this.loadPromise) {
      this.loadPromise = firstValueFrom(this.http.get<RuntimeConfig>('/assets/config/runtime-config.json'))
        .then(config => {
          if (config?.apiBaseUrl && config.minioPublicUrl && config.minioBucket) {
            this.config = {
              apiBaseUrl: config.apiBaseUrl.replace(/\/$/, ''),
              minioPublicUrl: config.minioPublicUrl.replace(/\/$/, ''),
              minioBucket: config.minioBucket.replace(/^\/+|\/+$/g, '')
            };
            activeConfig = this.config;
          }
        })
        .catch(error => {
          console.warn('Could not load runtime configuration; using local defaults.', error);
        });
    }
    return this.loadPromise;
  }

  get apiUrl(): string {
    return `${this.config.apiBaseUrl.replace(/\/$/, '')}/v1`;
  }

  minioObjectUrl(objectKey: string): string {
    const key = objectKey.replace(/^\/+/, '');
    return `${this.config.minioPublicUrl}/${this.config.minioBucket}/${key}`;
  }

  get minioPublicUrl(): string {
    return this.config.minioPublicUrl;
  }

  get minioBucket(): string {
    return this.config.minioBucket;
  }
}

export function initializeRuntimeConfig(config: RuntimeConfigService): () => Promise<void> {
  return () => config.load();
}

export function getRuntimeApiUrl(): string {
  return `${activeConfig.apiBaseUrl.replace(/\/$/, '')}/v1`;
}

export function getRuntimeMinioUrl(): string {
  return `${activeConfig.minioPublicUrl}/${activeConfig.minioBucket}`;
}

export function getRuntimeMinioObjectUrl(objectKey: string): string {
  return `${getRuntimeMinioUrl()}/${objectKey.replace(/^\/+/, '')}`;
}
