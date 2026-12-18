# rod_game: dokumen serah terima (handover)

Kondisi per 17 Desember 2026. Dokumen ini untuk developer yang akan melanjutkan proyek. Isinya: apa yang ada, cara menjalankan dan men-deploy, bagian kode yang penting, serta hal yang belum selesai.

---

## 1. Gambaran singkat

rod_game adalah portal game berbasis web. Setiap pengguna punya akun, dan admin mengatur role serta menu. Game yang tersedia:

| Jenis | Game | Di mana logikanya |
| --- | --- | --- |
| Multipemain real-time + bot (room) | Juragan Nusantara (papan bisnis), Ludo, Ular Tangga, Poker Texas, Kartu Kilat, Mahjong 13 Ubin, Catur, Empat Sejajar, XOX | Server: `api/src/modules/games/engines/*.ts` |
| Solo dengan papan skor | Mahjong Solitaire, Warung Sibuk | Browser: `web/src/components/games/` |
| 15 mini game (solo / lawan komputer) | XOX Duel, Kartu Memori, Roda Undian, Ular Rakus, Kepak Jalak, Komodo Lari, Kuis Pintar, Uji Ketik, Pecah Bata, Tebak Kata (ID/EN), Sudoku, Tukar Permata, Tembak Gelembung, Biliar 8 | Browser: `web/src/components/mini/` (+ `logic/`) |

Spesifikasi ke-15 mini game ada di `Spesifikasi_15_Mini_Game.md` di root repo. File itu milik pemilik proyek dan sengaja tidak di-commit.

Semua nama, gambar dan efek dibuat sendiri. Jangan menyalin aset, nama atau tampilan game bermerek, misalnya Monopoly®, LINE Let's Get Rich atau 8 Ball Pool. Mekanisme yang umum di satu genre boleh dipakai.

## 2. Struktur repo

| Folder | Isi |
| --- | --- |
| `api/` | NestJS 12 + Fastify + Drizzle ORM. Postgres untuk produksi, PGlite (Postgres di dalam proses) untuk lokal dan tes. |
| `web/` | Next.js 16.4 (semua halaman statis), React 19, Tailwind 4. three.js hanya dimuat di Juragan Nusantara mode 3D. |
| `mobile/` | Capacitor 9: aplikasi Android/iOS berupa WebView yang membuka web yang sudah di-deploy. |
| `docs/` | Dokumen ini. |

> `web/AGENTS.md`: Next 16 berbeda dari versi lama. Baca panduan di `web/node_modules/next/dist/docs/` sebelum mengubah routing atau konfigurasi.

## 3. Menjalankan secara lokal

```bash
cd api && npm ci && npm run db:setup && npm run start:dev   # http://localhost:4000  (DB PGlite di api/.pglite)
cd web && npm ci && npm run dev                              # http://localhost:3005
```

- Login awal: `admin` / `admin12345`. Nilainya berasal dari `SEED_ADMIN_*` dan wajib diganti sebelum deploy.
- Perintah `npm run db:setup` menjalankan migrasi lalu seed (role, menu, admin).

### Variabel lingkungan

| Tempat | Nama | Keterangan |
| --- | --- | --- |
| api | `DATABASE_URL` | Koneksi pooler Postgres, misalnya Supabase port 6543. Kosong = PGlite lokal. |
| api | `MIGRATE_DATABASE_URL` | Koneksi langsung untuk migrasi saat build. |
| api | `JWT_SECRET` | Minimal 32 karakter acak. **Jangan pernah di-commit.** |
| api | `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD` | Akun super admin awal. |
| api | `DATABASE_CA` (opsional) | Sertifikat CA (PEM) untuk verifikasi TLS database secara penuh. |
| api | `DB_POOL_MAX`, `PORT` (opsional) | Ukuran pool koneksi dan port lokal. |
| web | `API_URL` | URL project API, tanpa `/api/v1`. |
| mobile | `APP_URL` | URL https web yang dibuka oleh aplikasi. |

