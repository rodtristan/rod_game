// ================================================================
// catur.ts — Catur (aturan FIDE) 2 pemain: kursi 0 = Putih (jalan duluan), kursi 1 = Hitam.
// ================================================================
// Lengkap: langkah sah (raja tidak boleh tersisa dalam skak), rokade pendek/panjang (hak rokade, petak dilalui tidak
// diserang), en passant, promosi (pilih Ratu/Benteng/Gajah/Kuda), skak, skakmat, pat (stalemate), remis tiga kali posisi
// sama, aturan 50 langkah, materi tidak cukup, tawaran remis, menyerah.
// Papan: b[r * 8 + c], r = 0 baris 8 (Hitam) … r = 7 baris 1 (Putih). Bidak: KQRBNP Putih, kqrbnp Hitam, '' kosong.
// Bot: negamax alfa-beta (kedalaman = tingkat 1–3) + nilai materi & posisi.
// ================================================================
import { any, blunder, fail, int, levelOf, type Engine, type Seat } from './types';

export interface CMove {
  from: number;
  to: number;
  promo?: string;
}
interface Pos {
  b: string[];
  turn: number;
  castle: string;
  ep: number | null;
}
export interface CState extends Pos {
  players: { name: string; color: string }[];
  level: number;
  half: number;
  full: number;
  /** kunci posisi (untuk remis tiga kali) */
  seen: Record<string, number>;
  last: CMove | null;
  check: boolean;
  history: string[];
  captured: [string[], string[]];
  offer: number | null;
  winner: number | null;
  draw: string | null;
  reason: string | null;
  log: { seq: number; t: string }[];
  seq: number;
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
const NAMES: Record<string, string> = { k: 'Raja', q: 'Ratu', r: 'Benteng', b: 'Gajah', n: 'Kuda', p: 'Pion' };
const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const LINE = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const side = (p: string) => (p ? (p === p.toUpperCase() ? 0 : 1) : -1);
const at = (r: number, c: number) => (r >= 0 && r < 8 && c >= 0 && c < 8 ? r * 8 + c : -1);
export const sq = (i: number) => `${'abcdefgh'[i % 8]}${8 - Math.floor(i / 8)}`;

function parse(fen: string): string[] {
  return fen.split('/').flatMap((row) => [...row].flatMap((ch) => (/\d/.test(ch) ? Array(Number(ch)).fill('') : [ch])));
}

/** Apakah petak `i` diserang oleh pihak `by`? */
export function attacked(b: string[], i: number, by: number): boolean {
  const r = Math.floor(i / 8);
  const c = i % 8;
  const is = (j: number, t: string) => j >= 0 && b[j] && side(b[j]) === by && b[j].toLowerCase() === t;
  const pr = by === 0 ? r + 1 : r - 1; // pion Putih menyerang ke atas (dari baris bawah)
  if (is(at(pr, c - 1), 'p') || is(at(pr, c + 1), 'p')) return true;
  for (const [dr, dc] of KNIGHT) if (is(at(r + dr, c + dc), 'n')) return true;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && is(at(r + dr, c + dc), 'k')) return true;
  for (const [dirs, kinds] of [
    [DIAG, 'bq'],
    [LINE, 'rq'],
  ] as const)
    for (const [dr, dc] of dirs)
      for (let k = 1; ; k++) {
        const j = at(r + dr * k, c + dc * k);
        if (j < 0) break;
        if (b[j]) {
          if (side(b[j]) === by && kinds.includes(b[j].toLowerCase())) return true;
          break;
        }
      }
  return false;
}
const kingAt = (b: string[], s: number) => b.indexOf(s === 0 ? 'K' : 'k');
const inCheck = (p: Pos) => attacked(p.b, kingAt(p.b, p.turn), 1 - p.turn);

