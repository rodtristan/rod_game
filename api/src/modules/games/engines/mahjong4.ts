// ================================================================
// mahjong4.ts — Mahjong 4 pemain (136 ubin, tanpa bunga), lengkap dengan upacara dadu tradisional:
// ================================================================
//  1. Penentuan angin: tiap pemain melempar 2 dadu → tertinggi = Timur (bandar), lalu Selatan, Barat, Utara
//     (searah jarum jam). Nilai seri dilempar ulang.
//  2. Bongkar tembok: bandar melempar 2 dadu → tembok di depan pemain ke-(jumlah) dibongkar di tumpukan ke-(jumlah).
//  3. Pembagian: mulai bandar, searah jarum jam, 4 ubin per ambil × 3 putaran = 12; lalu 1 ubin untuk 3 pemain
//     dan 2 ubin untuk bandar (bandar 14, lainnya 13). Bandar langsung membuang.
//  4. Main: ambil 1 → buang 1. Ubin buangan boleh diklaim: Menang > Kong/Pong (siapa saja) > Chow (hanya pemain
//     sesudahnya). Kong mengambil ubin pengganti dari ujung belakang tembok. Tembok tinggal 14 → seri.
//  Menang = 4 set (pung / kong / urut) + 1 pasang, atau tujuh pasang. Skor = fan × 8 poin.
// ================================================================
// Ubin: m1–m9 karakter (萬) · p1–p9 bulat · s1–s9 bambu · z1–z4 angin T/S/B/U · z5 naga putih · z6 hijau · z7 merah.
// Pemain manusia yang diam melewati batas waktu → dijalankan otomatis (lewat / lempar / buang) lewat bot().
// ================================================================
import { fail, int, roll, shuffle, type Action, type Engine, type Seat } from './types';

export const WIND_NAMES = ['Timur', 'Selatan', 'Barat', 'Utara'];
const ROLL_MS = 20_000;
const CLAIM_MS = 12_000;
const TURN_MS = 40_000;
const HAND_END_MS = 10_000;

export interface Meld {
  kind: 'chow' | 'pong' | 'kong' | 'ckong';
  tiles: string[];
}
export interface MPlayer {
  name: string;
  color: string;
  wind: number | null;
  hand: string[];
  melds: Meld[];
  discards: string[];
  score: number;
  seatRoll: [number, number] | null;
}
type Opt = 'win' | 'kong' | 'pong' | 'chow';
export interface MState {
  phase: 'seat' | 'break' | 'turn' | 'claim' | 'handEnd' | 'over';
  players: MPlayer[];
  order: number[]; // kursi urut Timur → Selatan → Barat → Utara (searah jarum jam)
  hand: number;
  hands: number;
  dealer: number;
  wall: string[];
  front: number; // ubin terambil dari depan (titik bongkar)
  back: number; // ubin pengganti kong dari belakang
  breakRoll: [number, number] | null;
  breakAt: { side: number; stack: number } | null; // sisi = indeks di order, tumpukan dari kanan
  deal: { seat: number; n: number }[];
  dealSeq: number;
  turn: number;
  drawn: string | null;
  last: { seat: number; tile: string } | null;
  claims: Record<number, { opts: Opt[]; chows: string[][]; choice: { type: Opt | 'pass'; use?: string[] } | null }>;
  until: number;
  result: { winner: number | null; from: number | null; self: boolean; fan: { name: string; n: number }[]; points: number; hand: string[]; melds: Meld[] } | null;
  dice: [number, number];
  rollSeq: number;
  winner: number | null;
  log: { seq: number; t: string }[];
  seq: number;
}

