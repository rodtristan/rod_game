// ================================================================
// ketik.ts — Aturan Uji Ketik. Masukan = isi kolom ketik per kata (cocok untuk keyboard fisik maupun layar HP).
// ================================================================
export const MAX_EXTRA = 10;
const PUNCT = [',', '.', '?', '!', ';', ':'];

/** Ambil kata acak; kata yang sama tidak muncul berurutan. Opsi tanda baca & angka. */
export function genWords(list: readonly string[], n: number, opt: { punct?: boolean; nums?: boolean } = {}, rnd: () => number = Math.random, prev = ''): string[] {
  const out: string[] = [];
  let last = prev;
  while (out.length < n) {
    let w = list[Math.floor(rnd() * list.length)];
    if (opt.nums && rnd() < 0.12) w = String(Math.floor(rnd() * 1000));
    if (opt.punct && rnd() < 0.25) {
      if (rnd() < 0.5) w = w[0].toUpperCase() + w.slice(1);
      w += PUNCT[Math.floor(rnd() * PUNCT.length)];
    }
    if (w === last) continue;
    out.push(w);
    last = w;
  }
  return out;
}

export interface Ketik {
  words: string[];
  typed: string[]; // isi tiap kata yang sudah/sedang diketik
  idx: number;
  keys: number; // semua penekanan tombol (termasuk spasi)
  good: number; // penekanan benar
  done: boolean;
}
export const newKetik = (words: string[]): Ketik => ({ words, typed: [''], idx: 0, keys: 0, good: 0, done: false });

/**
 * Kolom ketik berubah menjadi `v` (isi kata aktif). Huruf baru dinilai satu per satu; spasi mengakhiri kata
 * (spasi di awal kata diabaikan); huruf kelebihan maks 10. `wordsMode` = tes selesai setelah kata terakhir.
 */
export function input(s: Ketik, v: string, wordsMode: boolean): Ketik {
  if (s.done) return s;
  const target = s.words[s.idx];
  const old = s.typed[s.idx];
  const space = v.endsWith(' ');
  let cur = (space ? v.slice(0, -1) : v).replace(/ /g, '');
  if (cur.length > target.length + MAX_EXTRA) cur = cur.slice(0, target.length + MAX_EXTRA);
  let { keys, good } = s;
  // huruf yang ditambahkan (bukan penghapusan) dihitung sebagai penekanan
  const common = cur.startsWith(old) ? old.length : 0;
  for (let k = common; k < cur.length; k++) {
    keys++;
    if (cur[k] === target[k]) good++;
  }
  const typed = [...s.typed];
  typed[s.idx] = cur;
  if (!space || !cur) {
    const fin = wordsMode && s.idx === s.words.length - 1 && cur === target; // kata terakhir benar → selesai
    return { ...s, typed, keys, good, done: fin };
  }
  keys++;
  if (cur === target) good++;
  const idx = s.idx + 1;
  if (idx >= s.words.length && wordsMode) return { ...s, typed, keys, good, idx: s.idx, done: true };
  return { ...s, typed: [...typed, ''], idx, keys, good };
}

/** Backspace pada kata kosong: kembali ke kata sebelumnya hanya jika kata itu salah. */
export function back(s: Ketik): Ketik {
  if (s.done || s.typed[s.idx] !== '' || s.idx === 0) return s;
  const p = s.idx - 1;
  if (s.typed[p] === s.words[p]) return s;
  return { ...s, idx: p, typed: s.typed.slice(0, p + 1) };
}

export type Mark = 'belum' | 'benar' | 'salah' | 'lebih';
/** Status tiap huruf kata ke-i (huruf yang dilewati saat spasi = salah). */
export function marks(s: Ketik, i: number): Mark[] {
  const t = s.words[i];
  const v = s.typed[i] ?? '';
  const passed = i < s.idx || (s.done && i === s.idx);
  const m: Mark[] = [...t].map((c, k) => (k < v.length ? (v[k] === c ? 'benar' : 'salah') : passed ? 'salah' : 'belum'));
  for (let k = t.length; k < v.length; k++) m.push('lebih');
  return m;
}

/** WPM, raw WPM, akurasi, huruf benar/salah — selalu angka berhingga. */
export function stats(s: Ketik, seconds: number) {
  const min = Math.max(seconds, 1e-9) / 60;
  let correctChars = 0;
  let typedChars = 0;
  let right = 0;
  let wrong = 0;
  const last = s.done ? s.idx : s.idx - 1;
  for (let i = 0; i <= Math.min(s.idx, s.typed.length - 1, s.words.length - 1); i++) {
    const v = s.typed[i];
    const spaced = i < s.idx; // kata yang diakhiri spasi
    typedChars += v.length + (spaced ? 1 : 0);
    if (i <= last && v === s.words[i]) correctChars += v.length + (spaced ? 1 : 0);
    for (const m of marks(s, i)) m === 'benar' ? right++ : m !== 'belum' && wrong++;
  }
  const ok = seconds > 0;
  return {
    wpm: ok ? correctChars / 5 / min : 0,
    raw: ok ? typedChars / 5 / min : 0,
    acc: s.keys ? (s.good / s.keys) * 100 : 0,
    right,
    wrong,
    correctChars,
  };
}
