// ================================================================
// kilat.ts — Kartu Kilat: permainan kartu "habiskan kartu" (keluarga Crazy Eights), 2–6 pemain
// ================================================================
// Dek 108: 4 warna (r/y/g/b) × [0 ×1, 1–9 ×2, S Lewati ×2, R Balik ×2, D +2 ×2] + 4 W (pilih warna) + 4 F (+4 pilih warna).
// Kode kartu: warna + nilai, mis. 'r7', 'gS', 'bD'; kartu bebas berwarna 'x': 'xW', 'xF'.
// Aturan:
//  - Bandar babak pertama: tiap pemain menarik 1 kartu, angka tertinggi (kartu aksi = 0) jadi bandar; seri → tarik ulang.
//    Babak berikutnya bandar bergeser searah jarum jam. Tiap pemain dibagi 7 kartu; kartu teratas dek dibuka.
//  - Kartu pembuka: F → kembalikan & kocok ulang · W → pemain kiri bandar memilih warna lalu main · S → pemain kiri bandar
//    dilewati · R → arah berbalik, bandar main duluan · D → pemain kiri bandar ambil 2 & dilewati.
//  - Main kartu yang cocok warna / angka / simbol, atau kartu bebas. Tidak bisa / tidak mau → ambil 1 kartu; bila cocok boleh
//    langsung dimainkan, selain itu giliran lewat.
//  - S lewati pemain berikutnya · R balik arah (2 pemain = lewati) · D pemain berikutnya ambil 2 & dilewati (tidak bisa ditumpuk)
//    · W pilih warna · F pilih warna, pemain berikutnya ambil 4 & dilewati — hanya sah bila tidak punya kartu sewarna kartu
//    sebelumnya; pemain berikutnya boleh MENANTANG: terbukti curang → pemain F ambil 4 (penantang main biasa),
//    tidak terbukti → penantang ambil 6 & dilewati.
//  - Sisa 1 kartu wajib berseru "Kilat!". Lupa & ditangkap pemain lain sebelum pemain berikutnya bergerak → ambil 2.
//  - Kartu habis → babak selesai, pemenang babak mendapat poin kartu lawan: angka = nilainya, S/R/D = 20, W/F = 50
//    (kartu D/F terakhir tetap membuat pemain berikutnya mengambil kartu). Pertama mencapai target (bawaan 500) juara.
// ================================================================
import { any, blunder, fail, int, levelOf, shuffle, type Engine, type Seat } from './types';

export type KColor = 'r' | 'y' | 'g' | 'b';
const COLORS: KColor[] = ['r', 'y', 'g', 'b'];
export const COLOR_NAMES: Record<string, string> = { r: 'merah', y: 'kuning', g: 'hijau', b: 'biru' };
const TURN_MS = 30_000;
const CHALLENGE_MS = 15_000;
const HAND_END_MS = 12_000;
/** Jendela menangkap pemain yang lupa berseru (bot menangkap setelah ini; bot pemain berikutnya menunggu sedikit lebih lama). */
const CATCH_MS = 2_500;

interface KPlayer {
  name: string;
  color: string;
  hand: string[];
  score: number;
  /** sudah berseru "Kilat!" untuk sisa kartu terakhirnya */
  called: boolean;
  drawCard: string | null;
}
export interface KState {
  players: KPlayer[];
  deck: string[];
  pile: string[];
  color: KColor;
  dir: 1 | -1;
  turn: number;
  dealer: number;
  phase: 'play' | 'color' | 'challenge' | 'handEnd' | 'over';
  /** kartu yang baru diambil giliran ini dan boleh langsung dimainkan */
  drawn: string | null;
  /** kursi bersisa 1 kartu yang belum berseru — bisa ditangkap sampai pemain berikutnya bergerak */
  pendingCall: number | null;
  callSince: number;
  challenge: { from: number; to: number; legal: boolean; prev: KColor } | null;
  until: number;
  hand: number;
  target: number;
  /** tingkat bot 1–5 */
  level?: number;
  result: { winner: number; points: number; hands: string[][] } | null;
  lastPlay: { seat: number; card: string; seq: number } | null;
  winner: number | null;
  log: { seq: number; t: string }[];
  seq: number;
}