> `api/.env.example` di mesin pemilik berisi `JWT_SECRET` sungguhan yang belum di-commit. Jangan ikut meng-commit file itu.

## 4. Deploy (Vercel, auto-deploy dari `main`)

- **Dua project Vercel**, dua-duanya di region `sin1`, sama dengan database:
  1. **API**: Root Directory `api`. Build `npm run vercel-build` (`api/scripts/vercel-build.js`) membundel API menjadi satu fungsi, lalu menjalankan **migrasi + seed** secara otomatis.
  2. **Web**: Root Directory `web`. Browser memanggil `/api/gw/*`, lalu edge Vercel me-rewrite ke API. Dengan begitu cookie sesi tetap first-party.
- **Cara deploy**: push ke `main` di `github.com/rodtristan/rod_game` sebagai akun **rodtristan**. Vercel langsung membangun kedua project.
- **Migrasi baru**: ubah `api/src/database/schema.ts`, lalu `cd api && npm run db:generate`, lalu commit folder `api/drizzle/`. Migrasi diterapkan saat deploy berikutnya.

## 5. Arsitektur API

- **Modul**: `auth` (login, daftar, sesi JWT di cookie), `admin`, `users`, `roles`, `menus`, `games`.
- **Hak akses**:
  - Setiap game adalah sebuah menu. User hanya bisa memainkan game yang menunya ia miliki lewat role.
  - Super admin dan role `IsAdmin` mendapat semua menu.
  - Ada aturan anti naik pangkat di `admin.ts` (`rolesWithin`, `menusWithin`, `userWithin`, `adminOnly`): pengelola tidak bisa memberi hak yang tidak ia punya.
- **Batas laju**: tabel `Auth.RateLimits` (`api/src/common/rate-limit.ts`). Dipakai untuk:
  - login: 10 per 15 menit per IP+user, dan 50 per IP;
  - daftar akun: 5 per jam;
  - membuat room: 30 per 10 menit;
  - kirim skor: 1 per 5 detik per game.
- **Skor solo**:
  - `SCORE_CAP` di `api/src/modules/games/games.ts` menolak skor yang mustahil.
  - Ukuran meta skor dibatasi 1000 karakter. Aksi room dan pengaturan dibatasi 2000.

### Mesin game room (server-authoritative)

Kontrak ada di `api/src/modules/games/engines/types.ts`:

```ts
Engine { code, name, settings(input), init(seats, settings), act(state, seat, action), bot(state, seats), result(state), resign(state, seat), view?(state, seat), meta? }
```

- Semua aturan dijalankan di server. Klien hanya mengirim aksi (`POST /games/rooms/:id/action`), dan pesan `fail()` sampai ke pengguna sebagai toast.
- **Real-time** memakai long-poll `GET /games/rooms/:id?v=N&wait=1`, maksimal 25 detik. Tidak ada WebSocket.
- **Bot** dijalankan oleh request long-poll yang sedang menunggu (`nextBot` / `botStep` di `games.ts`):
  - satu langkah setiap kira-kira 0,8 detik, tanpa worker atau cron;
  - manusia yang diam 5 menit ditandai `auto` dan kursinya dimainkan bot sampai ia bertindak lagi;
  - `bot()` boleh mengembalikan aksi "sistem" untuk kursi manusia. Contohnya bendera waktu habis di catur.
- **Tingkat bot**: 1–5 (Mudah sampai Ekstrem) lewat `levelOf()` dan `blunder()`.

## 6. Arsitektur web

