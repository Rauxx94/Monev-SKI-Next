export const supabaseConfig = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
  get isConfigured(): boolean {
    return Boolean(this.url && this.publishableKey);
  },
};

export async function supabaseRestFetch<T>(
  tablePath: string,
  init: RequestInit = {},
): Promise<T> {
  if (!supabaseConfig.isConfigured) {
    throw new Error('Konfigurasi Supabase frontend belum lengkap.');
  }

  const headers = new Headers(init.headers);
  headers.set('apikey', supabaseConfig.publishableKey);
  headers.set('Authorization', `Bearer ${supabaseConfig.publishableKey}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const baseUrl = supabaseConfig.url.replace(/\/+$/, '');
  const cleanPath = tablePath.replace(/^\/+/, '');
  const response = await fetch(`${baseUrl}/rest/v1/${cleanPath}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    throw new Error(`Permintaan Supabase REST gagal (${response.status}).`);
  }

  return (await response.json()) as T;
}
