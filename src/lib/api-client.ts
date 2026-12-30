let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function clearAccessToken() {
  accessToken = null;
}

export async function ensureAccessToken(force = false): Promise<string | null> {
  if (accessToken && !force) return accessToken;
  if (refreshPromise) return refreshPromise;

  refreshPromise = fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store'
  })
    .then(async (response) => {
      if (!response.ok) {
        accessToken = null;
        return null;
      }
      const data = (await response.json()) as { accessToken?: string };
      accessToken = data.accessToken ?? null;
      return accessToken;
    })
    .catch(() => {
      accessToken = null;
      return null;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

async function parseResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') ?? '';
  if (response.status === 204) return undefined as T;
  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }
  return (await response.text()) as T;
}

async function request<T>(
  endpoint: string,
  init: RequestInit,
  options: { auth: boolean; allowRetry?: boolean }
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (options.auth) {
    const token = await ensureAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`/api${endpoint}`, {
    ...init,
    headers,
    credentials: 'include',
    cache: 'no-store'
  });

  if (response.status === 401 && options.auth && options.allowRetry !== false) {
    const token = await ensureAccessToken(true);
    if (token) {
      return request<T>(endpoint, init, { auth: true, allowRetry: false });
    }
  }

  if (!response.ok) {
    let message = `Permintaan gagal (${response.status})`;
    let code: string | undefined;
    try {
      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.includes('application/json')) {
        const data = (await response.json()) as { error?: string; code?: string };
        if (data.error) message = data.error;
        code = data.code;
      }
    } catch {
      // ignore parse failure
    }
    if (response.status === 401 && options.auth) accessToken = null;
    throw new ApiError(response.status, message, code);
  }

  return parseResponse<T>(response);
}

export function apiClient<T>(endpoint: string, options?: RequestInit): Promise<T> {
  return request<T>(endpoint, options ?? {}, { auth: true, allowRetry: true });
}

export function publicApi<T>(endpoint: string, options?: RequestInit): Promise<T> {
  return request<T>(endpoint, options ?? {}, { auth: false });
}

type UploadPurpose = 'SUBMISSION' | 'RELEASE_CANDIDATE' | 'VERSION';

export async function uploadFile(file: File, purpose: UploadPurpose): Promise<string> {
  const init = await apiClient<{
    fileId: string;
    uploadUrl: string;
    headers: Record<string, string>;
  }>('/uploads/init', {
    method: 'POST',
    body: JSON.stringify({ filename: file.name, sizeBytes: file.size, purpose })
  });

  const uploadResponse = await fetch(init.uploadUrl, {
    method: 'PUT',
    body: file,
    headers: init.headers
  });
  if (!uploadResponse.ok) {
    throw new ApiError(uploadResponse.status, 'Gagal mengunggah file ke penyimpanan');
  }
  return init.fileId;
}

export async function logoutClient(): Promise<string> {
  let redirectTo = '/login';
  try {
    const response = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' }
    });
    if (response.ok) {
      const data = (await response.json().catch(() => null)) as { redirectTo?: string } | null;
      if (data?.redirectTo === '/dev-login' || data?.redirectTo === '/login') {
        redirectTo = data.redirectTo;
      }
    }
  } catch {
    // Tetap bersihkan token lokal dan arahkan ke login standar bila request gagal.
  } finally {
    clearAccessToken();
  }
  return redirectTo;
}

export function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return 'Terjadi kesalahan';
}