export const tileName = (t: string) => {
  const n = Number(t[1]);
  if (t[0] === 'm') return `${n} Karakter`;
  if (t[0] === 'p') return `${n} Bulat`;
  if (t[0] === 's') return `${n} Bambu`;
  return ['Angin Timur', 'Angin Selatan', 'Angin Barat', 'Angin Utara', 'Naga Putih', 'Naga Hijau', 'Naga Merah'][n - 1];
};
const KINDS = [...'mps'].flatMap((u) => Array.from({ length: 9 }, (_, i) => `${u}${i + 1}`)).concat(Array.from({ length: 7 }, (_, i) => `z${i + 1}`));
const sortTiles = (a: string[]) => a.sort((x, y) => KINDS.indexOf(x) - KINDS.indexOf(y));
const count = (a: string[], t: string) => a.filter((x) => x === t).length;
const removeN = (a: string[], t: string, n: number) => {
  for (let k = 0; k < n; k++) {
    const i = a.indexOf(t);
    if (i < 0) fail(`Ubin ${tileName(t)} tidak ada di tanganmu`);
    a.splice(i, 1);
  }
};
const step = (t: string, d: number) => (t[0] !== 'z' && Number(t[1]) + d >= 1 && Number(t[1]) + d <= 9 ? `${t[0]}${Number(t[1]) + d}` : null);

/** Ubin tertutup dapat disusun jadi `sets` set + 1 pasang? */
function decompose(tiles: string[], sets: number): boolean {
  const c = new Map<string, number>();
  for (const t of tiles) c.set(t, (c.get(t) ?? 0) + 1);
  const setsOnly = (left: number): boolean => {
    if (left === 0) return [...c.values()].every((v) => v === 0);
    const t = KINDS.find((k) => (c.get(k) ?? 0) > 0);
    if (!t) return false;
    if (c.get(t)! >= 3) {
      c.set(t, c.get(t)! - 3);
      const ok = setsOnly(left - 1);
      c.set(t, c.get(t)! + 3);
      if (ok) return true;
    }
    const a = step(t, 1);
    const b = step(t, 2);
    if (a && b && (c.get(a) ?? 0) > 0 && (c.get(b) ?? 0) > 0) {
      for (const k of [t, a, b]) c.set(k, c.get(k)! - 1);
      const ok = setsOnly(left - 1);
      for (const k of [t, a, b]) c.set(k, c.get(k)! + 1);
      if (ok) return true;
    }
    return false;
  };
  for (const [t, v] of [...c]) {
    if (v < 2) continue;
    c.set(t, v - 2);
    const ok = setsOnly(sets);
    c.set(t, v);
    if (ok) return true;
  }
  return false;
}
const sevenPairs = (tiles: string[]) => tiles.length === 14 && new Set(tiles).size === 7 && [...new Set(tiles)].every((t) => count(tiles, t) === 2);
export const isWin = (hand: string[], melds: Meld[]) => (melds.length === 0 && sevenPairs(hand)) || (hand.length === 14 - melds.length * 3 && decompose(hand, 4 - melds.length));

const log = (s: MState, t: string) => {
  s.seq++;
  s.log.push({ seq: s.seq, t });
  if (s.log.length > 80) s.log.shift();
};
const nextSeat = (s: MState, seat: number) => s.order[(s.order.indexOf(seat) + 1) % 4];
const liveLeft = (s: MState) => s.wall.length - 14;

