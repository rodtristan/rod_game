// ================================================================
// api/client.ts — Klien HTTP ke rod_game API
// ================================================================
// Browser → /api/gw/* (rewrite Next/Vercel di edge, bukan fungsi) → API /api/v1/*. Token di cookie httpOnly rg_at
// yang dipasang API sendiri; JavaScript tidak pernah memegang token.
// Envelope API: { success, data, message } · error: { success:false, statusCode, message }
// ================================================================

import { HOST } from '@/lib/host';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body?: unknown,
  ) {
    super(message);
  }
}

export type Query = Record<string, string | number | boolean | undefined | null>;
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

let redirecting = false;

function defaultMessage(status: number): string {
  if (status === 0) return 'Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.';
  if (status === 403) return 'Anda tidak memiliki akses untuk tindakan ini';
  if (status === 404) return 'Data tidak ditemukan';
  if (status === 429) return 'Terlalu banyak permintaan, coba lagi sebentar lagi';
  if (status >= 500) return 'Terjadi kesalahan pada server, coba lagi nanti';
  return `Permintaan gagal (${status})`;
}

/** Panggil endpoint → `data` dari envelope. 401 → ke /login (kecuali di halaman login). */
export async function request<T = unknown>(method: Method, path: string, body?: unknown, opts: { query?: Query; signal?: AbortSignal } = {}): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  const url = `${HOST.gw}/${path.replace(/^\/+/, '')}${qs.size ? `?${qs}` : ''}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: method.toUpperCase(),
      // X-Requested-With: syarat API untuk request mengubah data (anti CSRF lapis kedua di atas SameSite=Lax)
      headers: { 'x-requested-with': 'rodgame', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, defaultMessage(0));
  }
  const text = await res.text();
  let env: { data?: unknown; message?: string | string[] } | null = null;
  try {
    env = text ? JSON.parse(text) : null;
  } catch {
    env = null;
  }
  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined' && !redirecting && !location.pathname.startsWith(HOST.login)) {
      redirecting = true;
      location.href = `${HOST.login}?next=${encodeURIComponent(location.pathname + location.search)}`;
    }
    const msg = Array.isArray(env?.message) ? env.message.join('; ') : env?.message;
    throw new ApiError(res.status, msg || defaultMessage(res.status), env);
  }
  return (env && 'data' in env ? env.data : env) as T;
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}