const isWild = (c: string) => c[0] === 'x';
const valueOf = (c: string) => c.slice(1);
export const cardPoints = (c: string) => (isWild(c) ? 50 : /^[SRD]$/.test(valueOf(c)) ? 20 : Number(valueOf(c)));
export function cardName(c: string) {
  if (c === 'xW') return 'Pilih Warna';
  if (c === 'xF') return '+4 Pilih Warna';
  const v = valueOf(c);
  return `${v === 'S' ? 'Lewati' : v === 'R' ? 'Balik' : v === 'D' ? '+2' : v} ${COLOR_NAMES[c[0]]}`;
}

export function buildDeck(): string[] {
  const d: string[] = [];
  for (const c of COLORS) {
    d.push(`${c}0`);
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'S', 'R', 'D']) d.push(`${c}${v}`, `${c}${v}`);
  }
  for (let k = 0; k < 4; k++) d.push('xW', 'xF');
  return d;
}

function log(s: KState, t: string) {
  s.seq++;
  s.log.push({ seq: s.seq, t });
  if (s.log.length > 80) s.log.shift();
}
const step = (s: KState, from: number, k = 1) => (((from + s.dir * k) % s.players.length) + s.players.length) % s.players.length;
const top = (s: KState) => s.pile[s.pile.length - 1];

/** Boleh dimainkan di atas kartu teratas? (F selalu boleh dicoba — sah/tidaknya diuji lewat tantangan.) */
export function playable(s: KState, c: string) {
  if (isWild(c)) return true;
  const t = top(s);
  return c[0] === s.color || (!isWild(t) && valueOf(c) === valueOf(t));
}

/** Ambil 1 kartu dari dek; dek habis → kocok tumpukan buangan (kecuali kartu teratas). */
function takeOne(s: KState): string | null {
  if (!s.deck.length && s.pile.length > 1) {
    s.deck = shuffle(s.pile.splice(0, s.pile.length - 1));
    log(s, '🔀 Dek habis — tumpukan buangan dikocok jadi dek baru.');
  }
  return s.deck.pop() ?? null;
}
function give(s: KState, seat: number, n: number) {
  const p = s.players[seat];
  let got = 0;
  for (let k = 0; k < n; k++) {
    const c = takeOne(s);
    if (!c) break;
    p.hand.push(c);
    got++;
  }
  p.drawCard = null;
  if (p.hand.length > 1) {
    p.called = false;
    if (s.pendingCall === seat) s.pendingCall = null;
  }
  return got;
}

function setTurn(s: KState, seat: number) {
  s.turn = seat;
  s.phase = 'play';
  s.drawn = null;
  s.until = Date.now() + TURN_MS;
}

function chooseDealer(s: KState) {
  let cands = s.players.map((_, i) => i);
  for (let round = 0; cands.length > 1 && round < 20; round++) {
    const deck = shuffle(buildDeck());
    const drawn = cands.map((i) => ({ i, c: deck.pop()! }));
    for (const d of drawn) log(s, `🂠 ${s.players[d.i].name} menarik ${cardName(d.c)} (${isWild(d.c) || /[SRD]/.test(valueOf(d.c)) ? 0 : valueOf(d.c)}).`);
    const val = (c: string) => (isWild(c) || /[SRD]/.test(valueOf(c)) ? 0 : Number(valueOf(c)));
    const best = Math.max(...drawn.map((d) => val(d.c)));
    cands = drawn.filter((d) => val(d.c) === best).map((d) => d.i);
    if (cands.length > 1) log(s, `Seri (${cands.map((i) => s.players[i].name).join(', ')}) — tarik ulang.`);
  }
  s.dealer = cands[0];
  log(s, `👑 ${s.players[s.dealer].name} menjadi bandar.`);
}

