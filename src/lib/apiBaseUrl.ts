import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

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

/**
 * Attaches shared auth token injection, maintenance-mode event propagation,
 * and normalized >=500 proxy/service error messages across frontend API clients.
 */
export function attachApiClientInterceptors(
  client: AxiosInstance,
  serviceLabel: string
): void {
  client.interceptors.request.use(
    (config) => {
      enforceSameOriginOverHttps(config);
      if (typeof window !== 'undefined') {
        const token = localStorage.getItem('ctf_token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  client.interceptors.response.use(
    (response) => response,
    (error) => {
      if (typeof window !== 'undefined' && axios.isAxiosError(error) && error.response) {
        const status = error.response.status;
        const data = error.response.data as any;

        if (status === 503 && data?.code === 'MAINTENANCE_MODE') {
          window.dispatchEvent(
            new CustomEvent('ctf:maintenance', {
              detail: {
                maintenanceEnabled: true,
                maintenanceMessage: data?.maintenanceMessage ?? null,
              },
            })
          );
        } else if (status >= 500 && (!data || typeof data !== 'object' || !data.error)) {
          error.response.data = {
            ...(typeof data === 'object' && data ? data : {}),
            error: `${serviceLabel} ktheu gabim HTTP ${status}. Kontrolloni nëse shërbimet backend janë duke punuar.`,
          };
        }
      }
      return Promise.reject(error);
    }
  );
}
