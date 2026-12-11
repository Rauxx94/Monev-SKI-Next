function resolveApiBaseUrl(): string {
  const target = (process.env.NEXT_PUBLIC_API_TARGET ?? 'local').toLowerCase();
  if (target === 'supabase') {
    return (
      process.env.NEXT_PUBLIC_API_URL_SUPABASE ||
      process.env.NEXT_PUBLIC_API_URL ||
      'http://localhost:3001'
    );
  }
  return (
    process.env.NEXT_PUBLIC_API_URL_LOCAL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:3001'
  );
}

export const API_BASE_URL = resolveApiBaseUrl();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function getErrorMessage(response: Response) {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return `Permintaan gagal (${response.status}).`;
  }

  if (isRecord(payload) && typeof payload.message === 'string') {
    return payload.message;
  }
  if (
    isRecord(payload) &&
    Array.isArray(payload.message) &&
    payload.message.every((item) => typeof item === 'string')
  ) {
    return payload.message.join(' ');
  }
  return `Permintaan gagal (${response.status}).`;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const token =
    typeof window === 'undefined' ? null : localStorage.getItem('monev_token');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });
  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  const payload: unknown = await response.json();
  return payload as T;
}

export async function trackActivity(
  jenisAksi: string,
  objekTarget: string,
): Promise<{ tracked: boolean; deduplicated: boolean } | null> {
  if (!objekTarget.trim()) return null;
  try {
    return await apiRequest<{ tracked: boolean; deduplicated: boolean }>(
      '/audit-logs/track',
      {
        method: 'POST',
        body: JSON.stringify({
          jenis_aksi: jenisAksi,
          objek_target: objekTarget.trim(),
        }),
      },
    );
  } catch {
    return null;
  }
}