/** Fan (nilai) tangan menang. */
function scoreHand(s: MState, seat: number, self: boolean) {
  const p = s.players[seat];
  const all = [...p.hand, ...p.melds.flatMap((m) => m.tiles)];
  const fan: { name: string; n: number }[] = [{ name: 'Menang', n: 1 }];
  if (self) fan.push({ name: 'Ambil sendiri (tsumo)', n: 1 });
  if (p.melds.every((m) => m.kind === 'ckong')) fan.push({ name: 'Tangan tertutup', n: 1 });
  if (p.melds.length === 0 && sevenPairs(p.hand)) fan.push({ name: 'Tujuh pasang', n: 2 });
  else {
    const kinds = new Set(p.hand);
    const pungs = p.melds.every((m) => m.kind !== 'chow') && [...kinds].every((t) => count(p.hand, t) >= 2) && [...kinds].filter((t) => count(p.hand, t) === 2).length === 1;
    if (pungs) fan.push({ name: 'Semua pung', n: 2 });
  }
  const suits = new Set(all.filter((t) => t[0] !== 'z').map((t) => t[0]));
  const honors = all.some((t) => t[0] === 'z');
  if (suits.size === 1 && !honors) fan.push({ name: 'Satu warna murni', n: 4 });
  else if (suits.size === 1 && honors) fan.push({ name: 'Satu warna + kehormatan', n: 2 });
  else if (suits.size === 0) fan.push({ name: 'Semua kehormatan', n: 6 });
  const triplets = [...p.melds.filter((m) => m.kind !== 'chow').map((m) => m.tiles[0]), ...[...new Set(p.hand)].filter((t) => count(p.hand, t) >= 3)];
  for (const t of triplets) {
    if (['z5', 'z6', 'z7'].includes(t)) fan.push({ name: `Pung ${tileName(t)}`, n: 1 });
    if (t === `z${(p.wind ?? 0) + 1}`) fan.push({ name: 'Pung angin sendiri', n: 1 });
    if (t === 'z1') fan.push({ name: 'Pung angin putaran (Timur)', n: 1 });
  }
  for (const m of p.melds) if (m.kind === 'kong' || m.kind === 'ckong') fan.push({ name: 'Kong', n: 1 });
  return fan;
}

function draw(s: MState, seat: number, fromBack = false): boolean {
  if (liveLeft(s) <= 0) {
    endHand(s, null, null, false);
    return false;
  }
  const t = fromBack ? s.wall.pop()! : s.wall.shift()!;
  if (fromBack) s.back++;
  else s.front++;
  s.players[seat].hand.push(t);
  s.drawn = t;
  s.turn = seat;
  s.phase = 'turn';
  s.until = Date.now() + TURN_MS;
  return true;
}

function endHand(s: MState, winner: number | null, from: number | null, self: boolean) {
  s.phase = 'handEnd';
  s.until = Date.now() + HAND_END_MS;
  s.claims = {};
  if (winner === null) {
    s.result = { winner: null, from: null, self: false, fan: [], points: 0, hand: [], melds: [] };
    log(s, '🀫 Tembok habis — tangan ini seri, tidak ada pembayaran.');
  } else {
    const fan = scoreHand(s, winner, self);
    const points = fan.reduce((n, f) => n + f.n, 0) * 8;
    const p = s.players[winner];
    if (self) for (const i of s.order) if (i !== winner) s.players[i].score -= points;
    if (!self && from !== null) s.players[from].score -= points * 3;
    p.score += points * 3;
    s.result = { winner, from, self, fan, points, hand: sortTiles([...p.hand]), melds: p.melds };
    log(s, `🀄 ${p.name} MENANG${self ? ' (ambil sendiri)' : ` dari buangan ${s.players[from!].name}`}! ${fan.map((f) => f.name).join(', ')} → ${points} poin ${self ? 'dari tiap pemain' : `×3 dibayar ${s.players[from!].name}`}.`);
  }
  if (s.hand >= s.hands) {
    s.phase = 'over';
    s.winner = s.order.reduce((w, i) => (s.players[i].score > s.players[w].score ? i : w), s.order[0]);
    log(s, `🎉 Permainan selesai — ${s.players[s.winner].name} juara dengan ${s.players[s.winner].score} poin!`);
  }
}

function startHand(s: MState) {
  s.hand++;
  s.dealer = s.order[(s.hand - 1) % 4];
  for (const p of s.players) Object.assign(p, { hand: [], melds: [], discards: [] });
  s.wall = shuffle([...KINDS.flatMap((k) => [k, k, k, k])]);
  s.front = s.back = 0;
  s.breakRoll = null;
  s.breakAt = null;
  s.deal = [];
  s.last = null;
  s.drawn = null;
  s.claims = {};
  s.result = null;
  s.phase = 'break';
  s.until = Date.now() + ROLL_MS;
  log(s, `🀄 Tangan #${s.hand} dari ${s.hands}. Bandar: ${s.players[s.dealer].name} (${WIND_NAMES[s.players[s.dealer].wind!]}). Bandar melempar dadu untuk membongkar tembok.`);
}