- **Halaman room**: `web/src/app/(in)/(play)/play/room.tsx`. Halaman ini memuat board per game (`web/src/components/games/*-board.tsx`) yang menerima `{ view, act }`.
- **Komponen bersama** di `web/src/components/games/common.tsx`:
  - `Dice` (dadu CSS 3D), `Players`, `Log`, `TurnBanner`;
  - `beep` (nada WebAudio);
  - `Board3D` (papan miring yang bisa diputar);
  - `useFullscreen` / `FullscreenButton`. Di HP, layar penuh mengunci orientasi ke landscape (Android). Di iOS, yang tidak mendukung penguncian, muncul petunjuk "putar HP".
- **Panduan cara main**: `web/src/components/games/guide.tsx`. Setiap game punya entri di sini, dan panduan terbuka otomatis saat game pertama kali dimainkan.
- **Ikon**: gunakan ikon yang sudah ada di `web/src/components/ui/icons.generated.ts`. Untuk ikon lucide baru, jalankan `npm run icons`.
- **Aturan lint React** yang sering bikin gagal: jangan memanggil setState secara sinkron di dalam effect, jangan membaca `ref` saat render, dan jangan memanggil `Date.now()` saat render.

## 7. Fitur per game yang baru dikerjakan

### Catur (`engines/catur.ts`, `catur-board.tsx`)

- **Aturan**: aturan FIDE lengkap (rokade, en passant, promosi, pat, remis tiga kali, aturan 50 langkah, materi tidak cukup), tawaran remis, bot negamax 5 tingkat.
- **Jam catur** (pengaturan room):
  - waktu dasar 1/3/5/10/15/30 menit, ditambah 0/2/5/10 detik per langkah;
  - waktu habis berarti kalah, kecuali lawan tidak punya materi untuk skakmat (hasilnya remis);
  - bendera waktu dijatuhkan oleh server lewat `bot()`.
- **Mode turnamen**:
  - seri 1/3/5/7 game, warna bertukar setiap game;
  - menang bernilai 1, remis ½. Skor disimpan ×2 di `match.score`;
  - seri berhenti begitu skor tidak lagi terkejar;
  - "Game berikutnya" ditekan manusia (aksi `next`). Bot-vs-bot lanjut sendiri;
  - menyerah berarti kalah di seluruh seri.
- **Konvensi state**:
  - `players`, `turn`, `winner`, `captured` dan `offer` memakai **warna** (0 Putih / 1 Hitam);
  - `white` adalah kursi pemegang Putih;
  - `result().winner` memakai **kursi**.
- **Animasi**:
  - bidak meluncur melengkung, kuda melompat, benteng ikut bergerak saat rokade;
  - ada 6 animasi makan (tendang, tebas pedang, timpa tembus papan, dilahap, petir, diluncurkan);
  - animasi dipilih dari nomor langkah, jadi semua pemain melihat animasi yang sama;
  - keyframe ada di `web/src/app/globals.css` (`chess-*`, `cap-*`) dan mematuhi `prefers-reduced-motion`.

### Juragan Nusantara (`engines/monopoly.ts`, `web/src/components/games/monopoly/`)

- **Aturan lengkap**: beli/lelang, sewa, rumah & hotel (dibangun merata), gadai, kartu, penjara, tukar aset, utang/bangkrut, jackpot parkir, batas putaran, mata uang USD/IDR.
- **Tampilan**: tombol tampilan berganti 3D (three.js, `scene.ts`) → 2D (kisi CSS) → Isometrik (papan belah ketupat dengan pion berdiri, `board-2d.tsx`).
- **Tema peta**:
  - pengaturan room `map`: `klasik | es | hutan | kota | hujan`;
  - partikel cuaca digambar di kanvas di atas papan (`fx.tsx` → `FxCanvas`), ditambah warna papan dan siluet kota.
- **Skin dadu per pemain**:
  - aksi `dice { skin }`, disimpan di `players[seat].dice`;
  - pilihan ini juga disimpan di localStorage perangkat dan dikirim otomatis saat masuk room;
  - skin yang ada: `klasik`, `sakura` (pusaran kelopak + 4 pilar cahaya pink), `berlian` (percikan berlian saat mendarat), dan `kupu` (Kupu Sakura);
  - `kupu` **eksklusif super admin**: dicek di `games.ts` (`action`) dan diuji di `api/test/security-db.spec.ts`.
