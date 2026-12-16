// ================================================================
// create-app.ts — Perakitan NestJS + Fastify (tanpa listen): dipakai main.ts (server lokal) dan vercel.ts (Vercel Function)
// ================================================================
//   Prefix /api/v1 · envelope { success, data } · pesan validasi Bahasa Indonesia · header keamanan dasar
//   GET /api/v1/health untuk cek hidup. CORS tidak dipasang: web memanggil API lewat rewrite (origin sama).
// ================================================================
import 'reflect-metadata';
import { BadRequestException, type CallHandler, type ExecutionContext, type NestInterceptor, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { map } from 'rxjs';
import { AppModule } from './app-module';
import { API_PREFIX, jwtSecret } from './config/env';

class Envelope implements NestInterceptor {
  intercept(_: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(map((data: unknown) => ({ success: true, data })));
  }
}

export async function createApp(): Promise<NestFastifyApplication> {
  jwtSecret(); // gagal cepat bila JWT_SECRET kosong di production
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ trustProxy: true, bodyLimit: 1024 * 1024, routerOptions: { ignoreTrailingSlash: true } }),
    { bodyParser: false, logger: process.env.NODE_ENV === 'production' ? ['error', 'warn'] : ['error', 'warn', 'log'] },
  );
  app.setGlobalPrefix(API_PREFIX);
  const fastify = app.getHttpAdapter().getInstance();
  // body JSON kosong (POST tanpa isi) = tanpa body; isi tetap diparse parser bawaan (anti prototype poisoning)
  const defaultJson = fastify.getDefaultJsonParser('error', 'error');
  fastify.removeContentTypeParser('application/json');
  fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    if (typeof body === 'string' && body.trim() === '') return done(null, undefined);
    void defaultJson(req, body.toString(), done);
  });
  fastify.addHook('onSend', async (_req, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'DENY');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('strict-transport-security', 'max-age=63072000; includeSubDomains');
    reply.header('cross-origin-resource-policy', 'same-origin');
    if (!reply.hasHeader('cache-control')) reply.header('cache-control', 'private, no-store');
  });
  fastify.get(`/${API_PREFIX}/health`, async () => ({ success: true, data: { ok: true, at: new Date().toISOString() } }));
  fastify.get('/', async () => ({ name: 'rod_game API', docs: `/${API_PREFIX}/health` }));
  app.useGlobalInterceptors(new Envelope());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) =>
        new BadRequestException(errors.map((e) => Object.values(e.constraints ?? {})[0] ?? `Isian ${e.property} tidak valid`).join('; ') || 'Data tidak valid'),
    }),
  );
  await app.init();
  await fastify.ready();
  return app;
}
