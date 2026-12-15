// ================================================================
// memori.ts — Aturan Kartu Memori (tanpa tampilan, diuji di api/test/mini.spec.ts)
// ================================================================
//   buka 2 kartu = 1 langkah · sama → tetap terbuka · beda → tertutup lagi setelah 900 ms (settle)
//   selama 2 kartu diperiksa klik lain diabaikan · kartu terbuka / sama dua kali → diabaikan
//   2 pemain: pasangan = 1 poin & main lagi, gagal = giliran pindah
// ================================================================
export const SIZES = {
  1: { name: 'Mudah', cols: 4, rows: 3 },
  2: { name: 'Sedang', cols: 4, rows: 4 },
  3: { name: 'Sulit', cols: 6, rows: 4 },
  4: { name: 'Ahli', cols: 6, rows: 6 },
} as const;
export type Size = keyof typeof SIZES;
export const HIDE_MS = 900;

export interface Card {
  sym: number;
  up: boolean;
  done: boolean;
}
export interface Mem {
  cards: Card[];
  open: number[]; // kartu terbuka yang belum dipasangkan (maks 2)
  moves: number;
  turn: 0 | 1;
  pts: [number, number];
}

export function deal(pairs: number, rnd: () => number = Math.random): Mem {
  const syms = Array.from({ length: pairs * 2 }, (_, i) => i >> 1);
  for (let i = syms.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [syms[i], syms[j]] = [syms[j], syms[i]];
  }
  return { cards: syms.map((sym) => ({ sym, up: false, done: false })), open: [], moves: 0, turn: 0, pts: [0, 0] };
}

/** Buka kartu i; null = klik diabaikan. */
export function flip(m: Mem, i: number): Mem | null {
  const c = m.cards[i];
  if (m.open.length >= 2 || !c || c.up || c.done) return null;
  const cards = m.cards.map((x, k) => (k === i ? { ...x, up: true } : x));
  const open = [...m.open, i];
  if (open.length < 2) return { ...m, cards, open };
  const [a, b] = open;
  if (cards[a].sym !== cards[b].sym) return { ...m, cards, open, moves: m.moves + 1 };
  cards[a] = { ...cards[a], done: true };
  cards[b] = { ...cards[b], done: true };
  const pts: [number, number] = [...m.pts];
  pts[m.turn]++;
  return { ...m, cards, open: [], moves: m.moves + 1, pts };
}

/** Setelah HIDE_MS: dua kartu beda ditutup lagi, giliran pindah. */
export function settle(m: Mem, twoPlayers: boolean): Mem {
  if (m.open.length < 2) return m;
  const cards = m.cards.map((c, k) => (m.open.includes(k) ? { ...c, up: false } : c));
  return { ...m, cards, open: [], turn: twoPlayers ? ((1 - m.turn) as 0 | 1) : m.turn };
}

export const finished = (m: Mem) => m.cards.every((c) => c.done);
export const stars = (moves: number, pairs: number) => (moves <= 1.5 * pairs ? 3 : moves <= 2.25 * pairs ? 2 : 1);

/** Peluang komputer mengingat kartu yang pernah terlihat, per tingkat 1–5. */
export const RECALL = [0.1, 0.4, 0.7, 0.9, 1];

/** Langkah komputer: pakai ingatan `known` (indeks → simbol); kalau tidak tahu pasangan, buka kartu yang belum dikenal. */
export function botPick(m: Mem, known: Map<number, number>, rnd: () => number = Math.random): number {
  const hidden = m.cards.flatMap((c, i) => (!c.up && !c.done ? [i] : []));
  const unknown = hidden.filter((i) => !known.has(i));
  const pick = (a: number[]) => a[Math.floor(rnd() * a.length)];
  if (m.open.length === 1) {
    const s = m.cards[m.open[0]].sym;
    const mate = hidden.find((i) => known.get(i) === s);
    return mate ?? pick(unknown.length ? unknown : hidden);
  }
  const seen = new Map<number, number>();
  for (const i of hidden) {
    const s = known.get(i);
    if (s === undefined) continue;
    if (seen.has(s)) return seen.get(s)!; // pasangan yang sudah diketahui
    seen.set(s, i);
  }
  return pick(unknown.length ? unknown : hidden);
}