/** Langkah semu (belum dicek raja aman). */
function pseudo(p: Pos): CMove[] {
  const out: CMove[] = [];
  const me = p.turn;
  for (let i = 0; i < 64; i++) {
    const pc = p.b[i];
    if (side(pc) !== me) continue;
    const r = Math.floor(i / 8);
    const c = i % 8;
    const t = pc.toLowerCase();
    const add = (j: number) => {
      if (j >= 0 && side(p.b[j]) !== me) out.push({ from: i, to: j });
    };
    if (t === 'p') {
      const dir = me === 0 ? -1 : 1;
      const last = me === 0 ? 0 : 7;
      const push = (j: number) => {
        if (Math.floor(j / 8) === last) for (const q of 'qrbn') out.push({ from: i, to: j, promo: q });
        else out.push({ from: i, to: j });
      };
      const one = at(r + dir, c);
      if (one >= 0 && !p.b[one]) {
        push(one);
        const two = at(r + 2 * dir, c);
        if (r === (me === 0 ? 6 : 1) && !p.b[two]) out.push({ from: i, to: two });
      }
      for (const dc of [-1, 1]) {
        const j = at(r + dir, c + dc);
        if (j < 0) continue;
        if (p.b[j] && side(p.b[j]) !== me) push(j);
        else if (j === p.ep) out.push({ from: i, to: j });
      }
    } else if (t === 'n') for (const [dr, dc] of KNIGHT) add(at(r + dr, c + dc));
    else if (t === 'k') {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) add(at(r + dr, c + dc));
      // rokade: hak masih ada, jalur kosong, raja tidak sedang / tidak melewati / tidak tiba di petak yang diserang
      const home = me === 0 ? 60 : 4;
      const [K, Q] = me === 0 ? ['K', 'Q'] : ['k', 'q'];
      const rook = me === 0 ? 'R' : 'r';
      if (i === home && !attacked(p.b, i, 1 - me)) {
        if (p.castle.includes(K) && p.b[home + 3] === rook && !p.b[home + 1] && !p.b[home + 2] && !attacked(p.b, home + 1, 1 - me) && !attacked(p.b, home + 2, 1 - me)) out.push({ from: i, to: home + 2 });
        if (p.castle.includes(Q) && p.b[home - 4] === rook && !p.b[home - 1] && !p.b[home - 2] && !p.b[home - 3] && !attacked(p.b, home - 1, 1 - me) && !attacked(p.b, home - 2, 1 - me)) out.push({ from: i, to: home - 2 });
      }
    } else
      for (const [dr, dc] of t === 'b' ? DIAG : t === 'r' ? LINE : [...DIAG, ...LINE])
        for (let k = 1; ; k++) {
          const j = at(r + dr * k, c + dc * k);
          if (j < 0) break;
          if (p.b[j]) {
            if (side(p.b[j]) !== me) out.push({ from: i, to: j });
            break;
          }
          out.push({ from: i, to: j });
        }
  }
  return out;
}

/** Posisi baru sesudah langkah m (tidak memutasi p). */
function apply(p: Pos, m: CMove): Pos & { taken: string } {
  const b = [...p.b];
  const pc = b[m.from];
  const t = pc.toLowerCase();
  let taken = b[m.to];
  if (t === 'p' && m.to === p.ep && !taken) {
    const victim = m.to + (p.turn === 0 ? 8 : -8);
    taken = b[victim];
    b[victim] = '';
  }
  b[m.to] = m.promo ? (p.turn === 0 ? m.promo.toUpperCase() : m.promo) : pc;
  b[m.from] = '';
  if (t === 'k' && Math.abs(m.to - m.from) === 2) {
    const [rf, rt] = m.to > m.from ? [m.from + 3, m.from + 1] : [m.from - 4, m.from - 1];
    b[rt] = b[rf];
    b[rf] = '';
  }
  let castle = p.castle;
  const drop = (chars: string) => (castle = [...castle].filter((x) => !chars.includes(x)).join(''));
  if (pc === 'K') drop('KQ');
  if (pc === 'k') drop('kq');
  for (const [i, ch] of [
    [63, 'K'],
    [56, 'Q'],
    [7, 'k'],
    [0, 'q'],
  ] as const)
    if (m.from === i || m.to === i) drop(ch);
  const ep = t === 'p' && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : null;
  return { b, turn: 1 - p.turn, castle, ep, taken };
}

