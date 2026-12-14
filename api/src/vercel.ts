// ================================================================
// vercel.ts — Entri Vercel Function (dibundel esbuild jadi satu file oleh scripts/vercel-build.js → cold start cepat)
// ================================================================
// Aplikasi dirakit sekali per instance (mulai saat file dimuat), request ditahan sampai siap lalu diteruskan ke Fastify.
// Gagal rakit → 503 + dicoba lagi pada request berikutnya.
// ================================================================
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { createApp } from './create-app';

let booting: Promise<Server> | null = null;
const boot = () =>
  (booting ??= createApp().then(
    (app) => app.getHttpServer() as Server,
    (e: unknown) => {
      booting = null;
      console.error('rod_game API gagal start:', e);
      throw e;
    },
  ));
void boot().catch(() => undefined);

export default function handler(req: IncomingMessage, res: ServerResponse) {
  boot().then(
    (server) => server.emit('request', req, res),
    () => {
      res.writeHead(503, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ success: false, statusCode: 503, message: 'API gagal start — lihat Runtime Logs Vercel' }));
    },
  );
}
