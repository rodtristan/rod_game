// ================================================================
// poker.ts — Texas Hold'em No-Limit 2–6 pemain: blind, 4 ronde taruhan (pre-flop/flop/turn/river), side pot, showdown.
// ================================================================
// Kartu: 'As' = As sekop · rank 23456789TJQKA · suit s(♠) h(♥) d(♦) c(♣).
// Habis chip → keluar. Selesai bila tinggal 1 pemain atau sudah `maxHands` tangan (chip terbanyak menang).
// Pemain manusia diam > TURN_MS → otomatis check / fold (dijalankan lewat bot() oleh server) agar meja tidak macet.
// view(s, seat): kartu tangan lawan & urutan dek disembunyikan; kartu dibuka hanya saat showdown.
// ================================================================
import { any, blunder, fail, int, levelOf, shuffle, type Engine, type Seat } from './types';

const RANKS = '23456789TJQKA';
const TURN_MS = 30_000;
const RESULT_MS = 6_000;
export const HAND_NAMES = ['Kartu Tinggi', 'Sepasang', 'Dua Pasang', 'Tris (Three of a Kind)', 'Lurus (Straight)', 'Warna (Flush)', 'Full House', 'Kuartet (Four of a Kind)', 'Straight Flush', 'Royal Flush'];

export interface PPlayer {
  name: string;
  color: string;
  chips: number;
  bet: number; // taruhan di ronde ini
  total: number; // total masuk pot di tangan ini
  folded: boolean;
  allIn: boolean;
  out: boolean;
  acted: boolean;
  cards: string[];
  last: string | null; // aksi terakhir (label di meja)
}
export interface PState {
  players: PPlayer[];
  deck: string[];
  board: string[];
  sb: number;
  bb: number;
  dealer: number;
  street: 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
  phase: 'bet' | 'result' | 'over';
  turn: number;
  currentBet: number;
  minRaise: number;
  hand: number;
  maxHands: number;
  /** tingkat bot 1–5 */
  level?: number;
  turnUntil: number;
  resultUntil: number;
  results: { seat: number; won: number; hand: string | null; best: string[] }[] | null;
  shown: number[]; // kursi yang kartunya dibuka (showdown)
  winner: number | null;
  log: { seq: number; t: string }[];
  seq: number;
}

const rv = (c: string) => RANKS.indexOf(c[0]) + 2;

/** Nilai 5 kartu: kategori×15⁵ + penentu seri (makin besar makin kuat). */
function eval5(cs: string[]): { score: number; cat: number } {
  const vals = cs.map(rv).sort((a, b) => b - a);
  const flush = cs.every((c) => c[1] === cs[0][1]);
  const uniq = [...new Set(vals)];
  let straightHigh = 0;
  if (uniq.length === 5 && vals[0] - vals[4] === 4) straightHigh = vals[0];
  if (uniq.length === 5 && vals[0] === 14 && vals[1] === 5) straightHigh = 5; // A-2-3-4-5
  const cnt = new Map<number, number>();
  for (const v of vals) cnt.set(v, (cnt.get(v) ?? 0) + 1);
  // urut: jumlah kembar lalu nilai
  const groups = [...cnt].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const shape = groups.map((g) => g[1]).join('');
  let cat = 0;
  let tie = groups.map((g) => g[0]);
  if (straightHigh && flush) [cat, tie] = [straightHigh === 14 ? 9 : 8, [straightHigh]];
  else if (shape === '41') cat = 7;
  else if (shape === '32') cat = 6;
  else if (flush) [cat, tie] = [5, vals];
  else if (straightHigh) [cat, tie] = [4, [straightHigh]];
  else if (shape === '311') cat = 3;
  else if (shape === '221') cat = 2;
  else if (shape === '2111') cat = 1;
  const score = Math.min(cat, 8) * 15 ** 5 + tie.reduce((s, v, i) => s + v * 15 ** (4 - i), 0);
  return { score, cat };
}

