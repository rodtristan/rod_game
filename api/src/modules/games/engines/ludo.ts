// ================================================================
// ludo.ts — Ludo 2–4 pemain: 4 pion per pemain, keluar kandang dengan 6, makan pion lawan (kecuali petak aman),
// 6 / makan / pion sampai rumah = lempar lagi, tiga kali 6 berturut-turut = giliran hangus, harus pas masuk rumah.
// Posisi pion relatif pemain: -1 kandang, 0–50 lintasan utama, 51–55 jalur rumah, 56 rumah.
// Petak lintasan absolut = (slot × 13 + posisi) mod 52; slot = warna (0 merah, 1 hijau, 2 kuning, 3 biru).
// ================================================================
import { any, blunder, fail, int, levelOf, roll, type Engine } from './types';

export const HOME = 56;
export const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];

interface LPlayer {
  name: string;
  color: string;
  slot: number;
  tokens: number[];
  out: boolean;
}
export interface LState {
  players: LPlayer[];
  turn: number;
  phase: 'roll' | 'move' | 'over';
  die: number;
  rollSeq: number;
  sixes: number;
  movable: number[];
  winner: number | null;
  last: { seat: number; token: number; from: number; to: number; captured: { seat: number; token: number }[] } | null;
  log: { seq: number; t: string }[];
  seq: number;
  /** tingkat bot 1–5 */
  level?: number;
}

const log = (s: LState, t: string) => {
  s.seq++;
  s.log.push({ seq: s.seq, t });
  if (s.log.length > 60) s.log.shift();
};
export const abs = (slot: number, p: number) => (slot * 13 + p) % 52;

function movable(s: LState, seat: number): number[] {
  return s.players[seat].tokens.map((p, i) => ((p === -1 ? s.die === 6 : p + s.die <= HOME) ? i : -1)).filter((i) => i >= 0);
}

function nextTurn(s: LState, again: boolean) {
  if (!again || s.players[s.turn].out) {
    do s.turn = (s.turn + 1) % s.players.length;
    while (s.players[s.turn].out);
    s.sixes = 0;
  }
  s.phase = 'roll';
  s.movable = [];
}

function move(s: LState, seat: number, token: number) {
  const me = s.players[seat];
  const from = me.tokens[token];
  const to = from === -1 ? 0 : from + s.die;
  me.tokens[token] = to;
  const captured: { seat: number; token: number }[] = [];
  if (to <= 50 && !SAFE.includes(abs(me.slot, to))) {
    const a = abs(me.slot, to);
    s.players.forEach((o, j) => {
      if (j === seat) return;
      o.tokens.forEach((q, k) => {
        if (q >= 0 && q <= 50 && abs(o.slot, q) === a) {
          o.tokens[k] = -1;
          captured.push({ seat: j, token: k });
        }
      });
    });
  }
  s.last = { seat, token, from, to, captured };
  if (captured.length) log(s, `💥 ${me.name} memakan pion ${captured.map((c) => s.players[c.seat].name).join(', ')}!`);
  if (to === HOME) log(s, `🏠 Pion ${me.name} sampai di rumah.`);
  if (me.tokens.every((p) => p === HOME)) {
    s.phase = 'over';
    s.winner = seat;
    log(s, `🏆 ${me.name} menang!`);
    return;
  }
  nextTurn(s, s.die === 6 || captured.length > 0 || to === HOME);
}

/** Skor langkah untuk bot: makan > masuk rumah > keluar kandang > menghindari bahaya > maju terjauh. */
function score(s: LState, seat: number, token: number): number {
  const me = s.players[seat];
  const from = me.tokens[token];
  const to = from === -1 ? 0 : from + s.die;
  let v = to / 10;
  if (to === HOME) v += 50;
  if (from === -1) v += 30;
  if (to <= 50) {
    const a = abs(me.slot, to);
    const hits = s.players.some((o, j) => j !== seat && o.tokens.some((q) => q >= 0 && q <= 50 && abs(o.slot, q) === a));
    if (hits && !SAFE.includes(a)) v += 80;
    if (SAFE.includes(a)) v += 8;
  }
  if (to > 50) v += 15;
  return v;
}

export const ludo: Engine<LState> = {
  code: 'ludo',
  name: 'Ludo',
  description: 'Balapan 4 pion ke rumah. Keluar dengan angka 6, makan pion lawan, jangan sampai dimakan!',
  icon: 'dices',
  menuName: 'Ludo',
  minPlayers: 2,
  maxPlayers: 4,
  meta: { safe: SAFE, home: HOME },
  settings: (x) => ({ level: levelOf(x) }),
  init(seats, cfg) {
    const slots = seats.length === 2 ? [0, 2] : [0, 1, 2, 3];
    const s: LState = {
      players: seats.map((x, i) => ({ name: x.name, color: x.color, slot: slots[i], tokens: [-1, -1, -1, -1], out: false })),
      turn: 0,
      phase: 'roll',
      die: 1,
      rollSeq: 0,
      sixes: 0,
      movable: [],
      winner: null,
      last: null,
      log: [],
      seq: 0,
      level: cfg.level as number,
    };
    log(s, `Permainan dimulai! Giliran ${s.players[0].name}.`);
    return s;
  },
  act(s, seat, a) {
    if (s.phase === 'over') fail('Permainan sudah selesai');
    if (s.turn !== seat) fail('Belum giliranmu');
    const me = s.players[seat];
    if (a.type === 'roll') {
      if (s.phase !== 'roll') fail('Pilih pion untuk dijalankan');
      s.die = roll();
      s.rollSeq++;
      log(s, `🎲 ${me.name} mendapat ${s.die}.`);
      if (s.die === 6 && ++s.sixes === 3) {
        log(s, `${me.name} mendapat 6 tiga kali — giliran hangus.`);
        return nextTurn(s, false);
      }
      s.movable = movable(s, seat);
      if (!s.movable.length) return nextTurn(s, s.die === 6);
      s.phase = 'move';
      return;
    }
    if (a.type === 'move') {
      if (s.phase !== 'move') fail('Lempar dadu dulu');
      const t = int(a.token, 0, 3, -1);
      if (!s.movable.includes(t)) fail('Pion itu tidak bisa jalan');
      return move(s, seat, t);
    }
    fail('Aksi tidak dikenal');
  },
  bot(s, seats) {
    if (s.phase === 'over' || !seats[s.turn]?.isBot) return null;
    if (s.phase === 'roll') return { seat: s.turn, action: { type: 'roll' } };
    const best = blunder(s.level) ? any(s.movable) : [...s.movable].sort((x, y) => score(s, s.turn, y) - score(s, s.turn, x))[0];
    return { seat: s.turn, action: { type: 'move', token: best } };
  },
  result: (s) => ({ over: s.phase === 'over', winner: s.winner }),
  resign(s, seat) {
    if (s.phase === 'over') return;
    s.players[seat].tokens = [-1, -1, -1, -1];
    s.players[seat].out = true;
    log(s, `${s.players[seat].name} keluar dari permainan.`);
    const left = s.players.map((_, i) => i).filter((i) => !s.players[i].out);
    if (left.length === 1) {
      s.phase = 'over';
      s.winner = left[0];
      return;
    }
    if (s.turn === seat) nextTurn(s, false);
  },
};
