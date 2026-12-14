// ================================================================
// setup.ts — Migrasi (folder drizzle/) + seed. Dipanggil build Vercel (scripts/vercel-build.js) dan `npm run db:setup`.
//   MIGRATE_DATABASE_URL (koneksi langsung / session pooler) dipakai bila diisi, selain itu DATABASE_URL.
// ================================================================
import path from 'node:path';
import { createDb } from './db';
import { seed } from './seed';

export async function setup(url = process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL || undefined) {
  const { db, kind, close } = await createDb(url);
  const migrationsFolder = path.resolve(__dirname, '../../../drizzle');
  try {
    if (kind === 'pglite') {
      const { migrate } = await import('drizzle-orm/pglite/migrator');
      await migrate(db as never, { migrationsFolder });
    } else {
      const { migrate } = await import('drizzle-orm/node-postgres/migrator');
      await migrate(db, { migrationsFolder });
    }
    console.log('[setup] migrasi selesai');
    await seed(db);
  } finally {
    await close();
  }
}

if (require.main === module) {
  try {
    process.loadEnvFile();
  } catch {
    /* tanpa .env */
  }
  setup().then(
    () => process.exit(0),
    (e: Error & { cause?: Error & { code?: string } }) => {
      // DrizzleQueryError menyimpan error Postgres/jaringan yang sebenarnya di `cause`
      const c = e.cause ?? e;
      const msg = `${(c as { code?: string }).code ?? ''} ${c.message}`;
      console.error('[setup] gagal:', e.message.split('\n')[0]);
      console.error('[setup] penyebab:', msg.trim());
      const hint =
        /ENOTFOUND|ENETUNREACH|EHOSTUNREACH/.test(msg) ? 'Host tidak terjangkau — pakai URL "Session pooler" (…pooler.supabase.com:5432), bukan Direct connection (IPv6).'
        : /Tenant or user not found/i.test(msg) ? 'User pooler salah — formatnya postgres.<project-ref>, salin persis dari tombol Connect Supabase.'
        : /password authentication failed/i.test(msg) ? 'Password database salah (karakter khusus seperti @ # / harus di-URL-encode).'
        : /self[- ]signed|certificate/i.test(msg) ? 'Masalah sertifikat SSL — hapus ?sslmode=… dari URL.'
        : /ETIMEDOUT|timeout/i.test(msg) ? 'Koneksi timeout — cek host/port dan pastikan project Supabase tidak sedang di-pause.'
        : null;
      if (hint) console.error('[setup] petunjuk:', hint);
      process.exit(1);
    },
  );
}
