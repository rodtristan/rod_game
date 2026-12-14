// ================================================================
// snakes.ts — Ular Tangga 2–6 pemain, papan 10×10: naik tangga, turun ular, harus pas di 100 (lebih = memantul),
// angka 6 = lempar lagi.
// ================================================================
import { fail, roll, type Engine } from './types';

export const LADDERS: Record<number, number> = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 };
export const SNAKES: Record<number, number> = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };

export interface SState {
  players: { name: string; color: string; pos: number; out: boolean }[];
  turn: number;
  die: number;
  rollSeq: number;
  last: { seat: number; from: number; step: number; to: number; via: 'ladder' | 'snake' | null } | null;
  winner: number | null;
  log: { seq: number; t: string }[];
  seq: number;
}

const log = (s: SState, t: string) => {
  s.seq++;
  s.log.push({ seq: s.seq, t });
  if (s.log.length > 60) s.log.shift();
};
function next(s: SState) {
  do s.turn = (s.turn + 1) % s.players.length;
  while (s.players[s.turn].out);
}

export const snakes: Engine<SState> = {
  code: 'snakes',
  name: 'Ular Tangga',
  description: 'Lempar dadu, naiki tangga, hindari ular. Siapa duluan tepat di petak 100?',
  icon: 'trending-up',
  menuName: 'Ular Tangga',
  minPlayers: 2,
  maxPlayers: 6,
  settings: () => ({}),
  init(seats) {
    const s: SState = {
      players: seats.map((x) => ({ name: x.name, color: x.color, pos: 0, out: false })),
      turn: 0,
      die: 1,
      rollSeq: 0,
      last: null,
      winner: null,
      log: [],
      seq: 0,
    };
    log(s, `Permainan dimulai! Giliran ${s.players[0].name}.`);
    return s;
  },
  act(s, seat, a) {
    if (s.winner !== null) fail('Permainan sudah selesai');
    if (s.turn !== seat) fail('Belum giliranmu');
    if (a.type !== 'roll') fail('Aksi tidak dikenal');
    const p = s.players[seat];
    const d = roll();
    s.die = d;
    s.rollSeq++;
    const from = p.pos;
    let step = from + d;
    if (step > 100) step = 200 - step;
    let to = step;
    let via: 'ladder' | 'snake' | null = null;
    if (LADDERS[step]) [to, via] = [LADDERS[step], 'ladder'];
    else if (SNAKES[step]) [to, via] = [SNAKES[step], 'snake'];
    p.pos = to;
    s.last = { seat, from, step, to, via };
    log(s, `🎲 ${p.name} mendapat ${d} → ${step}${via === 'ladder' ? ` 🪜 naik ke ${to}` : via === 'snake' ? ` 🐍 turun ke ${to}` : ''}.`);
    if (to === 100) {
      s.winner = seat;
      log(s, `🏆 ${p.name} menang!`);
      return;
    }
    if (d !== 6) next(s);
  },
  meta: { ladders: LADDERS, snakes: SNAKES },
  bot: (s, seats) => (s.winner === null && seats[s.turn]?.isBot ? { seat: s.turn, action: { type: 'roll' } } : null),
  result: (s) => ({ over: s.winner !== null, winner: s.winner }),
  resign(s, seat) {
    if (s.winner !== null) return;
    s.players[seat].out = true;
    log(s, `${s.players[seat].name} keluar dari permainan.`);
    const left = s.players.map((_, i) => i).filter((i) => !s.players[i].out);
    if (left.length === 1) s.winner = left[0];
    else if (s.turn === seat) next(s);
  },
};
