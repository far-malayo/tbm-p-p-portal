import axios, { type InternalAxiosRequestConfig } from 'axios';

const UNSAFE_METHODS = new Set(['post', 'put', 'patch', 'delete']);
let refreshingTokenPromise: Promise<void> | null = null;

function getCookie(name: string): string | null {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escapedName}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

async function ensureCsrfCookie(): Promise<void> {
  if (getCookie('csrfToken')) {
    return;
  }

  if (!refreshingTokenPromise) {
    refreshingTokenPromise = axios
      .get('/api/auth/csrf-token', { withCredentials: true })
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        refreshingTokenPromise = null;
      });
  }

  await refreshingTokenPromise;
}

async function attachCsrfHeader(config: InternalAxiosRequestConfig): Promise<InternalAxiosRequestConfig> {
  const method = (config.method || 'get').toLowerCase();

  if (!UNSAFE_METHODS.has(method)) {
    return config;
  }

  await ensureCsrfCookie();

  const csrfToken = getCookie('csrfToken');
  if (csrfToken) {
    config.headers.set('X-CSRF-Token', csrfToken);
  }

  return config;
}

export function setupCsrfProtection() {
  axios.defaults.withCredentials = true;
  axios.interceptors.request.use(attachCsrfHeader);
}