function startHand(s: KState) {
  s.hand++;
  s.deck = shuffle(buildDeck());
  s.pile = [];
  s.dir = 1;
  s.result = null;
  s.pendingCall = null;
  s.challenge = null;
  s.lastPlay = null;
  for (const p of s.players) Object.assign(p, { hand: [], called: false, drawCard: null });
  // bagi 7 kartu satu per satu mulai kiri bandar
  for (let r = 0; r < 7; r++) for (let k = 1; k <= s.players.length; k++) s.players[(s.dealer + k) % s.players.length].hand.push(s.deck.pop()!);
  // kartu pembuka; +4 dikembalikan & dek dikocok ulang
  let first = s.deck.pop()!;
  while (first === 'xF') {
    s.deck.push(first);
    shuffle(s.deck);
    log(s, 'Kartu pembuka +4 — dikembalikan, dek dikocok ulang.');
    first = s.deck.pop()!;
  }
  s.pile.push(first);
  s.lastPlay = { seat: -1, card: first, seq: s.seq + 1 };
  const left = (s.dealer + 1) % s.players.length;
  log(s, `🃏 Babak ${s.hand}: bandar ${s.players[s.dealer].name}, 7 kartu tiap pemain. Kartu pembuka: ${cardName(first)}.`);
  if (first === 'xW') {
    s.color = 'r';
    s.turn = left;
    s.phase = 'color';
    s.drawn = null;
    s.until = Date.now() + TURN_MS;
    log(s, `${s.players[left].name} memilih warna pembuka lalu main.`);
    return;
  }
  s.color = first[0] as KColor;
  const v = valueOf(first);
  if (v === 'S') {
    log(s, `${s.players[left].name} dilewati.`);
    setTurn(s, step(s, left));
  } else if (v === 'R') {
    s.dir = -1;
    log(s, `Arah berbalik — bandar ${s.players[s.dealer].name} main duluan.`);
    setTurn(s, s.dealer);
  } else if (v === 'D') {
    give(s, left, 2);
    log(s, `${s.players[left].name} mengambil 2 kartu dan dilewati.`);
    setTurn(s, step(s, left));
  } else setTurn(s, left);
}

function endHand(s: KState, winner: number) {
  const hands = s.players.map((p) => [...p.hand]);
  const points = hands.reduce((a, h, i) => (i === winner ? a : a + h.reduce((b, c) => b + cardPoints(c), 0)), 0);
  s.players[winner].score += points;
  s.result = { winner, points, hands };
  s.pendingCall = null;
  log(s, `🏁 ${s.players[winner].name} menghabiskan kartu! +${points} poin (total ${s.players[winner].score}).`);
  if (s.players[winner].score >= s.target) {
    s.phase = 'over';
    s.winner = winner;
    log(s, `🏆 ${s.players[winner].name} mencapai ${s.target} poin dan menjadi juara!`);
    return;
  }
  s.phase = 'handEnd';
  s.until = Date.now() + HAND_END_MS;
  s.dealer = (s.dealer + 1) % s.players.length;
}

/** Pemain berikutnya mulai bergerak → kesempatan menangkap pemain yang lupa berseru berakhir. */
function closeCatch(s: KState, seat: number) {
  if (s.pendingCall !== null && s.pendingCall !== seat) s.pendingCall = null;
}

