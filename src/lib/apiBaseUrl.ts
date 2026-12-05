import type { InternalAxiosRequestConfig } from 'axios';

/**
 * Resolves the client-side API base URL.
 * Empty/unset values return '' so requests stay same-origin (/api/...)
 * and are proxied via Next.js rewrites (safe behind HTTPS Cloudflare Tunnels).
 */
export function resolveApiBaseUrl(configuredUrl: string | undefined): string {
  const trimmed = configuredUrl?.trim();
  if (!trimmed) return '';
  return trimmed.replace(/\/+$/, '');
}

/**
 * Prevents browser Mixed Content errors if an HTTPS page is served with a stale
 * http:// build-time URL by falling back to same-origin relative /api/... routes.
 */
export function enforceSameOriginOverHttps(
  config: InternalAxiosRequestConfig
): InternalAxiosRequestConfig {
  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    typeof config.baseURL === 'string' &&
    config.baseURL.toLowerCase().startsWith('http://')
  ) {
    config.baseURL = '';
  }
  return config;
}
