// Server lokal / VPS: `npm run start:dev` (port dari PORT, bawaan 4000). Vercel memakai vercel.ts.
try {
  process.loadEnvFile();
} catch {
  /* tanpa .env: pakai environment proses */
}

async function bootstrap() {
  const { createApp } = await import('./create-app');
  const app = await createApp();
  const port = Number(process.env.PORT || 4000);
  await app.listen(port, '0.0.0.0');
  console.log(`🎮 rod_game API siap di http://localhost:${port}/api/v1`);
}
void bootstrap();