/** Kombinasi 5 terbaik dari 5–7 kartu. */
export function best(cards: string[]): { score: number; cat: number; cards: string[] } {
  let top = { score: -1, cat: 0, cards: [] as string[] };
  const pick = (from: number, chosen: string[]) => {
    if (chosen.length === 5) {
      const e = eval5(chosen);
      if (e.score > top.score) top = { ...e, cards: chosen };
      return;
    }
    for (let i = from; i <= cards.length - (5 - chosen.length); i++) pick(i + 1, [...chosen, cards[i]]);
  };
  pick(0, []);
  return top;
}

const log = (s: PState, t: string) => {
  s.seq++;
  s.log.push({ seq: s.seq, t });
  if (s.log.length > 80) s.log.shift();
};
const alive = (s: PState) => s.players.map((p, i) => i).filter((i) => !s.players[i].out);
const inHand = (s: PState) => alive(s).filter((i) => !s.players[i].folded);
const canAct = (s: PState) => inHand(s).filter((i) => !s.players[i].allIn);
const pot = (s: PState) => s.players.reduce((n, p) => n + p.total, 0);
const nextFrom = (s: PState, from: number, ok: (i: number) => boolean) => {
  for (let k = 1; k <= s.players.length; k++) {
    const i = (from + k) % s.players.length;
    if (ok(i)) return i;
  }
  return -1;
};

function pay(s: PState, i: number, amount: number) {
  const p = s.players[i];
  const x = Math.min(amount, p.chips);
  p.chips -= x;
  p.bet += x;
  p.total += x;
  if (p.chips === 0) p.allIn = true;
  return x;
}

function startHand(s: PState) {
  s.hand++;
  s.deck = shuffle(RANKS.split('').flatMap((r) => 'shdc'.split('').map((u) => r + u)));
  s.board = [];
  s.results = null;
  s.shown = [];
  for (const p of s.players) Object.assign(p, { bet: 0, total: 0, folded: p.out, allIn: false, acted: false, cards: [], last: null });
  s.dealer = nextFrom(s, s.dealer, (i) => !s.players[i].out);
  const ids = alive(s);
  const heads = ids.length === 2;
  const sbSeat = heads ? s.dealer : nextFrom(s, s.dealer, (i) => !s.players[i].out);
  const bbSeat = nextFrom(s, sbSeat, (i) => !s.players[i].out);
  pay(s, sbSeat, s.sb);
  pay(s, bbSeat, s.bb);
  s.players[sbSeat].last = `SB ${s.sb}`;
  s.players[bbSeat].last = `BB ${s.bb}`;
  for (let r = 0; r < 2; r++) for (const i of ids) s.players[i].cards.push(s.deck.pop()!);
  s.street = 'preflop';
  s.phase = 'bet';
  s.currentBet = s.bb;
  s.minRaise = s.bb;
  log(s, `🃏 Tangan #${s.hand} — dealer ${s.players[s.dealer].name}, small blind ${s.players[sbSeat].name} (${s.sb}), big blind ${s.players[bbSeat].name} (${s.bb}).`);
  setTurn(s, nextFrom(s, bbSeat, (i) => canAct(s).includes(i)));
  if (roundDone(s)) advance(s);
}

function setTurn(s: PState, i: number) {
  s.turn = i;
  s.turnUntil = Date.now() + TURN_MS;
}

/** Ronde selesai: semua yang masih bisa bertaruh sudah bertindak dan taruhannya sama. */
function roundDone(s: PState) {
  const ids = canAct(s);
  if (inHand(s).length <= 1) return true;
  if (ids.length === 0) return true;
  if (ids.length === 1 && s.players[ids[0]].bet >= s.currentBet) return true;
  return ids.every((i) => s.players[i].acted && s.players[i].bet === s.currentBet);
}

function advance(s: PState) {
  if (inHand(s).length === 1) return finish(s);
  for (const p of s.players) Object.assign(p, { bet: 0, acted: false });
  s.currentBet = 0;
  s.minRaise = s.bb;
  const deal = (n: number) => {
    s.deck.pop(); // kartu dibakar
    for (let k = 0; k < n; k++) s.board.push(s.deck.pop()!);
  };
  if (s.street === 'river') return finish(s);
  s.street = s.street === 'preflop' ? 'flop' : s.street === 'flop' ? 'turn' : 'river';
  deal(s.street === 'flop' ? 3 : 1);
  log(s, `${s.street === 'flop' ? '🂠 Flop' : s.street === 'turn' ? '🂠 Turn' : '🂠 River'}: ${s.board.join(' ')}`);
  // tinggal ≤1 pemain yang bisa bertaruh → buka semua kartu sampai river
  if (canAct(s).length <= 1) return advance(s);
  setTurn(s, nextFrom(s, s.dealer, (i) => canAct(s).includes(i)));
}