/** Bongkar tembok & bagi: 3 putaran × 4 ubin searah jarum jam dari bandar, lalu 1 ubin pemain lain, 2 ubin bandar. */
function dealTiles(s: MState, d: [number, number]) {
  const total = d[0] + d[1];
  const di = s.order.indexOf(s.dealer);
  s.breakRoll = d;
  s.breakAt = { side: (di + total - 1) % 4, stack: total };
  log(s, `🎲 ${s.players[s.dealer].name} mendapat ${d[0]} + ${d[1]} = ${total}: tembok ${WIND_NAMES[s.players[s.order[s.breakAt.side]].wind!]} dibongkar di tumpukan ke-${total}.`);
  const seats = s.order.map((_, k) => s.order[(di + k) % 4]);
  const take = (seat: number, n: number) => {
    s.players[seat].hand.push(...s.wall.splice(0, n));
    s.front += n;
    s.deal.push({ seat, n });
  };
  for (let r = 0; r < 3; r++) for (const seat of seats) take(seat, 4);
  take(seats[0], 2);
  for (const seat of seats.slice(1)) take(seat, 1);
  for (const p of s.players) sortTiles(p.hand);
  s.dealSeq++;
  s.turn = s.dealer;
  s.drawn = null;
  s.phase = 'turn';
  s.until = Date.now() + TURN_MS;
  log(s, `🀫 Ubin dibagi: 4-4-4 tiap pemain, lalu 1 untuk 3 pemain & 2 untuk bandar. ${s.players[s.dealer].name} membuang pertama.`);
}

function openClaims(s: MState, from: number, tile: string) {
  s.claims = {};
  for (const i of s.order) {
    if (i === from) continue;
    const p = s.players[i];
    const opts: Opt[] = [];
    const chows: string[][] = [];
    if (isWin([...p.hand, tile], p.melds)) opts.push('win');
    if (liveLeft(s) > 0) {
      const c = count(p.hand, tile);
      if (c === 3) opts.push('kong');
      if (c >= 2) opts.push('pong');
      if (i === nextSeat(s, from) && tile[0] !== 'z') {
        for (const [a, b] of [
          [-2, -1],
          [-1, 1],
          [1, 2],
        ]) {
          const x = step(tile, a);
          const y = step(tile, b);
          if (x && y && p.hand.includes(x) && p.hand.includes(y)) chows.push([x, y]);
        }
        if (chows.length) opts.push('chow');
      }
    }
    if (opts.length) s.claims[i] = { opts, chows, choice: null };
  }
  if (!Object.keys(s.claims).length) return void draw(s, nextSeat(s, from));
  s.phase = 'claim';
  s.until = Date.now() + CLAIM_MS;
}