- **Efek skin 3D** (`skinfx3d.ts`): efek berupa objek three.js di dunia dadu yang sama, jadi ikut kamera papan, kena cahaya, dan berbayang:
  - sakura: kelopak 3D melengkung (instanced, tekstur urat) tersapu dari papan ke pusaran (vorteks Rankine), pita angin, lalu terlempar dan melayang turun bergoyang; 4 pilar cahaya volumetrik (shader) di sudut papan dengan lampu titik pink yang menyinari dadu, kilau dan gelombang di tanah;
  - berlian: batu potongan brilian berfaset (pantulan studio + iridesen) terpercik saat dadu membentur dan mendarat, memantul di papan, kilau bintang;
  - kupu: sakura + pilar + kupu-kupu 3D (sayap berengsel mengepak, mengorbit papan, jejak kilau) + percikan kristal pink saat mendarat;
  - cahaya memakai blending khusus (warna ditambah, alpha kanvas tetap). Blending additive bawaan three.js membuat blok hitam di kanvas transparan;
  - lampu kilat memakai kumpulan tetap, karena menambah lampu di tengah efek memicu kompilasi ulang shader;
  - efek kanvas 2D lama (`FxCanvas`) kini hanya untuk cuaca tema peta dan cadangan tanpa WebGL;
  - cek visual tanpa browser: transpile `dice3d.ts`, `dice-physics.ts` dan `skinfx3d.ts` dengan `tsc`, sajikan bersama `node_modules/three` lewat importmap, ganti `requestAnimationFrame` dengan waktu palsu, lalu ambil screenshot dengan Chrome headless (`--use-angle=swiftshader --enable-unsafe-swiftshader --virtual-time-budget=60000`).
- **Lemparan dadu** (`dice-physics.ts` + `dice3d.ts`):
  - dua dadu 3D (three.js, lapisan transparan) dijatuhkan ke tengah papan dengan fisika benda tegar: pantul, gesek, saling senggol, lalu diam (±1,5–2,6 detik). Hasil tetap dari server: mesh dadu diputar 90°/180° agar muka atas = angka server (diuji di `api/test/mini.spec.ts`);
  - mode 3D: lapisan dadu menyalin kamera papan (`BoardScene.camera`) tiap frame dan memakai arah matahari yang sama, jadi dadu berdiri & berbayang di papan. Mode 2D/iso memakai kamera tetap sesuai sudut papan CSS. `scene.ts` tidak lagi punya dadu sendiri;
  - bentuk kubus terpotong bola (muka cakram, tepi bevel halus), mata dadu cekung (bump map), bingkai logam (sakura, kupu), clearcoat, bayangan kontak. Desain dadu buatan sendiri, bukan salinan dadu game lain;
  - angka hasil tampil di koin logam + pita "DOUBLE!";
  - lintasan 60 fps diinterpolasi tiap frame layar, jadi halus di layar 60/90/120 Hz. Tanpa WebGL kembali ke dadu CSS lama;
  - bunyi kocok dan pantulan dibuat dengan WebAudio, tanpa file audio. Bunyi pantulan mengikuti benturan fisika;
  - angka diucapkan, misalnya "Double dua belas!!", lewat `speechSynthesis` (id-ID bila tersedia). Tombol 🔊 mematikannya.
- **Aksi**: semua aksi ada di pop-up di papan (bisa diciutkan, terbuka sendiri saat giliranmu). Panel samping hanya berisi pemain, Asetku dan Log.

Semua efek berjalan di browser. Server hanya menyimpan nama skin dan tema, jadi beban server tidak bertambah.

### Biliar 8 (`mini/logic/biliar.ts`)