/** Bagi pot (termasuk side pot) ke tangan terbaik di tiap lapis taruhan. */
function finish(s: PState) {
  const contenders = inHand(s);
  const results = new Map<number, { won: number; hand: string | null; best: string[] }>();
  const showdown = contenders.length > 1;
  const scores = new Map<number, ReturnType<typeof best>>();
  if (showdown) {
    s.street = 'showdown';
    for (const i of contenders) scores.set(i, best([...s.players[i].cards, ...s.board]));
    s.shown = contenders;
  }
  const levels = [...new Set(s.players.map((p) => p.total).filter((t) => t > 0))].sort((a, b) => a - b);
  let prev = 0;
  for (const lv of levels) {
    const amount = s.players.reduce((n, p) => n + Math.max(0, Math.min(p.total, lv) - prev), 0);
    const elig = contenders.filter((i) => s.players[i].total >= lv);
    prev = lv;
    if (!amount) continue;
    // tidak ada yang berhak (semua yang menaruh sampai lapis ini fold) → kembali ke penaruh tertinggi yang masih ikut
    const pool = elig.length ? elig : contenders;
    const top = Math.max(...pool.map((i) => scores.get(i)?.score ?? 0));
    const winners = pool.filter((i) => (scores.get(i)?.score ?? 0) === top);
    const share = Math.floor(amount / winners.length);
    let rest = amount - share * winners.length;
    for (const w of winners) {
      const got = share + (rest-- > 0 ? 1 : 0);
      s.players[w].chips += got;
      const r = results.get(w) ?? { won: 0, hand: null, best: [] };
      r.won += got;
      results.set(w, r);
    }
  }
  s.results = [...results].map(([seat, r]) => {
    const sc = scores.get(seat);
    return { seat, won: r.won, hand: sc ? HAND_NAMES[sc.cat] : null, best: sc?.cards ?? [] };
  });
  for (const r of s.results) log(s, `🏆 ${s.players[r.seat].name} memenangkan ${r.won}${r.hand ? ` dengan ${r.hand}` : ' (lawan fold)'}.`);
  for (const p of s.players) {
    p.total = 0;
    p.bet = 0;
    if (!p.out && p.chips === 0) {
      p.out = true;
      log(s, `💸 ${p.name} kehabisan chip.`);
    }
  }
  s.phase = 'result';
  s.resultUntil = Date.now() + RESULT_MS;
  const left = alive(s);
  if (left.length <= 1 || s.hand >= s.maxHands) {
    s.phase = 'over';
    s.winner = left.reduce((w, i) => (s.players[i].chips > s.players[w].chips ? i : w), left[0]);
    log(s, `🎉 Permainan selesai — ${s.players[s.winner].name} juara dengan ${s.players[s.winner].chips} chip!`);
  }
}

/** Kekuatan perkiraan 0–1 untuk bot. */
function strength(s: PState, i: number) {
  const [a, b] = s.players[i].cards;
  if (s.board.length === 0) {
    const [x, y] = [rv(a), rv(b)].sort((m, n) => n - m);
    let v = (x + y) / 28;
    if (x === y) v = 0.55 + x / 30;
    if (a[1] === b[1]) v += 0.05;
    if (x - y === 1) v += 0.03;
    return Math.min(1, v);
  }
  const me = best([a, b, ...s.board]);
  const boardOnly = s.board.length >= 5 ? best(s.board).cat : -1;
  let v = [0.2, 0.45, 0.65, 0.75, 0.82, 0.86, 0.93, 0.98, 1, 1][me.cat];
  if (me.cat === boardOnly) v = 0.2;
  if (me.cat === 1 && s.board.some((c) => c[0] === a[0] || c[0] === b[0]) === false && a[0] !== b[0]) v = 0.3;
  if (s.board.length < 5) {
    const all = [a, b, ...s.board];
    if ('shdc'.split('').some((u) => all.filter((c) => c[1] === u).length === 4)) v += 0.15;
  }
  return Math.min(1, v);
}

