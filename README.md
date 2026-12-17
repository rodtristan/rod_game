# rod_game

Portal game internal: Juragan Nusantara (papan bisnis 3D), Ludo, Ular Tangga, Empat Sejajar, XOX (multiplayer real-time antar perangkat + bot), Mahjong Solitaire dan Warung Sibuk (solo, papan skor). Dashboard pengguna, role, dan menu (sidebar dari DB).

| Folder | Isi |
| --- | --- |
| `api/` | NestJS 12 + Fastify + Drizzle (Postgres; lokal PGlite). Mesin game server-authoritative di `src/modules/games/engines`. |
| `docs/` | [HANDOVER.md](docs/HANDOVER.md): dokumen serah terima lengkap (arsitektur, deploy, fitur, batasan). |
| `web/` | Next.js 16 (semua halaman statis) + Tailwind 4. three.js hanya dimuat di halaman Juragan Nusantara; board lain memakai CSS 3D. |

## Jalankan lokal

```bash
cd api && npm ci && npm run db:setup && npm run start:dev   # http://localhost:4000, DB PGlite di api/.pglite
cd web && npm ci && npm run dev                              # http://localhost:3005
```

Login awal: `admin` / `admin12345` (ubah lewat `SEED_ADMIN_*` sebelum deploy). Pengguna lain dibuat di **Pengaturan → Pengguna**.

## Deploy ke Vercel (2 project, region sama dengan DB, mis. `sin1`)

1. **API**: Root Directory `api`. Env: `DATABASE_URL` (pooler Postgres, mis. Supabase port 6543), `MIGRATE_DATABASE_URL` (koneksi langsung, untuk migrasi saat build), `JWT_SECRET` (≥32 karakter acak), `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`. Build membundel API jadi satu fungsi (`scripts/vercel-build.js`) lalu menjalankan migrasi + seed.
2. **Web**: Root Directory `web`. Env: `API_URL` = URL project API (tanpa `/api/v1`). Browser memanggil `/api/gw/*` yang di-rewrite edge Vercel ke API, sehingga cookie sesi tetap first-party.

Real-time memakai long-poll (`GET /games/rooms/:id?v=N&wait=1`, maks. 25 detik), jadi tidak perlu WebSocket atau layanan tambahan.

## Perintah berguna

- `api`: `npm test` (simulasi bot-vs-bot semua game), `npm run typecheck`, `npm run db:generate` (setelah ubah schema)
- `web`: `npm run icons` (bangun ulang registri ikon setelah memakai ikon lucide baru), `npm run lint`, `npm run build`

## Aplikasi Android & iOS (folder `mobile/`, Capacitor)

App HP = WebView native yang membuka web rod_game yang sudah di-deploy, jadi semua game, login, dan room online sama persis dengan web, dan setiap update web langsung tampil di app tanpa rilis ulang.

```bash
cd mobile && npm install
# Android (butuh Android Studio + JDK 21)
APP_URL=https://<domain-web-rod_game> npm run android     # buka Android Studio → Build → Generate Signed Bundle (.aab) untuk Play Store
# iOS (butuh Mac + Xcode)
APP_URL=https://<domain-web-rod_game> npm run ios         # Xcode → Product → Archive → upload ke App Store Connect
```

- Ganti `appId` di `mobile/capacitor.config.ts` sebelum rilis pertama (tidak bisa diubah setelah terbit).
- Ikon & splash: taruh `mobile/assets/icon.png` (1024×1024) lalu `npx @capacitor/assets generate`.
- Akun toko: Google Play Console ($25 sekali), Apple Developer Program ($99/tahun). Apple bisa menolak app yang hanya "membungkus situs web" (Guideline 4.2), jadi tunjukkan bahwa app berisi permainan interaktif lengkap.
- Opsional, verifikasi penuh sertifikat database: isi env API `DATABASE_CA` dengan sertifikat CA Supabase (PEM).
