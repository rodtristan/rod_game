// ================================================================
// permata.ts — Aturan Tukar Permata (8×8, 6 jenis). Sel = r*8 + c. Tanpa tampilan, diuji di api/test/mini.spec.ts.
// ================================================================
export const N = 8;
export const TYPES = 6;
export const CONFIG = { moves: 20, target: 1000, targetStep: 300, points: { 3: 30, 4: 60, 5: 100 } };
export type Special = 'roketH' | 'roketV' | 'bom' | 'pelangi';
export interface Gem {
  id: number;
  t: number; // jenis 0–5 (pelangi = -1)
  sp?: Special;
}
export type Board = (Gem | null)[];
export interface Frame {
  board: Board;
  cleared: number[]; // sel yang hilang pada tahap ini (kosong = papan sesudah jatuh)
  stage: number;
  points: number;
}

let nextId = 1;
const gem = (t: number, sp?: Special): Gem => ({ id: nextId++, t, ...(sp ? { sp } : {}) });
const rc = (i: number) => [Math.floor(i / N), i % N] as const;
export const adjacent = (a: number, b: number) => {
  const [r1, c1] = rc(a);
  const [r2, c2] = rc(b);
  return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
};
export const target = (level: number) => CONFIG.target + CONFIG.targetStep * (level - 1);

interface Run {
  cells: number[];
  dir: 'h' | 'v';
}
/** Semua deret ≥ 3 jenis sama (pelangi tidak ikut). */
export function runs(b: Board): Run[] {
  const out: Run[] = [];
  for (const dir of ['h', 'v'] as const)
    for (let a = 0; a < N; a++) {
      let start = 0;
      for (let k = 1; k <= N; k++) {
        const at = (x: number) => (dir === 'h' ? a * N + x : x * N + a);
        const t0 = b[at(start)]?.t ?? -1;
        const tk = k < N ? (b[at(k)]?.t ?? -1) : -2;
        if (tk !== t0 || t0 < 0) {
          if (k - start >= 3 && t0 >= 0) out.push({ cells: Array.from({ length: k - start }, (_, x) => at(start + x)), dir });
          start = k;
        }
      }
    }
  return out;
}

/** Gabungkan deret yang berbagi sel menjadi kelompok (bentuk L / T). */
function groups(rs: Run[]): Run[][] {
  const gs: Run[][] = [];
  for (const r of rs) {
    const hit = gs.filter((g) => g.some((x) => x.cells.some((c) => r.cells.includes(c))));
    const merged = [r, ...hit.flat()];
    for (const h of hit) gs.splice(gs.indexOf(h), 1);
    gs.push(merged);
  }
  return gs;
}

/** Efek benda khusus pada sel i (pelangi yang terpicu benda lain menghapus satu jenis acak yang ada). */
function blast(b: Board, i: number, rnd: () => number, kind?: number): number[] {
  const g = b[i]!;
  const [r, c] = rc(i);
  if (g.sp === 'roketH') return Array.from({ length: N }, (_, x) => r * N + x);
  if (g.sp === 'roketV') return Array.from({ length: N }, (_, x) => x * N + c);
  if (g.sp === 'bom') {
    const out: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (r + dr >= 0 && r + dr < N && c + dc >= 0 && c + dc < N) out.push((r + dr) * N + c + dc);
    return out;
  }
  if (g.sp === 'pelangi') {
    const present = [...new Set(b.flatMap((x) => (x && x.t >= 0 ? [x.t] : [])))];
    const t = kind ?? present[Math.floor(rnd() * present.length)];
    return [i, ...b.flatMap((x, k) => (x && x.t === t ? [k] : []))];
  }
  return [i];
}

/** Hapus sel (benda khusus yang terkena ikut aktif, berantai). */
function clearCells(b: Board, cells: Iterable<number>, rnd: () => number): Set<number> {
  const out = new Set<number>();
  const queue = [...cells];
  while (queue.length) {
    const i = queue.pop()!;
    if (out.has(i) || !b[i]) continue;
    out.add(i);
    if (b[i]!.sp) queue.push(...blast(b, i, rnd));
  }
  return out;
}

/** Jatuhkan benda ke bawah, isi kosong dari atas dengan benda baru. */
function fall(b: Board, rnd: () => number): Board {
  const n = [...b];
  for (let c = 0; c < N; c++) {
    const col = [];
    for (let r = N - 1; r >= 0; r--) if (n[r * N + c]) col.push(n[r * N + c]);
    for (let r = N - 1, k = 0; r >= 0; r--, k++) n[r * N + c] = col[k] ?? gem(Math.floor(rnd() * TYPES));
  }
  return n;
}

/**
 * Selesaikan papan sampai stabil. `moved` = sel yang digerakkan pemain (benda khusus muncul di sana),
 * `pre` = sel yang langsung dihapus (pelangi yang ditukar). Skor: 30/60/100 per kelompok × tahap beruntun.
 */
