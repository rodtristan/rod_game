// ================================================================
// xox.ts — Logika XOX Duel (tanpa tampilan, bisa dites): papan n×n, k sejajar menang, mode "tiga tanda"
// (tiap pemain hanya 3 tanda; tanda ke-4 menghapus tanda tertuanya → tidak ada seri).
// Komputer 5 tingkat: 1 acak · 2 menang/tutup, selain itu acak · 3 minimax sempurna (3×3 klasik tak terkalahkan;
// menang tercepat, kalah paling lambat) · 4–5 sempurna + memilih langkah yang paling banyak menjebak lawan.
// Papan 5×5 / mode tiga tanda: negamax alfa-beta dengan kedalaman sesuai tingkat + heuristik jendela.
// ================================================================
export type Mark = 'X' | 'O';
export type Cell = Mark | null;
export interface Game {
  n: number;
  k: number;
  three: boolean;
  cells: Cell[];
  turn: Mark;
  /** urutan sel per pemain (mode tiga tanda: tertua di depan) */
  hist: Record<Mark, number[]>;
}
export const other = (m: Mark): Mark => (m === 'X' ? 'O' : 'X');

export function newGame(n = 3, k = 3, three = false, first: Mark = 'X'): Game {
  return { n, k, three, cells: Array(n * n).fill(null), turn: first, hist: { X: [], O: [] } };
}

const lineCache = new Map<string, number[][]>();
/** Semua garis k sel berurutan: baris, kolom, dua arah diagonal (3×3 → 8 garis). */
export function lines(n: number, k: number): number[][] {
  const key = `${n}:${k}`;
  const hit = lineCache.get(key);
  if (hit) return hit;
  const out: number[][] = [];
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      for (const [dr, dc] of [
        [0, 1],
        [1, 0],
        [1, 1],
        [1, -1],
      ]) {
        const l: number[] = [];
        for (let i = 0; i < k; i++) {
          const rr = r + dr * i;
          const cc = c + dc * i;
          if (rr < 0 || rr >= n || cc < 0 || cc >= n) break;
          l.push(rr * n + cc);
        }
        if (l.length === k) out.push(l);
      }
  lineCache.set(key, out);
  return out;
}

/** Hasil: pemenang + garisnya, 'draw' (papan penuh tanpa pemenang — diperiksa SETELAH kemenangan), atau null. */
export function outcome(g: Game): { win: Mark; line: number[] } | 'draw' | null {
  for (const l of lines(g.n, g.k)) {
    const a = g.cells[l[0]];
    if (a && l.every((i) => g.cells[i] === a)) return { win: a, line: l };
  }
  if (!g.three && g.cells.every((c) => c !== null)) return 'draw';
  return null;
}

export const moves = (g: Game) => g.cells.flatMap((c, i) => (c === null ? [i] : []));

/** Langkah baru (salinan). Sel terisi → error (tanda yang sudah ditaruh tidak bisa dipindah / ditimpa). */
export function play(g: Game, i: number): Game {
  if (g.cells[i] !== null) throw new Error('Kotak sudah terisi');
  if (outcome(g)) throw new Error('Ronde sudah selesai');
  const cells = [...g.cells];
  const hist = { X: [...g.hist.X], O: [...g.hist.O] };
  cells[i] = g.turn;
  hist[g.turn].push(i);
  if (g.three && hist[g.turn].length > 3) cells[hist[g.turn].shift()!] = null;
  return { ...g, cells, hist, turn: other(g.turn) };
}

function heuristic(g: Game, me: Mark): number {
  let v = 0;
  for (const l of lines(g.n, g.k)) {
    let a = 0;
    let b = 0;
    for (const i of l) {
      if (g.cells[i] === me) a++;
      else if (g.cells[i] !== null) b++;
    }
    if (a && b) continue;
    v += a ** 3 - 1.1 * b ** 3;
  }
  return v;
}

const WIN = 100_000;
function negamax(g: Game, depth: number, alpha: number, beta: number, deadline: number): number {
  const o = outcome(g);
  // pemain yang baru melangkah (lawan g.turn) yang mungkin menang → buruk bagi g.turn; makin cepat makin besar
  if (o === 'draw') return 0;
  if (o) return (o.win === g.turn ? 1 : -1) * (WIN + depth);
  if (depth === 0 || Date.now() > deadline) return heuristic(g, g.turn);
  let best = -Infinity;
  for (const m of ordered(g)) {
    const v = -negamax(play(g, m), depth - 1, -beta, -alpha, deadline);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}
/** Tengah dulu → pemangkasan alfa-beta lebih efektif. */
function ordered(g: Game) {
  const c = (g.n - 1) / 2;
  const d = (i: number) => Math.hypot(Math.floor(i / g.n) - c, (i % g.n) - c);
  return moves(g).sort((a, b) => d(a) - d(b));
}

function winOrBlock(g: Game): number | null {
  for (const who of [g.turn, other(g.turn)])
    for (const m of moves(g)) {
      const t = play({ ...g, turn: who }, m);
      const o = outcome(t);
      if (o && o !== 'draw' && o.win === who) return m;
    }
  return null;
}

const classic = (g: Game) => g.n === 3 && g.k === 3 && !g.three;

/** Jumlah balasan lawan yang kalah (permainan sempurna) setelah langkah ini — untuk tingkat 4–5. */
function traps(t: Game): number {
  if (outcome(t)) return 0;
  return moves(t).filter((m) => -negamax(play(t, m), 9, -Infinity, Infinity, Infinity) < -WIN / 2).length;
}

/** Langkah komputer untuk g.turn. `rnd` dapat diganti saat tes. */
export function aiMove(g: Game, level: number, rnd: () => number = Math.random): number {
  const all = moves(g);
  const any = () => all[Math.floor(rnd() * all.length)];
  if (level <= 1) return any();
  if (level === 2) return winOrBlock(g) ?? any();
  const full = classic(g);
  const depth = full ? 9 : [0, 0, 2, 3, 4][level - 1];
  const deadline = Date.now() + (full ? Infinity : 1500);
  let best = -Infinity;
  let pick = all[0];
  for (const m of ordered(g)) {
    const t = play(g, m);
    let v = -negamax(t, depth - 1, -Infinity, Infinity, deadline);
    if (full && level >= 4 && Math.abs(v) < WIN / 2) v += traps(t) * 0.1 + (level === 4 ? rnd() * 0.05 : 0);
    else v += rnd() * 0.01; // acak di antara langkah setara (menang tercepat tetap diutamakan)
    if (v > best) [best, pick] = [v, m];
  }
  return pick;
}
