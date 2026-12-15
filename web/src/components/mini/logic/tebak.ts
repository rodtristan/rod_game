// ================================================================
// tebak.ts — Mesin Tebak Kata (Indonesia & Inggris). Tanpa tampilan, diuji di api/test/mini.spec.ts.
// ================================================================
export type Res = 'hijau' | 'kuning' | 'abu';
export const TRIES = 6;

/** Penilaian dua tahap: hijau dulu, lalu kuning dari kiri ke kanan selama jatah huruf masih ada. */
export function nilai(tebakan: string, jawaban: string): Res[] {
  const n = jawaban.length;
  const hasil: Res[] = Array(n).fill('abu');
  const sisa: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    if (tebakan[i] === jawaban[i]) hasil[i] = 'hijau';
    else sisa[jawaban[i]] = (sisa[jawaban[i]] || 0) + 1;
  }
  for (let i = 0; i < n; i++) {
    if (hasil[i] !== 'hijau' && sisa[tebakan[i]] > 0) {
      hasil[i] = 'kuning';
      sisa[tebakan[i]]--;
    }
  }
  return hasil;
}

export interface Lang {
  code: 'id' | 'en';
  name: string;
  msg: { short: string; notFound: string; tried: string; wins: string[]; lose: (w: string) => string; pos: (i: number, c: string) => string; contain: (c: string, n: number) => string };
}
const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
export const LANGS: Record<'id' | 'en', Lang> = {
  id: {
    code: 'id',
    name: 'Tebak Kata',
    msg: {
      short: 'Huruf kurang',
      notFound: 'Kata tidak ditemukan',
      tried: 'Kata sudah dicoba',
      wins: ['Ajaib!', 'Luar biasa!', 'Hebat!', 'Bagus!', 'Lumayan!', 'Nyaris!'],
      lose: (w) => `Jawabannya: ${w}`,
      pos: (i, c) => `Huruf ke-${i} harus ${c}`,
      contain: (c, n) => (n > 1 ? `Tebakan harus memuat ${n} huruf ${c}` : `Tebakan harus memuat ${c}`),
    },
  },
  en: {
    code: 'en',
    name: 'Tebak Kata English',
    msg: {
      short: 'Not enough letters',
      notFound: 'Word not found',
      tried: 'Already tried',
      wins: ['Unreal!', 'Brilliant!', 'Superb!', 'Nice!', 'Got it!', 'Close one!'],
      lose: (w) => `The word was: ${w}`,
      pos: (i, c) => `${ord(i)} letter must be ${c}`,
      contain: (c, n) => (n > 1 ? `Guess must contain ${n} ${c}s` : `Guess must contain ${c}`),
    },
  },
};

/**
 * Mode sulit: huruf hijau wajib di posisi sama, huruf kuning wajib dipakai lagi, jumlah huruf terungkap ikut dihitung.
 * Hijau diperiksa lebih dulu; kembalikan satu pesan atau null bila sah.
 */
export function hardError(guess: string, past: { guess: string; res: Res[] }[], lang: Lang): string | null {
  for (const p of past)
    for (let i = 0; i < guess.length; i++) if (p.res[i] === 'hijau' && guess[i] !== p.guess[i]) return lang.msg.pos(i + 1, p.guess[i].toUpperCase());
  const need: Record<string, number> = {};
  for (const p of past) {
    const c: Record<string, number> = {};
    p.res.forEach((r, i) => r !== 'abu' && (c[p.guess[i]] = (c[p.guess[i]] ?? 0) + 1));
    for (const [k, v] of Object.entries(c)) need[k] = Math.max(need[k] ?? 0, v);
  }
  for (const [k, v] of Object.entries(need)) if ([...guess].filter((x) => x === k).length < v) return lang.msg.contain(k.toUpperCase(), v);
  return null;
}

// ── kata harian ───────────────────────────────────────────────────────
export const LAUNCH = '2026-12-15'; // edisi #1
const ymd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
/** Tanggal kalender (YYYY-MM-DD) di zona tertentu; tanpa zona = waktu lokal pemain. */
export function calendarDate(at: Date, timeZone?: string): string {
  if (timeZone) return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
}
/** Nomor edisi = selisih hari kalender dari peluncuran + 1 (dihitung dari tanggal, bukan milidetik → aman saat DST). */
export const edition = (at: Date, timeZone?: string) => Math.round((ymd(calendarDate(at, timeZone)) - ymd(LAUNCH)) / 864e5) + 1;
export const wordOf = (n: number, list: readonly string[]) => list[(((n - 1) % list.length) + list.length) % list.length];
/** Milidetik sampai pergantian kata berikutnya. */
export function msToNext(at: Date, timeZone?: string): number {
  const today = edition(at, timeZone);
  let lo = at.getTime();
  let hi = lo + 26 * 3600e3;
  while (hi - lo > 1000) {
    const mid = (lo + hi) / 2;
    if (edition(new Date(mid), timeZone) > today) hi = mid;
    else lo = mid;
  }
  return hi - at.getTime();
}

// ── statistik ─────────────────────────────────────────────────────────
export interface Stats {
  main: number;
  menang: number;
  rentetan: number;
  terpanjang: number;
  sebaran: number[];
  edisiTerakhir: number;
}
export const emptyStats = (): Stats => ({ main: 0, menang: 0, rentetan: 0, terpanjang: 0, sebaran: [0, 0, 0, 0, 0, 0], edisiTerakhir: 0 });
/** Catat hasil satu edisi harian (sekali per edisi). Rentetan bertambah hanya jika menang di hari berurutan. */
export function record(s: Stats, edisi: number, won: boolean, tries: number): Stats {
  if (edisi <= s.edisiTerakhir) return s;
  const rentetan = won ? (s.edisiTerakhir === edisi - 1 ? s.rentetan : 0) + 1 : 0;
  const sebaran = [...s.sebaran];
  if (won) sebaran[tries - 1]++;
  return { main: s.main + 1, menang: s.menang + (won ? 1 : 0), rentetan, terpanjang: Math.max(s.terpanjang, rentetan), sebaran, edisiTerakhir: edisi };
}
/** Rentetan yang ditampilkan: putus jika ada hari yang terlewat. */
export const currentStreak = (s: Stats, today: number) => (s.edisiTerakhir >= today - 1 ? s.rentetan : 0);

/** Teks bagikan tanpa huruf: "Nama 123 4/6*" + kotak emoji. */
export function shareText(name: string, edisi: number | string, rows: Res[][], won: boolean, hard: boolean, colorblind = false): string {
  const em = colorblind ? { hijau: '🟧', kuning: '🟦', abu: '⬛' } : { hijau: '🟩', kuning: '🟨', abu: '⬛' };
  return `${name} ${edisi} ${won ? rows.length : 'X'}/${TRIES}${hard ? '*' : ''}\n\n${rows.map((r) => r.map((x) => em[x]).join('')).join('\n')}`;
}

/** Warna tombol keyboard: hasil terbaik huruf itu (hijau > kuning > abu), tidak pernah turun. */
export function keyColors(rows: { guess: string; res: Res[] }[]): Record<string, Res> {
  const rank = { abu: 0, kuning: 1, hijau: 2 };
  const out: Record<string, Res> = {};
  for (const r of rows) r.res.forEach((x, i) => (!out[r.guess[i]] || rank[x] > rank[out[r.guess[i]]]) && (out[r.guess[i]] = x));
  return out;
}