export function resolve(start: Board, moved: number[] = [], rnd: () => number = Math.random, pre: number[] = []): { frames: Frame[]; board: Board; score: number } {
  let b = [...start];
  const frames: Frame[] = [];
  let score = 0;
  for (let stage = 1; ; stage++) {
    const gs = groups(runs(b));
    if (!gs.length && !(stage === 1 && pre.length)) break;
    let points = 0;
    const spawn = new Map<number, Gem>();
    const kill = new Set<number>(stage === 1 ? pre : []);
    for (const g of gs) {
      const cells = [...new Set(g.flatMap((r) => r.cells))];
      const longest = Math.max(...g.map((r) => r.cells.length));
      points += CONFIG.points[Math.min(5, cells.length) as 3 | 4 | 5] ?? 100;
      // prioritas: pelangi > bom > roket
      const sp: Special | undefined = longest >= 5 ? 'pelangi' : g.some((r) => r.dir === 'h') && g.some((r) => r.dir === 'v') ? 'bom' : longest === 4 ? (g[0].dir === 'h' ? 'roketH' : 'roketV') : undefined;
      for (const c of cells) kill.add(c);
      if (sp) {
        const at = cells.find((c) => moved.includes(c)) ?? g.find((r) => r.cells.length === longest)!.cells[Math.floor(longest / 2)];
        spawn.set(at, gem(sp === 'pelangi' ? -1 : b[at]!.t, sp));
      }
    }
    const gone = clearCells(b, kill, rnd);
    for (const at of spawn.keys()) if (!b[at]?.sp) gone.delete(at); // benda khusus baru menggantikan sel itu
    score += points * stage;
    const cleared = [...gone, ...spawn.keys()];
    b = b.map((x, i) => (spawn.has(i) ? spawn.get(i)! : gone.has(i) ? null : x));
    frames.push({ board: b, cleared, stage, points: points * stage });
    b = fall(b, rnd);
    frames.push({ board: b, cleared: [], stage, points: 0 });
    moved = [];
  }
  return { frames, board: b, score };
}

/** Tukar dua benda. null = tidak sah (bukan tetangga / tanpa kecocokan → kembali, langkah tidak berkurang). */
export function swap(b: Board, a: number, c: number, rnd: () => number = Math.random) {
  if (!adjacent(a, c) || !b[a] || !b[c]) return null;
  const s = [...b];
  [s[a], s[c]] = [s[c], s[a]];
  const pa = s[a]!.sp === 'pelangi';
  const pc = s[c]!.sp === 'pelangi';
  if (pa || pc) {
    // pelangi aktif tanpa perlu kecocokan: hapus semua benda jenis pasangannya (pelangi + pelangi = seluruh papan)
    const rb = pa ? a : c;
    const other = s[pa ? c : a]!;
    const cells = pa && pc ? s.map((_, i) => i) : [rb, ...blast(s, rb, rnd, other.t).slice(1)];
    if (other.sp && !(pa && pc)) cells.push(pa ? c : a);
    const r = resolve(s, [], rnd, cells);
    return { ...r, score: r.score + (pa && pc ? 500 : CONFIG.points[5]) };
  }
  if (!runs(s).length) return null;
  return resolve(s, [a, c], rnd);
}

/** Satu langkah yang mungkin (untuk petunjuk) atau null. */
export function findMove(b: Board): [number, number] | null {
  for (let i = 0; i < N * N; i++)
    for (const j of [i + 1, i + N]) {
      if (j >= N * N || !adjacent(i, j)) continue;
      if (b[i]?.sp === 'pelangi' || b[j]?.sp === 'pelangi') return [i, j];
      const s = [...b];
      [s[i], s[j]] = [s[j], s[i]];
      if (runs(s).length) return [i, j];
    }
  return null;
}
export const valid = (b: Board) => runs(b).length === 0 && findMove(b) !== null;

/** Papan awal: tanpa tiga sejajar, minimal satu langkah. */
export function newBoard(rnd: () => number = Math.random): Board {
  for (;;) {
    const b: Board = [];
    for (let i = 0; i < N * N; i++) {
      const [r, c] = rc(i);
      let t: number;
      do t = Math.floor(rnd() * TYPES);
      while ((c >= 2 && b[i - 1]!.t === t && b[i - 2]!.t === t) || (r >= 2 && b[i - N]!.t === t && b[i - 2 * N]!.t === t));
      b.push(gem(t));
    }
    if (findMove(b)) return b;
  }
}

/** Tidak ada langkah → acak ulang benda yang ada (Fisher-Yates) sampai memenuhi syarat papan awal. */
export function reshuffle(b: Board, rnd: () => number = Math.random): Board {
  for (let k = 0; k < 200; k++) {
    const s = [...b];
    for (let i = s.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [s[i], s[j]] = [s[j], s[i]];
    }
    if (valid(s)) return s;
  }
  return newBoard(rnd);
}
