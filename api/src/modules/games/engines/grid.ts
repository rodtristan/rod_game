// ================================================================
// grid.ts — Permainan papan 2 pemain: Empat Sejajar (7×6, pion jatuh ke bawah) dan XOX (3×3).
// Bot 5 tingkat. XOX: 1 acak · 2 menang/tutup selain itu acak · 3–5 minimax sempurna (tak terkalahkan; 4–5 memilih
// langkah optimal yang paling banyak menjebak lawan). Empat Sejajar: minimax alfa-beta kedalaman 1/2/4/6/7 + heuristik
// jendela 4 sel, tingkat rendah kadang melangkah acak.
// ================================================================
import { any, blunder, fail, int, levelOf, type Engine } from './types';

export interface GState {
  players: { name: string; color: string }[];
  cols: number;
  rows: number;
  need: number;
  gravity: boolean;
  /** baris-utama: cells[r * cols + c], -1 kosong / 0 / 1 */
  cells: number[];
  turn: number;
  winner: number | null;
  draw: boolean;
  line: number[] | null;
  lastMove: number | null;
  moves: number;
  /** tingkat bot 1–5 */
  level?: number;
}

function findLine(s: GState, who: number): number[] | null {
  const { cols, rows, need, cells } = s;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      for (const [dr, dc] of [
        [0, 1],
        [1, 0],
        [1, 1],
        [1, -1],
      ]) {
        const line: number[] = [];
        for (let k = 0; k < need; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= rows || cc < 0 || cc >= cols || cells[rr * cols + cc] !== who) break;
          line.push(rr * cols + cc);
        }
        if (line.length === need) return line;
      }
  return null;
}

/** Sel tujuan untuk kolom / sel yang dipilih; -1 = tidak sah. */
function target(s: GState, pick: number): number {
  if (!s.gravity) return s.cells[pick] === -1 ? pick : -1;
  for (let r = s.rows - 1; r >= 0; r--) if (s.cells[r * s.cols + pick] === -1) return r * s.cols + pick;
  return -1;
}
const picks = (s: GState) => [...Array(s.gravity ? s.cols : s.cells.length).keys()].filter((p) => target(s, p) >= 0);

function place(s: GState, pick: number) {
  const cell = target(s, pick);
  if (cell < 0) fail(s.gravity ? 'Kolom sudah penuh' : 'Kotak sudah terisi');
  s.cells[cell] = s.turn;
  s.lastMove = cell;
  s.moves++;
  const line = findLine(s, s.turn);
  if (line) {
    s.winner = s.turn;
    s.line = line;
  } else if (!s.cells.includes(-1)) s.draw = true;
  else s.turn = 1 - s.turn;
}

function heuristic(s: GState, me: number): number {
  const { cols, rows, need, cells } = s;
  let v = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      for (const [dr, dc] of [
        [0, 1],
        [1, 0],
        [1, 1],
        [1, -1],
      ]) {
        let mine = 0;
        let theirs = 0;
        let k = 0;
        for (; k < need; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) break;
          const x = cells[rr * cols + cc];
          if (x === me) mine++;
          else if (x === 1 - me) theirs++;
        }
        if (k < need || (mine && theirs)) continue;
        v += mine ** 3 - theirs ** 3 * 1.2;
      }
  if (s.gravity) for (let r = 0; r < rows; r++) v += cells[r * cols + Math.floor(cols / 2)] === me ? 3 : 0;
  return v;
}

function minimax(s: GState, depth: number, alpha: number, beta: number, me: number): number {
  if (s.winner !== null) return s.winner === me ? 10000 + depth : -10000 - depth;
  if (s.draw) return 0;
  if (depth === 0) return heuristic(s, me);
  const maxing = s.turn === me;
  let best = maxing ? -Infinity : Infinity;
  for (const p of order(s)) {
    const t = clone(s);
    place(t, p);
    const v = minimax(t, depth - 1, alpha, beta, me);
    if (maxing) {
      best = Math.max(best, v);
      alpha = Math.max(alpha, v);
    } else {
      best = Math.min(best, v);
      beta = Math.min(beta, v);
    }
    if (beta <= alpha) break;
  }
  return best;
}
const clone = (s: GState): GState => ({ ...s, cells: [...s.cells] });
/** Kolom tengah dulu → pemangkasan alfa-beta lebih efektif. */
const order = (s: GState) => picks(s).sort((a, b) => Math.abs(a - (s.cols - 1) / 2) - Math.abs(b - (s.cols - 1) / 2));

