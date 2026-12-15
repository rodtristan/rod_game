// ================================================================
// gelembung.ts — Aturan Tembak Gelembung (sarang lebah). Tiap baris menyimpan status geser sendiri (`off`),
// jadi saat baris baru ditambahkan di atas, genap/ganjil tetap benar. Diuji di api/test/mini.spec.ts.
// ================================================================
export const CONFIG = { cols: 12, d: 32, startRows: 6, colors: 5, limitRow: 12, missesForRow: 5, speed: 1100, minAngle: (10 * Math.PI) / 180, pop: 10, drop: 20, clear: 1000 };
const C = CONFIG;
export const R = C.d / 2;
export const ROW_H = C.d * 0.866;
export const W = C.cols * C.d;
export const H = Math.round(R + (C.limitRow + 1) * ROW_H + 70);
export const SHOOTER = { x: W / 2, y: H - 34 };
export const PALETTE = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7'];

export interface Row {
  off: boolean; // bergeser setengah gelembung ke kanan (11 isi)
  cells: (number | null)[];
}
export type Grid = Row[];
export interface Cell {
  r: number;
  c: number;
}

export const pos = (g: Grid, r: number, c: number) => ({ x: R + c * C.d + (offAt(g, r) ? R : 0), y: R + r * ROW_H });
export const width = (row: Row) => (row.off ? C.cols - 1 : C.cols);
/** Baris r ada? tidak → status geser mengikuti selang-seling dari baris 0. */
const offAt = (g: Grid, r: number) => g[r]?.off ?? (g.length ? (g[0].off ? r % 2 === 0 : r % 2 === 1) : r % 2 === 1);

/** Tetangga sesuai spesifikasi: baris tak bergeser (r±1, c-1),(r±1, c); baris bergeser (r±1, c),(r±1, c+1). */
export function neighbors(g: Grid, r: number, c: number): Cell[] {
  const out: Cell[] = [
    { r, c: c - 1 },
    { r, c: c + 1 },
  ];
  const dc = offAt(g, r) ? [0, 1] : [-1, 0];
  for (const dr of [-1, 1]) for (const k of dc) out.push({ r: r + dr, c: c + k });
  return out.filter((n) => n.r >= 0 && n.c >= 0 && n.c < (offAt(g, n.r) ? C.cols - 1 : C.cols));
}
export const at = (g: Grid, r: number, c: number) => g[r]?.cells[c] ?? null;

export function newGrid(rnd: () => number = Math.random): Grid {
  return Array.from({ length: C.startRows }, (_, r) => {
    const off = r % 2 === 1;
    return { off, cells: Array.from({ length: off ? C.cols - 1 : C.cols }, () => Math.floor(rnd() * C.colors)) };
  });
}
/** Warna yang masih ada di papan (gelembung baru hanya dari warna ini). */
export const colorsLeft = (g: Grid) => [...new Set(g.flatMap((row) => row.cells.filter((x): x is number => x !== null)))].sort();
export const isEmpty = (g: Grid) => g.every((row) => row.cells.every((x) => x === null));
export const clampAngle = (a: number) => Math.max(C.minAngle, Math.min(Math.PI - C.minAngle, a));

function ensureRow(g: Grid, r: number) {
  while (g.length <= r) {
    const off = !g[g.length - 1]?.off;
    g.push({ off, cells: Array(off ? C.cols - 1 : C.cols).fill(null) });
  }
}

/**
 * Lintasan tembakan (dipakai garis bidik DAN tembakan sungguhan → selalu sama). Sudut dari garis mendatar,
 * memantul di dinding kiri/kanan, berhenti saat menyentuh gelembung atau langit-langit → sel kosong terdekat.
 */
export function trace(g: Grid, angle: number): { path: { x: number; y: number }[]; cell: Cell } {
  const a = clampAngle(angle);
  let x = SHOOTER.x;
  let y = SHOOTER.y;
  let dx = Math.cos(a);
  const dy = -Math.sin(a);
  const path = [{ x, y }];
  const stepLen = R / 4; // < setengah jari-jari → tidak menembus celah
  for (let k = 0; k < 4000; k++) {
    x += dx * stepLen;
    y += dy * stepLen;
    if (x < R) {
      [x, dx] = [2 * R - x, -dx];
      path.push({ x: R, y }); // titik pantul
    }
    if (x > W - R) {
      [x, dx] = [2 * (W - R) - x, -dx];
      path.push({ x: W - R, y });
    }
    let hit = y <= R;
    for (let r = 0; r < g.length && !hit; r++)
      for (let c = 0; c < g[r].cells.length; c++) {
        if (g[r].cells[c] === null) continue;
        const p = pos(g, r, c);
        if ((p.x - x) ** 2 + (p.y - y) ** 2 < (C.d - 2) ** 2) {
          hit = true;
          break;
        }
      }
    if (hit) break;
  }
  path.push({ x, y });
  return { path, cell: snap(g, x, y) };
}