function botMove(s: PState, i: number): Record<string, unknown> & { type: string } {
  const p = s.players[i];
  const toCall = s.currentBet - p.bet;
  const lv = s.level ?? 2;
  // tingkat rendah: kadang asal (ikut / lipat / cek); tingkat tinggi: penilaian kekuatan tangan lebih tajam
  if (blunder(lv)) return toCall === 0 ? { type: 'check' } : any([{ type: 'call' }, { type: 'fold' }]);
  const st = strength(s, i) + (Math.random() - 0.5) * [0.4, 0.25, 0.12, 0.07, 0.04][lv - 1];
  const potNow = pot(s);
  const odds = toCall / (potNow + toCall || 1);
  if (st > 0.8 || (st > 0.6 && Math.random() < 0.25)) {
    const to = s.currentBet + Math.max(s.minRaise, Math.round((potNow * (st > 0.9 ? 1 : 0.6)) / s.bb) * s.bb);
    if (to - p.bet >= p.chips) return { type: 'allin' };
    return { type: 'raise', to };
  }
  if (toCall === 0) return { type: 'check' };
  if (st > odds + 0.08 || toCall <= s.bb / 2) return toCall >= p.chips ? { type: 'allin' } : { type: 'call' };
  return { type: 'fold' };
}

export const poker: Engine<PState> = {
  code: 'poker',
  name: 'Poker Texas',
  description: "Texas Hold'em: 2 kartu di tangan + 5 kartu bersama. Bertaruh, gertak, dan kumpulkan semua chip!",
  icon: 'spade',
  menuName: 'Poker',
  minPlayers: 2,
  maxPlayers: 6,
  settings: (x) => {
    const bb = int(x?.bigBlind, 2, 1000, 20);
    return { startChips: int(x?.startChips, bb * 10, 1_000_000, 1000), bigBlind: bb, maxHands: int(x?.maxHands, 1, 500, 30), level: levelOf(x) };
  },
  init(seats, cfg) {
    const s: PState = {
      players: seats.map((x) => ({ name: x.name, color: x.color, chips: cfg.startChips as number, bet: 0, total: 0, folded: false, allIn: false, out: false, acted: false, cards: [], last: null })),
      deck: [],
      board: [],
      sb: Math.floor((cfg.bigBlind as number) / 2),
      bb: cfg.bigBlind as number,
      dealer: seats.length - 1,
      street: 'preflop',
      phase: 'bet',
      turn: 0,
      currentBet: 0,
      minRaise: 0,
      hand: 0,
      maxHands: cfg.maxHands as number,
      level: cfg.level as number,
      turnUntil: 0,
      resultUntil: 0,
      results: null,
      shown: [],
      winner: null,
      log: [],
      seq: 0,
    };
    startHand(s);
    return s;
  },
  act(s, seat, a) {
    if (s.phase === 'over') fail('Permainan sudah selesai');
    if (a.type === 'next') {
      if (s.phase !== 'result') fail('Tangan belum selesai');
      return startHand(s);
    }
    if (s.phase !== 'bet') fail('Tunggu tangan berikutnya');
    if (s.turn !== seat) fail('Belum giliranmu');
    const p = s.players[seat];
    const toCall = s.currentBet - p.bet;
    switch (a.type) {
      case 'fold':
        p.folded = true;
        p.last = 'Fold';
        log(s, `${p.name} fold.`);
        break;
      case 'check':
        if (toCall > 0) fail(`Tidak bisa check — harus call ${toCall} atau fold`);
        p.last = 'Check';
        log(s, `${p.name} check.`);
        break;
      case 'call': {
        if (toCall <= 0) fail('Tidak ada taruhan untuk di-call — pilih check');
        const x = pay(s, seat, toCall);
        p.last = p.allIn ? `All-in ${p.bet}` : `Call ${x}`;
        log(s, `${p.name} call ${x}${p.allIn ? ' (all-in)' : ''}.`);
        break;
      }
      case 'allin':
        if (p.chips <= 0) fail('Chip sudah habis');
        if (p.bet + p.chips <= s.currentBet) {
          // all-in kurang dari / pas jumlah call = call sebagian (tidak membuka raise)
          const x = pay(s, seat, p.chips);
          p.last = `All-in ${p.bet}`;
          log(s, `${p.name} ALL-IN ${x}.`);
          break;
        }
      // falls through — all-in di atas taruhan sekarang = raise
      case 'raise': {
        const to = a.type === 'allin' ? p.bet + p.chips : int(a.to, 1, 100_000_000, 0);
        if (to <= s.currentBet) fail('Raise harus lebih besar dari taruhan sekarang');
        if (to - p.bet > p.chips) fail('Chip tidak cukup');
        const isAllIn = to - p.bet === p.chips;
        if (to - s.currentBet < s.minRaise && !isAllIn) fail(`Raise minimal ke ${s.currentBet + s.minRaise}`);
        pay(s, seat, to - p.bet);
        if (to - s.currentBet >= s.minRaise) s.minRaise = to - s.currentBet;
        s.currentBet = to;
        for (const i of canAct(s)) if (i !== seat) s.players[i].acted = false;
        p.last = isAllIn ? `All-in ${to}` : `Raise ${to}`;
        log(s, `${p.name} ${isAllIn ? 'ALL-IN' : 'raise'} ke ${to}.`);
        break;
      }
      default:
        fail('Aksi tidak dikenal');
    }
    p.acted = true;
    if (roundDone(s)) advance(s);
    else setTurn(s, nextFrom(s, seat, (i) => canAct(s).includes(i)));
  },
  bot(s, seats: Seat[]) {
    if (s.phase === 'over') return null;
    const allBots = alive(s).every((i) => seats[i]?.isBot);
    if (s.phase === 'result') return allBots || Date.now() >= s.resultUntil ? { seat: s.dealer, action: { type: 'next' } } : null;
    const i = s.turn;
    if (seats[i]?.isBot) return { seat: i, action: botMove(s, i) };
    // manusia diam terlalu lama → check bila bisa, selain itu fold
    if (Date.now() >= s.turnUntil) return { seat: i, action: { type: s.currentBet - s.players[i].bet > 0 ? 'fold' : 'check' } };
    return null;
  },
  result: (s) => ({ over: s.phase === 'over', winner: s.winner }),
  resign(s, seat) {
    const p = s.players[seat];
    if (p.out) return;
    log(s, `${p.name} meninggalkan meja.`);
    p.folded = true;
    p.out = true;
    p.chips = 0;
    const left = alive(s);
    if (left.length <= 1) {
      // pot yang tersisa jatuh ke pemain terakhir
      s.winner = left[0] ?? null;
      if (s.winner !== null) s.players[s.winner].chips += pot(s);
      for (const pl of s.players) Object.assign(pl, { total: 0, bet: 0 });
      s.phase = 'over';
      if (s.winner !== null) log(s, `🎉 ${s.players[s.winner].name} juara!`);
      return;
    }
    if (s.phase === 'bet') {
      if (roundDone(s)) advance(s);
      else if (s.turn === seat) setTurn(s, nextFrom(s, seat, (i) => canAct(s).includes(i)));
    }
  },
  view(s, seat?: number) {
    const me = seat ?? -1;
    const mine = s.players[me];
    let myHand: string | null = null;
    if (mine && mine.cards.length) {
      if (s.board.length >= 3) myHand = HAND_NAMES[best([...mine.cards, ...s.board]).cat];
      else myHand = mine.cards[0][0] === mine.cards[1][0] ? 'Sepasang (pocket pair)' : 'Kartu Tinggi';
    }
    return {
      ...s,
      deck: undefined,
      deckCount: s.deck.length,
      pot: pot(s),
      players: s.players.map((p, i) => ({ ...p, cards: i === me || s.shown.includes(i) ? p.cards : p.cards.map(() => '??') })),
      myHand,
      toCall: mine ? Math.max(0, s.currentBet - mine.bet) : 0,
      minRaiseTo: s.currentBet + s.minRaise,
    };
  },
};
