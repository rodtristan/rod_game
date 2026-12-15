// ================================================================
// sudoku.ts — Pembuat & pemecah Sudoku (papan = 81 angka, 0 = kosong). Dipakai Web Worker & tes.
// ================================================================
export const LEVELS = {
  1: { name: 'Mudah', clues: [40, 45] },
  2: { name: 'Sedang', clues: [32, 36] },
  3: { name: 'Sulit', clues: [27, 31] },
  4: { name: 'Ahli', clues: [24, 26] },
} as const;
export type Level = keyof typeof LEVELS;

export const row = (i: number) => Math.floor(i / 9);
export const col = (i: number) => i % 9;
export const box = (i: number) => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3);
/** Sel yang sebaris, sekolom, atau sekotak dengan i (tanpa i sendiri). */
export const PEERS: number[][] = Array.from({ length: 81 }, (_, i) => Array.from({ length: 81 }, (_, j) => j).filter((j) => j !== i && (row(j) === row(i) || col(j) === col(i) || box(j) === box(i))));

const shuffle = <T>(a: T[], rnd: () => number) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const bitCount = (m: number) => {
  let c = 0;
  for (; m; m &= m - 1) c++;
  return c;
};

/** Hitung solusi, berhenti saat mencapai `limit` (2 = cukup untuk memastikan unik). */
export function countSolutions(g0: readonly number[], limit = 2): number {
  const g = [...g0];
  const rows = Array(9).fill(0);
  const cols = Array(9).fill(0);
  const boxes = Array(9).fill(0);
  for (let i = 0; i < 81; i++)
    if (g[i]) {
      const b = 1 << g[i];
      if (rows[row(i)] & b || cols[col(i)] & b || boxes[box(i)] & b) return 0; // soal sudah bertentangan
      rows[row(i)] |= b;
      cols[col(i)] |= b;
      boxes[box(i)] |= b;
    }
  let found = 0;
  const go = (): void => {
    // sel kosong dengan pilihan paling sedikit (MRV)
    let best = -1;
    let bestMask = 0;
    let bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const m = ~(rows[row(i)] | cols[col(i)] | boxes[box(i)]) & 0x3fe;
      const n = bitCount(m);
      if (n < bestN) [best, bestMask, bestN] = [i, m, n];
      if (n === 0) return;
    }
    if (best < 0) {
      found++;
      return;
    }
    for (let d = 1; d <= 9 && found < limit; d++) {
      const b = 1 << d;
      if (!(bestMask & b)) continue;
      g[best] = d;
      rows[row(best)] |= b;
      cols[col(best)] |= b;
      boxes[box(best)] |= b;
      go();
      g[best] = 0;
      rows[row(best)] &= ~b;
      cols[col(best)] &= ~b;
      boxes[box(best)] &= ~b;
    }
  };
  go();
  return found;
}

/** Papan penuh yang sah: backtracking dengan urutan angka acak. */
export function fullBoard(rnd: () => number = Math.random): number[] {
  const g = Array(81).fill(0);
  const fill = (i: number): boolean => {
    if (i === 81) return true;
    for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rnd)) {
      if (PEERS[i].some((j) => g[j] === d)) continue;
      g[i] = d;
      if (fill(i + 1)) return true;
    }
    g[i] = 0;
    return false;
  };
  fill(0);
  return g;
}

/** Buat soal dengan tepat satu solusi dan jumlah petunjuk sesuai tingkat. */
export function generate(level: Level, rnd: () => number = Math.random): { puzzle: number[]; solution: number[] } {
  const [lo, hi] = LEVELS[level].clues;
  const target = lo + Math.floor(rnd() * (hi - lo + 1));
  for (;;) {
    const solution = fullBoard(rnd);
    const puzzle = [...solution];
    let clues = 81;
    for (const i of shuffle([...Array(81).keys()], rnd)) {
      if (clues <= target) break;
      const keep = puzzle[i];
      puzzle[i] = 0;
      if (countSolutions(puzzle) !== 1) puzzle[i] = keep; // solusi lebih dari satu → kembalikan
      else clues--;
    }
    if (clues === target) return { puzzle, solution }; // macet → ulangi dengan papan baru
  }
}

/** Indeks sel yang angkanya kembar di baris / kolom / kotak. */
export function conflicts(g: readonly number[]): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < 81; i++) if (g[i] && PEERS[i].some((j) => g[j] === g[i])) out.add(i);
  return out;
}
export const solved = (g: readonly number[]) => g.every((v) => v) && conflicts(g).size === 0;

/** Isi angka d di sel i dan hapus catatan d di baris, kolom, dan kotak yang sama. */
export function place(values: readonly number[], notes: readonly number[], i: number, d: number) {
  const v = [...values];
  const n = [...notes];
  v[i] = d;
  n[i] = 0;
  if (d) for (const j of PEERS[i]) n[j] &= ~(1 << d);
  return { values: v, notes: n };
}