function play(s: KState, seat: number, card: string, color: unknown, call: boolean) {
  const p = s.players[seat];
  if (s.drawn && card !== s.drawn) fail('Setelah mengambil kartu, hanya kartu itu yang boleh dimainkan (atau simpan)');
  const k = p.hand.indexOf(card);
  if (k < 0) fail('Kartu itu tidak ada di tanganmu');
  if (!playable(s, card)) fail(`Kartu harus cocok warna ${COLOR_NAMES[s.color]} atau angka/simbol ${cardName(top(s))}`);
  if (isWild(card) && !COLORS.includes(color as KColor)) fail('Pilih warna untuk kartu bebas');
  const prev = s.color;
  // +4 sah hanya bila tidak punya kartu sewarna kartu sebelumnya (dicek sebelum kartu keluar dari tangan)
  const legal4 = card !== 'xF' || !p.hand.some((c) => c[0] === prev);
  p.hand.splice(k, 1);
  s.pile.push(card);
  s.drawn = null;
  s.lastPlay = { seat, card, seq: s.seq + 1 };
  s.color = isWild(card) ? (color as KColor) : (card[0] as KColor);
  log(s, `${p.name} memainkan ${cardName(card)}${isWild(card) ? ` → warna ${COLOR_NAMES[s.color]}` : ''}.`);
  if (p.hand.length === 1) {
    if (call || p.called) {
      p.called = true;
      log(s, `⚡ ${p.name} berseru "Kilat!" — sisa 1 kartu.`);
    } else {
      s.pendingCall = seat;
      s.callSince = Date.now();
    }
  }
  const n = s.players.length;
  const next = step(s, seat);
  const v = valueOf(card);
  if (!p.hand.length) {
    // kartu terakhir +2 / +4 tetap berlaku untuk pemain berikutnya
    if (v === 'D' || card === 'xF') {
      const m = give(s, next, v === 'D' ? 2 : 4);
      log(s, `${s.players[next].name} mengambil ${m} kartu.`);
    }
    return endHand(s, seat);
  }
  if (card === 'xF') {
    s.challenge = { from: seat, to: next, legal: legal4, prev };
    s.phase = 'challenge';
    s.turn = next;
    s.until = Date.now() + CHALLENGE_MS;
    log(s, `${s.players[next].name}: terima +4, atau tantang bila curiga ${p.name} masih punya kartu ${COLOR_NAMES[prev]}.`);
    return;
  }
  if (v === 'S' || (v === 'R' && n === 2)) {
    log(s, `${s.players[next].name} dilewati.`);
    return setTurn(s, step(s, seat, 2));
  }
  if (v === 'R') {
    s.dir = s.dir === 1 ? -1 : 1;
    log(s, `🔄 Arah berbalik (${s.dir === 1 ? 'searah' : 'berlawanan'} jarum jam).`);
    return setTurn(s, step(s, seat));
  }
  if (v === 'D') {
    const m = give(s, next, 2);
    log(s, `${s.players[next].name} mengambil ${m} kartu dan dilewati.`);
    return setTurn(s, step(s, seat, 2));
  }
  setTurn(s, next);
}

// ── bot ────────────────────────────────────────────────────────────
function bestColor(hand: string[]): KColor {
  const cnt = COLORS.map((c) => hand.filter((x) => x[0] === c).length);
  return COLORS[cnt.indexOf(Math.max(...cnt))];
}
function botPlay(s: KState, seat: number): { type: string; [k: string]: unknown } {
  const p = s.players[seat];
  // kadang lupa berseru — makin rendah tingkatnya makin sering lupa
  const call = p.hand.length === 2 && Math.random() < [0.6, 0.8, 0.9, 0.97, 1][(s.level ?? 2) - 1];
  const choose = (c: string) => ({ type: 'play', card: c, color: isWild(c) ? bestColor(p.hand.filter((x) => x !== c)) : undefined, call });
  if (s.drawn) return playable(s, s.drawn) && (s.drawn !== 'xF' || !p.hand.some((c) => c !== s.drawn && c[0] === s.color)) ? choose(s.drawn) : { type: 'pass' };
  const nextCount = s.players[step(s, seat)].hand.length;
  const cands = p.hand.filter((c) => playable(s, c) && (c !== 'xF' || !p.hand.some((x) => x[0] === s.color)));
  if (!cands.length) return { type: 'draw' };
  if (blunder(s.level)) return choose(any(cands));
  const rank = (c: string) => {
    const v = valueOf(c);
    if (c === 'xF') return nextCount <= 2 ? 0 : 9;
    if (c === 'xW') return 8;
    if (/[SRD]/.test(v)) return nextCount <= 2 ? 1 : 4;
    return 5 - Number(v) / 10; // buang angka besar dulu (poin tinggi bila kalah)
  };
  cands.sort((a, b) => rank(a) - rank(b));
  return choose(cands[0]);
}