/** Langkah yang langsung menang, atau menutup kemenangan lawan; null bila tidak ada. */
function winOrBlock(s: GState): number | null {
  for (const who of [s.turn, 1 - s.turn])
    for (const p of picks(s)) {
      const t = clone(s);
      t.turn = who;
      place(t, p);
      if (t.winner === who) return p;
    }
  return null;
}

/** Jumlah balasan lawan yang membuatnya kalah (permainan sempurna) — untuk memilih langkah optimal paling menjebak. */
function traps(t: GState, me: number): number {
  if (t.winner !== null || t.draw) return 0;
  return picks(t).filter((p) => {
    const u = clone(t);
    place(u, p);
    return minimax(u, 9, -Infinity, Infinity, me) > 5000;
  }).length;
}

export function botPick(s: GState): number {
  const lv = s.level ?? 3;
  const all = picks(s);
  if (lv === 1) return any(all);
  if (!s.gravity && lv === 2) return winOrBlock(s) ?? any(all);
  if (s.gravity && blunder(lv)) return winOrBlock(s) ?? any(all);
  const depth = s.gravity ? [1, 2, 4, 6, 7][lv - 1] : 9;
  let best = -Infinity;
  let choice = order(s)[0];
  for (const p of order(s)) {
    const t = clone(s);
    place(t, p);
    let v = minimax(t, depth - 1, -Infinity, Infinity, s.turn);
    // XOX 4–5: di antara langkah sama nilainya, pilih yang paling banyak menjebak; selain itu sedikit acak agar tidak monoton
    if (!s.gravity && lv >= 4 && Math.abs(v) < 5000) v += traps(t, s.turn) * 0.1 + (lv === 4 ? Math.random() * 0.05 : 0);
    else v += Math.random() * 0.5;
    if (v > best) [best, choice] = [v, p];
  }
  return choice;
}

function gridEngine(code: string, name: string, description: string, icon: string, cols: number, rows: number, need: number, gravity: boolean): Engine<GState> {
  return {
    code,
    name,
    description,
    icon,
    menuName: name,
    minPlayers: 2,
    maxPlayers: 2,
    settings: (x) => ({ level: levelOf(x) }),
    init: (seats, cfg) => ({
      players: seats.map((x) => ({ name: x.name, color: x.color })),
      cols,
      rows,
      need,
      gravity,
      cells: Array(cols * rows).fill(-1),
      turn: 0,
      winner: null,
      draw: false,
      line: null,
      lastMove: null,
      moves: 0,
      level: cfg.level as number,
    }),
    act(s, seat, a) {
      if (s.winner !== null || s.draw) fail('Permainan sudah selesai');
      if (s.turn !== seat) fail('Belum giliranmu');
      if (a.type !== 'place') fail('Aksi tidak dikenal');
      const pick = int(a.pick, 0, s.gravity ? s.cols - 1 : s.cells.length - 1, -1);
      if (pick < 0) fail('Pilihan tidak sah');
      place(s, pick);
    },
    bot: (s, seats) => (s.winner === null && !s.draw && seats[s.turn]?.isBot ? { seat: s.turn, action: { type: 'place', pick: botPick(s) } } : null),
    result: (s) => ({ over: s.winner !== null || s.draw, winner: s.winner }),
    resign(s, seat) {
      if (s.winner === null && !s.draw) s.winner = 1 - seat;
    },
  };
}

export const connect4 = gridEngine('connect4', 'Empat Sejajar', 'Jatuhkan koin bergantian, susun 4 sejajar — mendatar, tegak, atau miring.', 'grid-3x3', 7, 6, 4, true);
export const tictactoe = gridEngine('tictactoe', 'XOX', 'Klasik 3×3: tiga sejajar menang. Lawan teman atau bot 5 tingkat (Sulit ke atas tak terkalahkan).', 'hash', 3, 3, 3, false);