export function legalMoves(p: Pos): CMove[] {
  return pseudo(p).filter((m) => {
    const n = apply(p, m);
    return !attacked(n.b, kingAt(n.b, p.turn), n.turn);
  });
}

/** Notasi aljabar standar (SAN), mis. Nf3, exd5, O-O, e8=Q+, Qh7#. */
function san(p: Pos, m: CMove): string {
  const pc = p.b[m.from];
  const t = pc.toLowerCase();
  let s: string;
  if (t === 'k' && Math.abs(m.to - m.from) === 2) s = m.to > m.from ? 'O-O' : 'O-O-O';
  else {
    const capture = !!p.b[m.to] || (t === 'p' && m.to === p.ep);
    if (t === 'p') s = `${capture ? `${sq(m.from)[0]}x` : ''}${sq(m.to)}${m.promo ? `=${m.promo.toUpperCase()}` : ''}`;
    else {
      const twins = legalMoves(p).filter((o) => o.to === m.to && o.from !== m.from && p.b[o.from] === pc);
      let dis = '';
      if (twins.length) {
        const sameFile = twins.some((o) => o.from % 8 === m.from % 8);
        const sameRank = twins.some((o) => Math.floor(o.from / 8) === Math.floor(m.from / 8));
        dis = !sameFile ? sq(m.from)[0] : !sameRank ? sq(m.from)[1] : sq(m.from);
      }
      s = `${t.toUpperCase()}${dis}${capture ? 'x' : ''}${sq(m.to)}`;
    }
  }
  const n = apply(p, m);
  if (inCheck(n)) s += legalMoves(n).length ? '+' : '#';
  return s;
}

const key = (p: Pos) => `${p.b.map((x) => x || '.').join('')} ${p.turn} ${p.castle} ${p.ep ?? '-'}`;

/** Materi tidak cukup untuk skakmat: K-K, K+B-K, K+N-K, atau hanya gajah di petak sewarna. */
function insufficient(b: string[]): boolean {
  const rest = b.map((x, i) => [x.toLowerCase(), i] as const).filter(([x]) => x && x !== 'k');
  if (!rest.length) return true;
  if (rest.length === 1 && (rest[0][0] === 'b' || rest[0][0] === 'n')) return true;
  return rest.every(([x]) => x === 'b') && new Set(rest.map(([, i]) => (Math.floor(i / 8) + (i % 8)) % 2)).size === 1;
}

const log = (s: CState, t: string) => {
  s.seq++;
  s.log.push({ seq: s.seq, t });
  if (s.log.length > 80) s.log.shift();
};
const COLOR = ['Putih', 'Hitam'];

/** Jalankan langkah sah pada state permainan + cek akhir permainan. */
function play(s: CState, m: CMove) {
  const notation = san(s, m);
  const pc = s.b[m.from].toLowerCase();
  const n = apply(s, m);
  if (n.taken) s.captured[s.turn].push(n.taken);
  const mover = s.turn;
  s.half = pc === 'p' || n.taken ? 0 : s.half + 1;
  if (s.turn === 1) s.full++;
  Object.assign(s, { b: n.b, turn: n.turn, castle: n.castle, ep: n.ep });
  s.last = m;
  s.history.push(notation);
  if (s.offer !== null && s.offer !== mover) s.offer = null; // melangkah = menolak tawaran remis
  const k = key(s);
  s.seen[k] = (s.seen[k] ?? 0) + 1;
  s.check = inCheck(s);
  log(s, `${s.players[mover].name} (${COLOR[mover]}): ${notation}${n.taken ? ` — memakan ${NAMES[n.taken.toLowerCase()]}` : ''}${m.promo ? ` — promosi jadi ${NAMES[m.promo]}` : ''}`);
  const moves = legalMoves(s);
  if (!moves.length) {
    if (s.check) {
      s.winner = mover;
      s.reason = 'Skakmat';
      return log(s, `♚ SKAKMAT! ${s.players[mover].name} (${COLOR[mover]}) menang.`);
    }
    return end(s, 'Pat (stalemate) — tidak ada langkah sah tapi raja tidak diskak');
  }
  if (s.check) log(s, `⚠️ Skak! Raja ${COLOR[s.turn]} harus diselamatkan.`);
  if (s.seen[k] >= 3) return end(s, 'Posisi sama terulang 3 kali');
  if (s.half >= 100) return end(s, 'Aturan 50 langkah (tanpa makan / gerak pion)');
  if (insufficient(s.b)) return end(s, 'Materi tidak cukup untuk skakmat');
}
function end(s: CState, why: string) {
  s.draw = why;
  s.reason = why;
  log(s, `🤝 Remis: ${why}.`);
}

