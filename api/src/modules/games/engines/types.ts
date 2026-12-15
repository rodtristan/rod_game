// ================================================================
// types.ts — Kontrak engine permainan (murni, tanpa I/O): server memegang state, klien hanya mengirim aksi
// ================================================================
//   init(seats, settings) → state awal · act(state, seat, aksi) memutasi state atau melempar GameError
//   bot(state) → aksi berikutnya milik kursi bot (null = giliran manusia / selesai) — dijalankan server satu langkah per poll
//   result(state) → selesai? pemenang (kursi) · resign(state, seat) → pemain keluar di tengah permainan
// ================================================================
import { randomInt } from 'node:crypto';

export interface Seat {
  userId: string | null;
  name: string;
  isBot: boolean;
  color: string;
}

export type Action = Record<string, unknown> & { type: string };

export interface Engine<S = any> {
  code: string;
  name: string;
  description: string;
  icon: string;
  /** Nama menu (Auth.Menus.MenuName) yang membuka permainan ini — hak akses per role. */
  menuName: string;
  minPlayers: number;
  maxPlayers: number;
  settings(input: Record<string, unknown> | undefined): Record<string, unknown>;
  init(seats: Seat[], settings: Record<string, unknown>): S;
  act(s: S, seat: number, a: Action): void;
  bot(s: S, seats: Seat[]): { seat: number; action: Action } | null;
  result(s: S): { over: boolean; winner: number | null };
  resign(s: S, seat: number): void;
  /** State untuk klien kursi `seat` (-1 = penonton): buang info rahasia (urutan kartu, tangan lawan). */
  view?(s: S, seat: number): unknown;
  /** Data statis untuk klien (papan, kartu) — dikirim sekali. */
  meta?: unknown;
}

export class GameError extends Error {}

export const fail = (msg: string): never => {
  throw new GameError(msg);
};

export const roll = (sides = 6) => randomInt(1, sides + 1);

export function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const int = (v: unknown, min: number, max: number, def: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : def;
};

// ── tingkat bot (sama untuk semua permainan): 1 Mudah · 2 Sedang · 3 Sulit · 4 Sangat Sulit · 5 Ekstrem ──
export const LEVELS = ['Mudah', 'Sedang', 'Sulit', 'Sangat Sulit', 'Ekstrem'];
export const levelOf = (x: Record<string, unknown> | undefined) => int(x?.level, 1, 5, 2);
/** Peluang bot sengaja memilih langkah acak (salah) per tingkat — Ekstrem tidak pernah. */
const BLUNDER = [0.45, 0.22, 0.08, 0.02, 0];
export const blunder = (level: number | undefined) => Math.random() < (BLUNDER[(level ?? 2) - 1] ?? 0.22);
export const any = <T>(a: T[]): T => a[randomInt(0, a.length)];