/** Sel kosong terdekat yang menempel ke langit-langit atau gelembung lain. */
function snap(g: Grid, x: number, y: number): Cell {
  let best: Cell = { r: 0, c: 0 };
  let bd = Infinity;
  const maxR = Math.max(g.length, Math.ceil(y / ROW_H) + 1);
  for (let r = 0; r <= maxR; r++) {
    const off = offAt(g, r);
    for (let c = 0; c < (off ? C.cols - 1 : C.cols); c++) {
      if (at(g, r, c) !== null) continue;
      if (r > 0 && !neighbors(g, r, c).some((n) => at(g, n.r, n.c) !== null)) continue;
      const p = { x: R + c * C.d + (off ? R : 0), y: R + r * ROW_H };
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) [bd, best] = [d, { r, c }];
    }
  }
  return best;
}

function flood(g: Grid, start: Cell[], ok: (cell: Cell) => boolean): Set<string> {
  const seen = new Set(start.map((s) => `${s.r},${s.c}`));
  const q = [...start];
  while (q.length) {
    const cur = q.pop()!;
    for (const n of neighbors(g, cur.r, cur.c)) {
      const k = `${n.r},${n.c}`;
      if (!seen.has(k) && at(g, n.r, n.c) !== null && ok(n)) (seen.add(k), q.push(n));
    }
  }
  return seen;
}

export interface ShotResult {
  grid: Grid;
  cell: Cell;
  popped: Cell[];
  dropped: Cell[];
  points: number;
  misses: number;
  rowAdded: boolean;
  won: boolean;
  lost: boolean;
}

/** Tempel gelembung warna `color` di sel, pecahkan kelompok ≥ 3, jatuhkan yang melayang, tambah baris tiap 5 meleset. */
export function place(g0: Grid, cell: Cell, color: number, misses: number, rnd: () => number = Math.random): ShotResult {
  const g: Grid = g0.map((row) => ({ off: row.off, cells: [...row.cells] }));
  ensureRow(g, cell.r);
  g[cell.r].cells[cell.c] = color;
  const group = flood(g, [cell], (n) => at(g, n.r, n.c) === color);
  const popped: Cell[] = [];
  const dropped: Cell[] = [];
  if (group.size >= 3) {
    for (const k of group) {
      const [r, c] = k.split(',').map(Number);
      g[r].cells[c] = null;
      popped.push({ r, c });
    }
    // gelembung yang tidak lagi terhubung ke langit-langit ikut jatuh (telusuri dari baris paling atas)
    const roots = (g[0]?.cells ?? []).flatMap((x, c) => (x !== null ? [{ r: 0, c }] : []));
    const held = flood(g, roots, () => true);
    g.forEach((row, r) =>
      row.cells.forEach((x, c) => {
        if (x !== null && !held.has(`${r},${c}`)) {
          row.cells[c] = null;
          dropped.push({ r, c });
        }
      }),
    );
  }
  while (g.length && g[g.length - 1].cells.every((x) => x === null)) g.pop();
  let points = popped.length * C.pop + dropped.length * C.drop;
  let m = popped.length ? misses : misses + 1;
  let rowAdded = false;
  const won = isEmpty(g);
  if (won) points += C.clear;
  else if (m >= C.missesForRow) {
    // baris baru dari atas, semua turun; status geser baris baru = kebalikan baris teratas
    const cols = colorsLeft(g);
    const off = !g[0].off;
    g.unshift({ off, cells: Array.from({ length: off ? C.cols - 1 : C.cols }, () => cols[Math.floor(rnd() * cols.length)]) });
    m = 0;
    rowAdded = true;
  }
  const lost = !won && g.some((row, r) => r >= C.limitRow && row.cells.some((x) => x !== null));
  return { grid: g, cell, popped, dropped, points, misses: m, rowAdded, won, lost };
}

/** Bot pengganti: coba sudut 10°–170°, pilih yang memecahkan paling banyak. */
export function botAngle(g: Grid, color: number): number {
  let best = Math.PI / 2;
  let bs = -1;
  for (let deg = 12; deg <= 168; deg += 2) {
    const a = (deg * Math.PI) / 180;
    const { cell } = trace(g, a);
    const r = place(g, cell, color, 0, () => 0);
    const s = r.popped.length * 2 + r.dropped.length * 3 - cell.r * 0.01;
    if (s > bs) [bs, best] = [s, a];
  }
  return best;
}