// ── bot ──
const VAL: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
/** Nilai posisi dari sudut pandang pihak yang jalan. */
function evaluate(p: Pos): number {
  let v = 0;
  for (let i = 0; i < 64; i++) {
    const pc = p.b[i];
    if (!pc) continue;
    const t = pc.toLowerCase();
    const w = side(pc);
    const r = w === 0 ? 7 - Math.floor(i / 8) : Math.floor(i / 8); // baris maju dari sisi sendiri 0..7
    const c = i % 8;
    const center = 3.5 - Math.max(Math.abs(3.5 - c), Math.abs(3.5 - Math.floor(i / 8)));
    let x = VAL[t];
    if (t === 'p') x += r * 6 + (c >= 2 && c <= 5 ? r * 2 : 0);
    else if (t === 'n' || t === 'b') x += center * 8 - (r === 0 ? 10 : 0);
    else if (t === 'q') x += center * 2;
    else if (t === 'k') x += r === 0 && (c <= 2 || c >= 6) ? 20 : -r * 6;
    v += w === p.turn ? x : -x;
  }
  return v;
}
const MATE = 100_000;
/** Batas waktu berpikir (fungsi server punya batas ±10 dtk): lewat → pencarian dibatalkan, pakai kedalaman sebelumnya. */
const THINK_MS = 2500;
let deadline = Infinity;
class Timeout extends Error {}
function negamax(p: Pos, depth: number, alpha: number, beta: number): number {
  if (depth > 0 && Date.now() > deadline) throw new Timeout();
  const moves = legalMoves(p);
  if (!moves.length) return inCheck(p) ? -MATE - depth : 0;
  if (depth === 0) return evaluate(p);
  moves.sort((a, b) => (p.b[b.to] ? VAL[p.b[b.to].toLowerCase()] : 0) - (p.b[a.to] ? VAL[p.b[a.to].toLowerCase()] : 0));
  let best = -Infinity;
  for (const m of moves) {
    const v = -negamax(apply(p, m), depth - 1, -beta, -alpha);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}
/** Kedalaman pencarian per tingkat (Mudah → Ekstrem); tingkat rendah juga kadang melangkah acak. */
const DEPTH = [1, 2, 3, 3, 4];
export function botMove(s: CState): CMove {
  const moves = legalMoves(s);
  if (blunder(s.level)) return any(moves);
  const max = DEPTH[(s.level ?? 2) - 1] ?? 2;
  let choice = moves[0];
  deadline = Date.now() + THINK_MS;
  try {
    // pendalaman bertahap: setiap kedalaman yang selesai menggantikan pilihan sebelumnya
    for (let depth = 1; depth <= max; depth++) {
      let best = -Infinity;
      let pick = choice;
      for (const m of moves) {
        const n = apply(s, m);
        // hindari pengulangan bila sedang unggul; sedikit acak agar tidak monoton
        const repeat = (s.seen[key(n)] ?? 0) >= 2 ? -Math.sign(evaluate(s)) * 300 : 0;
        const v = -negamax(n, depth - 1, -Infinity, Infinity) + repeat + Math.random() * 12;
        if (v > best) [best, pick] = [v, m];
      }
      choice = pick;
    }
  } catch (e) {
    if (!(e instanceof Timeout)) throw e;
  } finally {
    deadline = Infinity;
  }
  return choice;
}

export const catur: Engine<CState> = {
  code: 'catur',
  name: 'Catur',
  description: 'Catur klasik aturan FIDE: rokade, en passant, promosi, skakmat, pat & remis. Lawan teman atau bot 5 tingkat.',
  icon: 'crown',
  menuName: 'Catur',
  minPlayers: 2,
  maxPlayers: 2,
  settings: (x) => ({ level: levelOf(x) }),
  init(seats, cfg) {
    const s: CState = {
      players: seats.map((x) => ({ name: x.name, color: x.color })),
      level: cfg.level as number,
      b: parse(START),
      turn: 0,
      castle: 'KQkq',
      ep: null,
      half: 0,
      full: 1,
      seen: {},
      last: null,
      check: false,
      history: [],
      captured: [[], []],
      offer: null,
      winner: null,
      draw: null,
      reason: null,
      log: [],
      seq: 0,
    };
    s.seen[key(s)] = 1;
    log(s, `♟️ ${s.players[0].name} memegang Putih (jalan duluan), ${s.players[1].name} memegang Hitam.`);
    return s;
  },
  act(s, seat, a) {
    if (s.winner !== null || s.draw) fail('Permainan sudah selesai');
    if (a.type === 'offer') {
      if (s.offer !== null) fail('Sudah ada tawaran remis');
      s.offer = seat;
      return log(s, `🤝 ${s.players[seat].name} menawarkan remis.`);
    }
    if (a.type === 'accept' || a.type === 'decline') {
      if (s.offer === null || s.offer === seat) fail('Tidak ada tawaran remis untukmu');
      s.offer = null;
      if (a.type === 'accept') return end(s, 'Disepakati kedua pemain');
      return log(s, `${s.players[seat].name} menolak remis.`);
    }
    if (a.type !== 'move') fail('Aksi tidak dikenal');
    if (s.turn !== seat) fail('Belum giliranmu');
    const from = int(a.from, 0, 63, -1);
    const to = int(a.to, 0, 63, -1);
    const promo = a.promo === undefined ? undefined : String(a.promo);
    const options = legalMoves(s).filter((m) => m.from === from && m.to === to);
    if (!options.length) fail(s.check ? 'Langkah tidak sah — rajamu sedang diskak' : 'Langkah tidak sah');
    const m = options.length > 1 ? options.find((o) => o.promo === (promo ?? 'q')) : options[0];
    if (!m) fail('Pilih promosi: q, r, b, atau n');
    play(s, m!);
  },
  bot(s, seats: Seat[]) {
    if (s.winner !== null || s.draw) return null;
    // tawaran remis ke bot: terima bila sedang kalah jauh
    if (s.offer !== null && seats[1 - s.offer]?.isBot) {
      const me = 1 - s.offer;
      const v = evaluate({ ...s, turn: me });
      return { seat: me, action: { type: v < -250 ? 'accept' : 'decline' } };
    }
    if (!seats[s.turn]?.isBot) return null;
    const m = botMove(s);
    return { seat: s.turn, action: { type: 'move', from: m.from, to: m.to, promo: m.promo } };
  },
  result: (s) => ({ over: s.winner !== null || !!s.draw, winner: s.winner }),
  resign(s, seat) {
    if (s.winner !== null || s.draw) return;
    s.winner = 1 - seat;
    s.reason = `${s.players[seat].name} menyerah`;
    log(s, `🏳️ ${s.players[seat].name} menyerah — ${s.players[1 - seat].name} menang.`);
  },
  view: (s) => ({ ...s, seen: undefined, moves: s.winner === null && !s.draw ? legalMoves(s) : [] }),
};
