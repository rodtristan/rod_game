// ================================================================
// rate-limit.ts — Batas percobaan bersama semua instance (tabel Auth."RateLimits"): jendela tetap per kunci.
// ================================================================
import { HttpException } from '@nestjs/common';
import { and, eq, gt, lt, sql } from 'drizzle-orm';
import type { DB } from '../database/db';
import { rateLimits } from '../database/schema';

/** Jumlah hit kunci dalam jendela yang masih berjalan. */
export async function hits(db: DB, key: string): Promise<number> {
  const [r] = await db
    .select({ N: rateLimits.N })
    .from(rateLimits)
    .where(and(eq(rateLimits.Key, key), gt(rateLimits.ResetAt, new Date())));
  return r?.N ?? 0;
}

/** Tambah satu hit (jendela baru dimulai bila yang lama sudah lewat). Mengembalikan jumlah hit sekarang. */
export async function hit(db: DB, key: string, windowMs: number): Promise<number> {
  const reset = new Date(Date.now() + windowMs);
  const [r] = await db
    .insert(rateLimits)
    .values({ Key: key, N: 1, ResetAt: reset })
    .onConflictDoUpdate({
      target: rateLimits.Key,
      set: {
        N: sql`case when ${rateLimits.ResetAt} <= now() then 1 else ${rateLimits.N} + 1 end`,
        ResetAt: sql`case when ${rateLimits.ResetAt} <= now() then ${reset.toISOString()}::timestamptz else ${rateLimits.ResetAt} end`,
      },
    })
    .returning({ N: rateLimits.N });
  if (Math.random() < 0.01) await db.delete(rateLimits).where(lt(rateLimits.ResetAt, new Date())); // bersih-bersih sesekali
  return r.N;
}

export const clearHits = (db: DB, key: string) => db.delete(rateLimits).where(eq(rateLimits.Key, key));

/** Lempar 429 bila kunci sudah mencapai batas. */
export async function guard(db: DB, key: string, limit: number, message: string) {
  if ((await hits(db, key)) >= limit) throw new HttpException(message, 429);
}
