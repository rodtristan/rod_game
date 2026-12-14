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
    (e) => {
      console.error('[setup] gagal:', e);
      process.exit(1);
    },
  );
}
