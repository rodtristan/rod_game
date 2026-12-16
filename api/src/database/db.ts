// ================================================================
// db.ts — Koneksi Drizzle: Postgres (pg Pool) atau PGlite lokal (DATABASE_URL=pglite://<folder>, tanpa server Postgres)
// ================================================================
// Serverless (Vercel): pool kecil per instance + idle cepat ditutup; pakai pooler Supabase (transaction mode) di DATABASE_URL.
// ================================================================
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { databaseUrl } from '../config/env';
import * as schema from './schema';

export type DB = NodePgDatabase<typeof schema>;
export const DB_TOKEN = 'DB';

export async function createDb(url = databaseUrl()): Promise<{ db: DB; kind: 'pg' | 'pglite'; close: () => Promise<void> }> {
  if (url.startsWith('pglite://')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle: drizzleLite } = await import('drizzle-orm/pglite');
    const client = new PGlite(url.slice('pglite://'.length));
    // API PGlite & node-postgres sama untuk query builder Drizzle yang dipakai di sini
    return { db: drizzleLite(client, { schema }) as unknown as DB, kind: 'pglite', close: () => client.close() };
  }
  const pool = new Pool({
    // sslmode di URL (mis. ?sslmode=require) dibuang: pg kini menganggapnya verify-full & menimpa opsi ssl di bawah
    // → gagal "self-signed certificate" dengan sertifikat Supabase.
    connectionString: url.replace(/([?&])sslmode=[^&]*&?/g, '$1').replace(/[?&]$/, ''),
    max: Number(process.env.DB_POOL_MAX || 5),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    // DATABASE_CA diisi (sertifikat CA Supabase, PEM) → sertifikat server diverifikasi penuh (anti penyadapan / server palsu)
    ssl: /sslmode=disable|localhost|127\.0\.0\.1/.test(url) ? undefined : process.env.DATABASE_CA ? { ca: process.env.DATABASE_CA.replace(/\\n/g, '\n'), rejectUnauthorized: true } : { rejectUnauthorized: false },
  });
  return { db: drizzle(pool, { schema }), kind: 'pg', close: () => pool.end() };
}
