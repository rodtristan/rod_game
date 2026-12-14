// Konfigurasi dari environment. Lokal: .env dimuat main.ts (process.loadEnvFile); Vercel: Environment Variables.
const isProd = process.env.NODE_ENV === 'production';

export const API_PREFIX = 'api/v1';
export const COOKIE = 'rg_at';
export const TOKEN_DAYS = 14;

export function jwtSecret(): string {
  const s = process.env.JWT_SECRET ?? '';
  if (s.length >= 32) return s;
  if (isProd) throw new Error('JWT_SECRET wajib diisi (minimal 32 karakter) di production.');
  return 'dev-only-secret-rod-game-jangan-dipakai-di-production';
}

export const databaseUrl = () => process.env.DATABASE_URL || 'pglite://./.pglite';