/** Semua yang berhak sudah memilih → jalankan klaim berprioritas tertinggi. */
function resolveClaims(s: MState) {
  const entries = Object.entries(s.claims).map(([k, v]) => [Number(k), v] as const);
  if (entries.some(([, v]) => v.choice === null)) return;
  const from = s.last!.seat;
  const tile = s.last!.tile;
  // urutan duduk sesudah pembuang → menentukan siapa yang didahulukan bila sama-sama menang
  const rank = (i: number) => (s.order.indexOf(i) - s.order.indexOf(from) + 4) % 4;
  const pick = (t: Opt) => entries.filter(([, v]) => v.choice?.type === t).sort((a, b) => rank(a[0]) - rank(b[0]))[0];
  const win = pick('win');
  const take = (seat: number) => {
    s.players[from].discards.pop();
    s.claims = {};
    s.turn = seat;
    s.drawn = null;
  };
  if (win) {
    take(win[0]);
    s.players[win[0]].hand.push(tile);
    return endHand(s, win[0], from, false);
  }
  const big = pick('kong') ?? pick('pong');
  if (big) {
    const [seat, c] = big;
    const p = s.players[seat];
    const n = c.choice!.type === 'kong' ? 3 : 2;
    take(seat);
    removeN(p.hand, tile, n);
    p.melds.push({ kind: n === 3 ? 'kong' : 'pong', tiles: Array(n + 1).fill(tile) });
    log(s, `📣 ${p.name} ${n === 3 ? 'KONG' : 'PONG'} ${tileName(tile)}!`);
    if (n === 3) return void draw(s, seat, true);
    s.phase = 'turn';
    s.until = Date.now() + TURN_MS;
    return;
  }
  const chow = pick('chow');
  if (chow) {
    const [seat, c] = chow;
    const p = s.players[seat];
    const use = c.choice!.use ?? c.chows[0];
    take(seat);
    for (const t of use) removeN(p.hand, t, 1);
    p.melds.push({ kind: 'chow', tiles: sortTiles([...use, tile]) });
    log(s, `📣 ${p.name} CHOW ${sortTiles([...use, tile]).map(tileName).join(' · ')}.`);
    s.phase = 'turn';
    s.until = Date.now() + TURN_MS;
    return;
  }
  s.claims = {};
  draw(s, nextSeat(s, from));
}

// ── bot ──
/** Ubin paling tidak berguna (sedikit kembaran / tetangga; kehormatan tunggal duluan). */
function worstTile(p: MPlayer): string {
  let worst = p.hand[0];
  let low = Infinity;
  for (const t of new Set(p.hand)) {
    let v = count(p.hand, t) * 4;
    for (const [d, w] of [
      [-2, 1],
      [-1, 2],
      [1, 2],
      [2, 1],
    ]) {
      const n = step(t, d);
      if (n) v += Math.min(1, count(p.hand, n)) * w;
    }
    if (t[0] !== 'z') v += 0.5 - Math.abs(5 - Number(t[1])) * 0.05; // ubin tengah lebih luwes
    if (v < low) [low, worst] = [v, t];
  }
  return worst;
}
const lonely = (p: MPlayer, t: string) => t[0] === 'z' || [-2, -1, 1, 2].every((d) => !p.hand.includes(step(t, d) ?? '-'));

function botAction(s: MState, seat: number): Action | null {
  const p = s.players[seat];
  if (s.phase === 'seat') return p.seatRoll ? null : { type: 'roll' };
  if (s.phase === 'break') return seat === s.dealer ? { type: 'roll' } : null;
  if (s.phase === 'claim') {
    const c = s.claims[seat];
    if (!c || c.choice) return null;
    const t = s.last!.tile;
    if (c.opts.includes('win')) return { type: 'win' };
    if (c.opts.includes('kong') && lonely(p, t)) return { type: 'kong' };
    if (c.opts.includes('pong') && lonely(p, t)) return { type: 'pong' };
    return { type: 'pass' };
  }
  if (s.phase === 'turn' && s.turn === seat) {
    if (isWin(p.hand, p.melds)) return { type: 'win' };
    const four = [...new Set(p.hand)].find((t) => count(p.hand, t) === 4);
    if (four && liveLeft(s) > 0) return { type: 'kong', tile: four };
    return { type: 'discard', tile: worstTile(p) };
  }
  return null;
}

