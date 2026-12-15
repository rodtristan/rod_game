// ================================================================
// kuis.ts — Aturan Kuis Pintar: 10 soal, 4 pilihan, 15 detik. Jawaban benar dilacak dari teks, bukan posisi.
// ================================================================
import type { Soal, Tingkat } from '../data/kuis';

export const CONFIG = { count: 10, seconds: 15, extra: 10, streakFrom: 3, streakBonus: 100 };

const shuffle = <T>(a: readonly T[], rnd: () => number): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

/** Benar: 500 + 500 × sisa/total, dibulatkan, maks 1.000 (tambah waktu tidak melewati batas). Salah / habis: 0. */
export const points = (left: number, total: number = CONFIG.seconds) => Math.min(1000, Math.round(500 + 500 * (Math.max(0, left) / total)));
/** Bonus beruntun +100 mulai jawaban benar ke-3 berturut-turut. */
export const streakBonus = (streak: number) => (streak >= CONFIG.streakFrom ? CONFIG.streakBonus : 0);

/**
 * Pilih soal: kategori ('Semua' = semua), tingkat ('campur' = semua), tanpa yang sudah dipakai di permainan ini (`exclude`),
 * utamakan yang belum pernah muncul (`seen`). Bila tingkat itu kurang, tambah dari tingkat lain di kategori sama.
 */
export function pick(pool: readonly Soal[], kategori: string, tingkat: Tingkat | 'campur', n: number, seen: ReadonlySet<string>, exclude: ReadonlySet<string> = new Set(), rnd: () => number = Math.random): Soal[] {
  const inCat = pool.filter((q) => (kategori === 'Semua' || q.kategori === kategori) && !exclude.has(q.id));
  const rank = (q: Soal) => (tingkat === 'campur' || q.tingkat === tingkat ? 0 : 2) + (seen.has(q.id) ? 1 : 0);
  return shuffle(inCat, rnd)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, n);
}

/** Acak urutan pilihan (Fisher-Yates). */
export const options = (q: Soal, rnd: () => number = Math.random) => shuffle([q.benar, ...q.salah], rnd);
/** 50:50 — buang dua pilihan salah. */
export const fifty = (opts: readonly string[], q: Soal, rnd: () => number = Math.random) => {
  const drop = new Set(shuffle(q.salah, rnd).slice(0, 2));
  return opts.filter((o) => !drop.has(o));
};
