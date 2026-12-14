// ================================================================
// vercel-build.js — Build rod_game API untuk Vercel (Build Output API v3)
// ================================================================
//   npm run vercel-build   (Vercel: vercel.json → buildCommand; lokal juga bisa untuk mencoba bundel)
// 1. nest build (tsc: decorator metadata untuk dependency injection NestJS)
// 2. esbuild: dist/src/vercel.js + SEMUA node_modules → SATU file ESM .vercel/output/functions/index.func/index.mjs
//    → cold start cepat (tanpa ribuan pembacaan file / resolusi modul; NestJS 12 = ES module, aman di bundel ESM)
// 3. .vercel/output/config.json: semua path → fungsi index (region dari vercel.json)
// 4. Bila DATABASE_URL / MIGRATE_DATABASE_URL ada (build di Vercel): migrasi + seed (idempoten). LEWATI_DB_SETUP=1 melewati.
// ================================================================
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, '.vercel/output');
const fn = path.join(out, 'functions/index.func');

function run(label, args, env = {}) {
  console.log(`\n=== ${label} ===`);
  const r = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) {
    console.error(`[X] ${label} gagal`);
    process.exit(1);
  }
}

if (process.env.VERCEL === '1' && (process.env.JWT_SECRET ?? '').length < 32) {
  console.error('[X] JWT_SECRET wajib diisi (minimal 32 karakter) di Vercel → Settings → Environment Variables');
  process.exit(1);
}

run('nest build', [require.resolve('@nestjs/cli/bin/nest.js', { paths: [root] }), 'build']);

console.log('\n=== bundel esbuild ===');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(fn, { recursive: true });
require('esbuild').buildSync({
  // dist/ = CommonJS (exports.default) → entri ESM kecil agar `export default` bundel = handler (req, res)
  stdin: { contents: "import m from './dist/src/vercel.js'; export default m.default;", resolveDir: root, sourcefile: 'entry.mjs' },
  outfile: path.join(fn, 'index.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  minify: true,
  keepNames: true, // nama class dipakai DI NestJS
  legalComments: 'none',
  // paket opsional NestJS / pg yang tidak dipakai, dan PGlite (hanya lokal)
  external: [
    '@nestjs/microservices',
    '@nestjs/websockets',
    '@nestjs/microservices/*',
    '@nestjs/websockets/*',
    '@fastify/static',
    '@fastify/multipart',
    '@nestjs/platform-express',
    '@fastify/view',
    'pg-native',
    '@electric-sql/pglite',
    'drizzle-orm/pglite',
    'class-transformer/storage',
  ],
  // modul CommonJS di dalam bundel ESM masih memanggil require()/__dirname
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; import { fileURLToPath as __fu } from 'node:url'; import { dirname as __dn } from 'node:path'; const require = __cr(import.meta.url); const __filename = __fu(import.meta.url); const __dirname = __dn(__filename);",
  },
  logLevel: 'warning',
});
console.log(`[ok] index.mjs ${(fs.statSync(path.join(fn, 'index.mjs')).size / 1e6).toFixed(2)} MB`);

const vercelJson = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
fs.writeFileSync(
  path.join(fn, '.vc-config.json'),
  JSON.stringify({ runtime: 'nodejs24.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 60, memory: 1024, regions: vercelJson.regions }, null, 2),
);
fs.writeFileSync(path.join(fn, 'package.json'), '{"type":"module"}\n');
fs.writeFileSync(path.join(out, 'config.json'), JSON.stringify({ version: 3, routes: [{ src: '/(.*)', dest: '/index' }] }, null, 2));

if (process.env.LEWATI_DB_SETUP !== '1' && (process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL))
  run('migrasi + seed database', [path.join(root, 'dist/src/database/setup.js')], { NODE_ENV: 'production' });
else console.log('\n[i] setup database dilewati (DATABASE_URL kosong / LEWATI_DB_SETUP=1)');

console.log('\n[ok] build rod_game API siap');