export const kilat: Engine<KState> = {
  code: 'kilat',
  name: 'Kartu Kilat',
  description: 'Habiskan kartumu! Cocokkan warna atau angka, lewati, balik arah, +2, +4, dan serukan "Kilat!" saat sisa satu kartu.',
  icon: 'zap',
  menuName: 'Kartu Kilat',
  minPlayers: 2,
  maxPlayers: 6,
  settings: (x) => ({ target: int(x?.target, 50, 1000, 500), level: levelOf(x) }),
  init(seats: Seat[], cfg) {
    const s: KState = {
      players: seats.map((x) => ({ name: x.name, color: x.color, hand: [], score: 0, called: false, drawCard: null })),
      deck: [],
      pile: [],
      color: 'r',
      dir: 1,
      turn: 0,
      dealer: 0,
      phase: 'play',
      drawn: null,
      pendingCall: null,
      callSince: 0,
      challenge: null,
      until: 0,
      hand: 0,
      target: cfg.target as number,
      level: cfg.level as number,
      result: null,
      lastPlay: null,
      winner: null,
      log: [],
      seq: 0,
    };
    chooseDealer(s);
    startHand(s);
    return s;
  },
  act(s, seat, a) {
    if (s.phase === 'over') fail('Permainan sudah selesai');
    const p = s.players[seat];
    if (!p) fail('Kamu bukan pemain di meja ini');
    switch (a.type) {
      case 'call': {
        if (s.pendingCall === seat) {
          s.pendingCall = null;
          p.called = true;
          return log(s, `⚡ ${p.name} berseru "Kilat!" — selamat sebelum ketahuan.`);
        }
        if (s.phase === 'play' && s.turn === seat && p.hand.length === 2 && !p.called) {
          p.called = true;
          return log(s, `⚡ ${p.name} bersiap: "Kilat!"`);
        }
        return fail('Seruan hanya saat tersisa 2 kartu di giliranmu, atau 1 kartu yang belum diserukan');
      }
      case 'catch': {
        const t = Number(a.target);
        if (s.pendingCall === null || s.pendingCall !== t || t === seat) fail('Tidak ada yang bisa ditangkap');
        s.pendingCall = null;
        give(s, t, 2);
        return log(s, `🚨 ${p.name} menangkap ${s.players[t].name} yang lupa berseru "Kilat!" — ${s.players[t].name} mengambil 2 kartu.`);
      }
      case 'next':
        if (s.phase !== 'handEnd') fail('Babak belum selesai');
        return startHand(s);
    }
    if (s.turn !== seat) fail('Bukan giliranmu');
    switch (a.type) {
      case 'color':
        if (s.phase !== 'color') fail('Tidak sedang memilih warna');
        if (!COLORS.includes(a.color as KColor)) fail('Warna tidak dikenal');
        s.color = a.color as KColor;
        log(s, `${p.name} memilih warna ${COLOR_NAMES[s.color]}.`);
        return setTurn(s, seat);
      case 'accept':
      case 'challenge': {
        if (s.phase !== 'challenge' || !s.challenge) fail('Tidak ada +4 yang perlu dijawab');
        closeCatch(s, seat);
        const ch = s.challenge!;
        s.challenge = null;
        const from = s.players[ch.from];
        if (a.type === 'accept') {
          give(s, seat, 4);
          log(s, `${p.name} menerima +4: mengambil 4 kartu dan dilewati.`);
          return setTurn(s, step(s, seat));
        }
        if (!ch.legal) {
          give(s, ch.from, 4);
          log(s, `🕵️ Tantangan berhasil! ${from.name} ternyata masih punya kartu ${COLOR_NAMES[ch.prev]} — ${from.name} yang mengambil 4 kartu. ${p.name} tetap main.`);
          return setTurn(s, seat);
        }
        give(s, seat, 6);
        log(s, `🕵️ Tantangan gagal — +4 ${from.name} sah. ${p.name} mengambil 6 kartu dan dilewati.`);
        return setTurn(s, step(s, seat));
      }
      case 'play':
        if (s.phase !== 'play') fail('Belum saatnya memainkan kartu');
        closeCatch(s, seat);
        return play(s, seat, String(a.card), a.color, a.call === true);
      case 'draw': {
        if (s.phase !== 'play') fail('Belum saatnya mengambil kartu');
        if (s.drawn) fail('Kamu sudah mengambil kartu — mainkan atau simpan');
        closeCatch(s, seat);
        if (!give(s, seat, 1)) {
          log(s, `${p.name} tidak bisa mengambil kartu (dek kosong) — giliran lewat.`);
          return setTurn(s, step(s, seat));
        }
        const c = p.hand[p.hand.length - 1];
        if (playable(s, c)) {
          s.drawn = c;
          p.drawCard = c;
          return log(s, `${p.name} mengambil 1 kartu — bisa langsung dimainkan.`);
        }
        log(s, `${p.name} mengambil 1 kartu, giliran lewat.`);
        return setTurn(s, step(s, seat));
      }
      case 'pass':
        if (!s.drawn) fail('Ambil kartu dulu');
        p.drawCard = null;
        log(s, `${p.name} menyimpan kartunya.`);
        return setTurn(s, step(s, seat));
      default:
        fail('Aksi tidak dikenal');
    }
  },
  bot(s, seats) {
    if (s.phase === 'over') return null;
    const allBots = seats.every((x) => x?.isBot);
    const now = allBots ? Infinity : Date.now(); // semua bot: tanpa jeda menunggu
    if (s.phase === 'handEnd') return allBots || now >= s.until ? { seat: s.dealer, action: { type: 'next' } } : null;
    // tangkap pemain yang lupa berseru
    if (s.pendingCall !== null && now - s.callSince >= CATCH_MS) {
      const catcher = seats.findIndex((x, i) => x?.isBot && i !== s.pendingCall);
      if (catcher >= 0) return { seat: catcher, action: { type: 'catch', target: s.pendingCall } };
    }
    const i = s.turn;
    if (seats[i]?.isBot) {
      // beri kesempatan menangkap / berseru sebelum bot pemain berikutnya bergerak
      if (s.pendingCall !== null && s.pendingCall !== i && now - s.callSince < CATCH_MS + 500) return null;
      if (s.phase === 'color') return { seat: i, action: { type: 'color', color: bestColor(s.players[i].hand) } };
      // tingkat tinggi menantang bila penantang terlihat masih punya warna lama (banyak kartu = lebih mungkin curang)
      if (s.phase === 'challenge') {
        const lv = s.level ?? 2;
        const doubt = lv >= 4 ? Math.min(0.7, s.players[s.challenge!.from].hand.length * 0.06) : 0.3;
        return { seat: i, action: { type: Math.random() < doubt ? 'challenge' : 'accept' } };
      }
      return { seat: i, action: botPlay(s, i) };
    }
    if (now < s.until) return null;
    // manusia diam terlalu lama
    if (s.phase === 'color') return { seat: i, action: { type: 'color', color: bestColor(s.players[i].hand) } };
    if (s.phase === 'challenge') return { seat: i, action: { type: 'accept' } };
    return { seat: i, action: { type: s.drawn ? 'pass' : 'draw' } };
  },
  result: (s) => ({ over: s.phase === 'over', winner: s.winner }),
  resign(s, seat) {
    // kursi diambil alih bot oleh server; permainan tetap berjalan
    log(s, `${s.players[seat].name} keluar — kursinya dimainkan bot.`);
  },
  view(s, seat) {
    const me = s.players[seat];
    const reveal = s.phase === 'handEnd' || s.phase === 'over';
    return {
      ...s,
      deck: undefined,
      deckCount: s.deck.length,
      pile: s.pile.slice(-6),
      pileCount: s.pile.length,
      challenge: s.challenge && { from: s.challenge.from, to: s.challenge.to, prev: s.challenge.prev },
      players: s.players.map((p, i) => ({ ...p, hand: i === seat || reveal ? p.hand : undefined, handCount: p.hand.length, drawCard: i === seat ? p.drawCard : null })),
      mine: me && s.phase === 'play' && s.turn === seat ? { playable: me.hand.filter((c) => (s.drawn ? c === s.drawn : playable(s, c))) } : null,
    };
  },
};