Fisika berbasis gesek:
- bola meluncur lalu menggelinding;
- efek follow/draw/english;
- bantalan dan rahang lubang berupa segmen;
- bot membidik ke titik jatuh lubang.

Tes ada di `api/test/mini.spec.ts`.

## 8. Tes & pemeriksaan

```bash
cd api && npm test            # vitest: 7 file, 112 tes (aturan semua engine, bot-vs-bot, keamanan dengan PGlite)
cd api && npm run typecheck
cd web && npx tsc --noEmit -p . && npm run lint && npm run build
```

- Di Windows, jalankan vitest dari PowerShell dengan huruf drive besar (`E:\...`). Dari Git Bash, vitest gagal karena perbedaan path.
- `api/tsconfig.json` memakai `rootDir ".."` supaya tes bisa mengimpor logika dari `web/`. Build produksi memakai `tsconfig.build.json`.

## 9. Aplikasi HP (`mobile/`)

- Aplikasi ini membungkus web dengan Capacitor. Setiap update web langsung tampil di aplikasi tanpa rilis ulang.
- **Android**: `APP_URL=https://<domain> npm run android`, lalu buka Android Studio dan buat signed bundle (.aab).
- **iOS**: folder `ios/` sudah dibuat, tetapi `npx cap sync ios` **harus dijalankan di Mac** karena symlink gagal di Windows. Setelah itu gunakan Xcode → Archive.
- Ganti `appId` (`com.rodgame.app`) sebelum rilis pertama. Detail lain ada di `README.md`.

## 10. Batasan & risiko yang diketahui

| Area | Kondisi | Saran |
| --- | --- | --- |
| Skor mini game | Dihitung di browser, jadi masih bisa dipalsukan selama di bawah `SCORE_CAP`. | Validasi ulang di server per game, misalnya replay input, bila papan skor jadi penting. |
| Sesi | Logout tidak mencabut token JWT, karena token berlaku sampai kedaluwarsa. | Tambahkan daftar token yang dicabut atau versi sesi di tabel user. |
| Rate limit per IP | Di Vercel, IP bisa terbaca sebagai IP proxy. | Pastikan header `x-forwarded-for` atau `x-real-ip` yang dipakai sudah benar. |
| CSP | Belum ada `script-src` yang ketat. | Tambahkan CSP dengan nonce di `web/next.config.ts`. |
| Suara angka dadu | Bergantung pada suara bawaan perangkat. Bila tidak ada suara bahasa Indonesia, kalimat Indonesia dibaca dengan suara default. | Bila perlu suara yang seragam, rekam atau buat file MP3 per angka lalu putar dengan `Audio`. |
| Kunci landscape | Hanya berjalan di Android/Chrome. iOS Safari tidak mendukung. | Di iOS sudah ada petunjuk putar HP. |
| Isometrik | Rumah & hotel masih digambar datar di pita warna, belum berupa bangunan 3D yang berdiri. | Tambahkan bangunan berdiri seperti pion bila diinginkan. |
| Jam catur | Waktu dihitung dari jam server. Sisa waktu di layar adalah perkiraan, dengan selisih maksimal kira-kira 0,5 detik. | Server yang menentukan hasilnya, jadi aman. |
| iOS build | Belum pernah di-build. | Jalankan `npx cap sync ios` di Mac. |

## 11. Konvensi kerja

- Commit langsung ke `main` sebagai **Rodrick Tristan / rodtristan**. Push memicu deploy Vercel.
- Jangan commit `.env`, `api/.env.example` yang berisi rahasia asli, atau `Spesifikasi_15_Mini_Game.md`.
- Jangan menjalankan migrasi atau seed ke database dev atau produksi milik orang lain secara manual. Deploy sudah menjalankannya.
- Teks antarmuka dan komentar kode memakai bahasa Indonesia.
- Setiap aturan game baru wajib punya tes di `api/test/`. Bila menambah game, tambahkan juga entri di `guide.tsx`.