export const mahjong4: Engine<MState> = {
  code: 'mahjong4',
  name: 'Mahjong 13 Ubin',
  description: 'Thirteen-Tile Mahjong berempat: dadu tentukan angin & bandar, bagi 12+1 (bandar 12+2), susun 4 set + 1 pasang!',
  icon: 'layers',
  menuName: 'Mahjong 13 Ubin',
  minPlayers: 4,
  maxPlayers: 4,
  settings: (x) => ({ hands: int(x?.hands, 1, 16, 4) }),
  init(seats, cfg) {
    const s: MState = {
      phase: 'seat',
      players: seats.map((x) => ({ name: x.name, color: x.color, wind: null, hand: [], melds: [], discards: [], score: 0, seatRoll: null })),
      order: [],
      hand: 0,
      hands: cfg.hands as number,
      dealer: 0,
      wall: [],
      front: 0,
      back: 0,
      breakRoll: null,
      breakAt: null,
      deal: [],
      dealSeq: 0,
      turn: 0,
      drawn: null,
      last: null,
      claims: {},
      until: Date.now() + ROLL_MS,
      result: null,
      dice: [1, 1],
      rollSeq: 0,
      winner: null,
      log: [],
      seq: 0,
    };
    log(s, '🎲 Semua pemain melempar dadu: angka tertinggi menjadi Timur (bandar), lalu Selatan, Barat, Utara.');
    return s;
  },
  act(s, seat, a) {
    const p = s.players[seat];
    switch (s.phase) {
      case 'over':
        return fail('Permainan sudah selesai');
      case 'seat': {
        if (a.type !== 'roll') fail('Lempar dadu dulu untuk menentukan angin');
        if (p.seatRoll) fail('Kamu sudah melempar — tunggu pemain lain');
        p.seatRoll = [roll(), roll()];
        s.dice = p.seatRoll;
        s.rollSeq++;
        log(s, `🎲 ${p.name} mendapat ${p.seatRoll[0]} + ${p.seatRoll[1]} = ${p.seatRoll[0] + p.seatRoll[1]}.`);
        if (s.players.some((x) => !x.seatRoll)) return;
        const tot = (x: MPlayer) => x.seatRoll![0] + x.seatRoll![1];
        const tied = s.players.filter((x) => s.players.some((y) => y !== x && tot(y) === tot(x)));
        if (tied.length) {
          for (const x of tied) x.seatRoll = null;
          s.until = Date.now() + ROLL_MS;
          return log(s, `🔁 Nilai sama (${tied.map((x) => x.name).join(', ')}) — lempar ulang.`);
        }
        s.order = s.players.map((_, i) => i).sort((x, y) => tot(s.players[y]) - tot(s.players[x]));
        s.order.forEach((i, k) => (s.players[i].wind = k));
        log(s, `🧭 Angin: ${s.order.map((i) => `${s.players[i].name} = ${WIND_NAMES[s.players[i].wind!]}`).join(' · ')}.`);
        return startHand(s);
      }
      case 'break':
        if (a.type !== 'roll') fail('Bandar melempar dadu untuk membongkar tembok');
        if (seat !== s.dealer) fail('Hanya bandar yang melempar dadu bongkar tembok');
        s.dice = [roll(), roll()];
        s.rollSeq++;
        return dealTiles(s, s.dice);
      case 'claim': {
        const c = s.claims[seat];
        if (!c) fail('Kamu tidak bisa mengklaim ubin ini');
        if (c.choice) fail('Kamu sudah memilih');
        if (a.type === 'pass') c.choice = { type: 'pass' };
        else if (['win', 'kong', 'pong', 'chow'].includes(a.type) && c.opts.includes(a.type as Opt)) {
          let use: string[] | undefined;
          if (a.type === 'chow') {
            use = Array.isArray(a.use) ? (a.use as unknown[]).map(String) : c.chows[0];
            if (!c.chows.some((x) => x.join() === use!.join())) fail('Kombinasi chow tidak valid');
          }
          c.choice = { type: a.type as Opt, use };
        } else fail('Pilihan klaim tidak tersedia');
        return resolveClaims(s);
      }
      case 'turn': {
        if (s.turn !== seat) fail('Belum giliranmu');
        if (a.type === 'win') {
          if (!isWin(p.hand, p.melds)) fail('Tanganmu belum lengkap (butuh 4 set + 1 pasang)');
          return endHand(s, seat, null, true);
        }
        if (a.type === 'kong') {
          const t = String(a.tile ?? '');
          const added = p.melds.find((m) => m.kind === 'pong' && m.tiles[0] === t);
          if (count(p.hand, t) === 4) {
            removeN(p.hand, t, 4);
            p.melds.push({ kind: 'ckong', tiles: [t, t, t, t] });
          } else if (added && p.hand.includes(t)) {
            removeN(p.hand, t, 1);
            added.kind = 'kong';
            added.tiles.push(t);
          } else fail('Kong butuh 4 ubin sama (atau pong + ubin ke-4)');
          if (liveLeft(s) <= 0) fail('Tembok hampir habis — tidak bisa kong');
          log(s, `📣 ${p.name} KONG ${tileName(t)} — ambil ubin pengganti.`);
          draw(s, seat, true);
          return;
        }
        if (a.type !== 'discard') fail('Buang satu ubin');
        const t = String(a.tile ?? '');
        removeN(p.hand, t, 1);
        sortTiles(p.hand);
        p.discards.push(t);
        s.last = { seat, tile: t };
        s.drawn = null;
        log(s, `${p.name} membuang ${tileName(t)}.`);
        return openClaims(s, seat, t);
      }
      case 'handEnd':
        if (a.type !== 'next') fail('Tunggu tangan berikutnya');
        return startHand(s);
    }
  },
  bot(s, seats: Seat[]) {
    if (s.phase === 'over') return null;
    const now = Date.now();
    const late = now >= s.until;
    const allBots = seats.every((x) => x.isBot);
    if (s.phase === 'handEnd') return allBots || late ? { seat: s.dealer, action: { type: 'next' } } : null;
    // bot bertindak; manusia yang melewati batas waktu dijalankan otomatis
    const candidates = s.phase === 'seat' ? s.players.map((_, i) => i) : s.phase === 'claim' ? Object.keys(s.claims).map(Number) : s.phase === 'break' ? [s.dealer] : [s.turn];
    for (const i of candidates) {
      if (!seats[i]?.isBot && !late) continue;
      const action = seats[i]?.isBot ? botAction(s, i) : s.phase === 'claim' ? (s.claims[i]?.choice ? null : { type: 'pass' }) : s.phase === 'turn' ? { type: 'discard', tile: s.drawn ?? worstTile(s.players[i]) } : botAction(s, i);
      if (action) return { seat: i, action };
    }
    return null;
  },
  result: (s) => ({ over: s.phase === 'over', winner: s.winner }),
  resign(s, seat) {
    // kursi yang keluar dijalankan bot oleh server (kursi diubah jadi bot) — cukup catat
    log(s, `${s.players[seat].name} keluar; kursinya dimainkan bot.`);
  },
  view(s, seat?: number) {
    const me = seat ?? -1;
    const reveal = s.phase === 'handEnd' || s.phase === 'over';
    const mine = s.players[me];
    const claim = s.claims[me];
    return {
      ...s,
      wall: undefined,
      wallLeft: s.wall.length,
      liveLeft: Math.max(0, liveLeft(s)),
      players: s.players.map((p, i) => ({
        ...p,
        hand: i === me || reveal ? p.hand : [],
        handCount: p.hand.length,
        melds: p.melds.map((m) => (m.kind === 'ckong' && i !== me && !reveal ? { kind: 'ckong', tiles: ['??', m.tiles[0], m.tiles[0], '??'] } : m)),
      })),
      drawn: s.turn === me ? s.drawn : null,
      claims: Object.fromEntries(Object.entries(s.claims).map(([k, v]) => [k, { decided: !!v.choice }])),
      mine: mine
        ? {
            claim: claim && !claim.choice ? { opts: claim.opts, chows: claim.chows } : null,
            canWin: s.phase === 'turn' && s.turn === me && isWin(mine.hand, mine.melds),
            kongs: s.phase === 'turn' && s.turn === me && liveLeft(s) > 0 ? [...new Set(mine.hand)].filter((t) => count(mine.hand, t) === 4 || mine.melds.some((m) => m.kind === 'pong' && m.tiles[0] === t)) : [],
          }
        : null,
    };
  },
};
