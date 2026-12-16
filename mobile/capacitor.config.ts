// ================================================================
// capacitor.config.ts — Aplikasi Android & iOS rod_game: WebView native yang membuka web rod_game yang sudah di-deploy.
// ================================================================
//   APP_URL=https://<domain-web-rod_game> npx cap sync   ← wajib saat sync/build (tanpa garis miring di akhir)
// Semua game, login, dan room online memakai server yang sama dengan web → pembaruan web langsung tampil di app tanpa
// rilis ulang ke Play Store / App Store. Tanpa internet → halaman www/index.html (coba lagi).
// ================================================================
import type { CapacitorConfig } from '@capacitor/cli';

const url = (process.env.APP_URL ?? '').replace(/\/+$/, '');
if (!/^https:\/\/[^/]+$/.test(url)) throw new Error('Isi APP_URL dengan alamat https web rod_game, mis. APP_URL=https://rodgame.example.com npx cap sync');

const config: CapacitorConfig = {
  appId: 'com.rodgame.app', // ganti dengan ID milikmu sebelum rilis pertama (tidak bisa diubah setelah terbit)
  appName: 'rod_game',
  webDir: 'www',
  server: {
    url,
    // hanya domain rod_game yang dibuka di dalam app; tautan lain dibuka di browser sistem
    allowNavigation: [new URL(url).host],
    errorPath: 'index.html',
  },
  android: { allowMixedContent: false, webContentsDebuggingEnabled: false },
  ios: { contentInset: 'never' },
};

export default config;
