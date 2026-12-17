// ================================================================
// monopoly.ts — Juragan Nusantara: permainan jual-beli properti (gaya monopoli) dengan papan kota Indonesia
// ================================================================
// Aturan lengkap: dadu ganda (3× ganda → penjara), gaji START, beli / lelang, sewa (grup penuh ×2, rumah 1–4, hotel),
// transportasi & utilitas, pajak, kartu Peluang & Dana Umum (16 + 16), penjara (bayar, kartu, ganda, 3 giliran),
// bangun / jual rumah merata + stok rumah bank, gadai / tebus (bunga 10%), utang & bangkrut (aset ke kreditur),
// tukar-menukar antar pemain, jackpot Parkir Bebas (opsional), batas putaran (pemenang = kekayaan terbesar).
// Fase: turn (lempar / kelola / akhiri) · buy · auction · trade · debt · over. Semua aksi pemain manusia & bot lewat act().
// ================================================================
import { blunder, fail, int, levelOf, roll, shuffle, type Action, type Engine, type Seat } from './types';

type TileType = 'go' | 'property' | 'station' | 'utility' | 'tax' | 'chance' | 'community' | 'jail' | 'parking' | 'gotojail';
export interface Tile {
  i: number;
  type: TileType;
  name: string;
  group?: string;
  price?: number;
  rent?: number[];
  house?: number;
  tax?: number;
}

export const GROUP_COLORS: Record<string, string> = {
  brown: '#92400e',
  sky: '#38bdf8',
  pink: '#db2777',
  orange: '#f97316',
  red: '#dc2626',
  yellow: '#eab308',
  green: '#16a34a',
  navy: '#1e3a8a',
  station: '#334155',
  utility: '#0f766e',
};

const P = (name: string, group: string, price: number, rent: number[], house: number) => ({ type: 'property' as const, name, group, price, rent, house });
const RAW: Omit<Tile, 'i'>[] = [
  { type: 'go', name: 'START' },
  P('Merauke', 'brown', 60, [2, 10, 30, 90, 160, 250], 50),
  { type: 'community', name: 'Dana Umum' },
  P('Sorong', 'brown', 60, [4, 20, 60, 180, 320, 450], 50),
  { type: 'tax', name: 'Pajak Penghasilan', tax: 200 },
  { type: 'station', name: 'Pelabuhan Tanjung Priok', group: 'station', price: 200 },
  P('Kupang', 'sky', 100, [6, 30, 90, 270, 400, 550], 50),
  { type: 'chance', name: 'Peluang' },
  P('Mataram', 'sky', 100, [6, 30, 90, 270, 400, 550], 50),
  P('Denpasar', 'sky', 120, [8, 40, 100, 300, 450, 600], 50),
  { type: 'jail', name: 'Penjara' },
  P('Makassar', 'pink', 140, [10, 50, 150, 450, 625, 750], 100),
  { type: 'utility', name: 'Listrik Negara', group: 'utility', price: 150 },
  P('Manado', 'pink', 140, [10, 50, 150, 450, 625, 750], 100),
  P('Palu', 'pink', 160, [12, 60, 180, 500, 700, 900], 100),
  { type: 'station', name: 'Bandara Soekarno-Hatta', group: 'station', price: 200 },
  P('Balikpapan', 'orange', 180, [14, 70, 200, 550, 750, 950], 100),
  { type: 'community', name: 'Dana Umum' },
  P('Banjarmasin', 'orange', 180, [14, 70, 200, 550, 750, 950], 100),
  P('Pontianak', 'orange', 200, [16, 80, 220, 600, 800, 1000], 100),
  { type: 'parking', name: 'Parkir Bebas' },
  P('Padang', 'red', 220, [18, 90, 250, 700, 875, 1050], 150),
  { type: 'chance', name: 'Peluang' },
  P('Pekanbaru', 'red', 220, [18, 90, 250, 700, 875, 1050], 150),
  P('Palembang', 'red', 240, [20, 100, 300, 750, 925, 1100], 150),
  { type: 'station', name: 'Stasiun Gambir', group: 'station', price: 200 },
  P('Medan', 'yellow', 260, [22, 110, 330, 800, 975, 1150], 150),
  P('Semarang', 'yellow', 260, [22, 110, 330, 800, 975, 1150], 150),
  { type: 'utility', name: 'Air Minum Kota', group: 'utility', price: 150 },
  P('Yogyakarta', 'yellow', 280, [24, 120, 360, 850, 1025, 1200], 150),
  { type: 'gotojail', name: 'Masuk Penjara' },
  P('Malang', 'green', 300, [26, 130, 390, 900, 1100, 1275], 200),
  P('Bandung', 'green', 300, [26, 130, 390, 900, 1100, 1275], 200),
  { type: 'community', name: 'Dana Umum' },
  P('Surabaya', 'green', 320, [28, 150, 450, 1000, 1200, 1400], 200),
  { type: 'station', name: 'Terminal Pulo Gebang', group: 'station', price: 200 },
  { type: 'chance', name: 'Peluang' },
  P('Jakarta Selatan', 'navy', 350, [35, 175, 500, 1100, 1300, 1500], 200),
  { type: 'tax', name: 'Pajak Barang Mewah', tax: 100 },
  P('Jakarta Pusat', 'navy', 400, [50, 200, 600, 1400, 1700, 2000], 200),
];
export const BOARD: Tile[] = RAW.map((t, i) => ({ ...t, i }));
const JAIL = 10;
const OWNABLE = new Set<TileType>(['property', 'station', 'utility']);

type CardFx =
  | { goto: number }
  | { nearest: 'station' | 'utility' }
  | { cash: number }
  | { jailCard: true }
  | { back: number }
  | { jail: true }
  | { repair: [number, number] }
  | { each: number };
interface Card {
  t: string;
  fx: CardFx;
}
export const CARDS: Record<'chance' | 'community', Card[]> = {
  chance: [
    { t: 'Maju ke START. Terima gaji.', fx: { goto: 0 } },
    { t: 'Jalan-jalan ke Jakarta Pusat.', fx: { goto: 39 } },
    { t: 'Maju ke Palembang. Lewat START? Terima gaji.', fx: { goto: 24 } },
    { t: 'Maju ke Makassar. Lewat START? Terima gaji.', fx: { goto: 11 } },
    { t: 'Maju ke transportasi terdekat. Sudah dimiliki? Bayar 2× sewa.', fx: { nearest: 'station' } },
    { t: 'Maju ke transportasi terdekat. Sudah dimiliki? Bayar 2× sewa.', fx: { nearest: 'station' } },
    { t: 'Maju ke utilitas terdekat. Sudah dimiliki? Bayar 10× angka dadu.', fx: { nearest: 'utility' } },
    { t: 'Bank membagikan dividen Rp50.', fx: { cash: 50 } },
    { t: 'Kartu Bebas Penjara — simpan sampai dipakai.', fx: { jailCard: true } },
    { t: 'Mundur 3 langkah.', fx: { back: 3 } },
    { t: 'Ketahuan main hakim sendiri — masuk penjara!', fx: { jail: true } },
    { t: 'Renovasi properti: bayar Rp25 per rumah, Rp100 per hotel.', fx: { repair: [25, 100] } },
    { t: 'Kena tilang ngebut. Bayar Rp15.', fx: { cash: -15 } },
    { t: 'Naik kapal dari Pelabuhan Tanjung Priok. Lewat START? Terima gaji.', fx: { goto: 5 } },
    { t: 'Terpilih jadi ketua RT — traktir warga: bayar Rp50 ke setiap pemain.', fx: { each: -50 } },
    { t: 'Deposito jatuh tempo. Terima Rp150.', fx: { cash: 150 } },
  ],
  community: [
    { t: 'Maju ke START. Terima gaji.', fx: { goto: 0 } },
    { t: 'Bank salah hitung, untungmu. Terima Rp200.', fx: { cash: 200 } },
    { t: 'Biaya dokter gigi. Bayar Rp50.', fx: { cash: -50 } },
    { t: 'Jual saham. Terima Rp50.', fx: { cash: 50 } },
    { t: 'Kartu Bebas Penjara — simpan sampai dipakai.', fx: { jailCard: true } },
    { t: 'Lupa bayar pajak motor — masuk penjara!', fx: { jail: true } },
    { t: 'Arisan cair! Terima Rp100.', fx: { cash: 100 } },
    { t: 'Restitusi pajak. Terima Rp20.', fx: { cash: 20 } },
    { t: 'Hari ulang tahunmu! Terima Rp10 dari setiap pemain.', fx: { each: 10 } },
    { t: 'Asuransi jiwa cair. Terima Rp100.', fx: { cash: 100 } },
    { t: 'Biaya rumah sakit. Bayar Rp100.', fx: { cash: -100 } },
    { t: 'Uang sekolah anak. Bayar Rp50.', fx: { cash: -50 } },
    { t: 'Honor konsultan. Terima Rp25.', fx: { cash: 25 } },
    { t: 'Iuran perbaikan jalan: Rp40 per rumah, Rp115 per hotel.', fx: { repair: [40, 115] } },
    { t: 'Juara lomba panjat pinang 17-an. Terima Rp10.', fx: { cash: 10 } },
    { t: 'Dapat warisan. Terima Rp100.', fx: { cash: 100 } },
  ],
};
type Deck = keyof typeof CARDS;

interface Prop {
  owner: number | null;
  houses: number; // 5 = hotel
  mortgaged: boolean;
}
interface MPlayer {
  name: string;
  color: string;
  token: number;
  isBot: boolean;
  cash: number;
  pos: number;
  inJail: boolean;
  jailTurns: number;
  cards: Deck[];
  out: boolean;
  /** Naik setiap pion berpindah; direct = pindah langsung (penjara / mundur), bukan melangkah petak demi petak. */
  moveSeq: number;
  direct: boolean;
  /** skin dadu pilihan pemain (tampilan saja) */
  dice?: string;
}
interface Offer {
  cash: number;
  tiles: number[];
  cards: number;
}
type Phase = 'turn' | 'buy' | 'auction' | 'trade' | 'debt' | 'over';
export interface MState {
  players: MPlayer[];
  props: Record<number, Prop>;
  turn: number;
  phase: Phase;
  rolled: boolean;
  again: boolean;
  doubles: number;
  dice: [number, number];
  rollSeq: number;
  decks: Record<Deck, number[]>;
  card: { seq: number; deck: Deck; text: string; seat: number } | null;
  auction: { tile: number; high: number; bidder: number | null; active: number[]; turn: number } | null;
  trade: { from: number; to: number; give: Offer; get: Offer } | null;
  debt: { seat: number; amount: number; to: number | null; each?: number[]; why: string } | null;
  resume: Phase;
  bank: { houses: number; hotels: number };
  pot: number;
  round: number;
  settings: { startCash: number; salary: number; maxRounds: number; auction: boolean; jackpot: boolean; currency?: Currency; level?: number; map?: string };
  log: { seq: number; t: string }[];
  seq: number;
  winner: number | null;
}

// Semua uang di state dalam satuan dolar; IDR hanya tampilan (1 USD = Rp18.000), jadi aturan tetap sama.
export type Currency = 'USD' | 'IDR';
export const IDR_PER_USD = 18000;
/** Tema peta & skin dadu — hanya tampilan. 'kupu' eksklusif super admin (dicek di games.ts). */
export const MAPS = ['klasik', 'es', 'hutan', 'kota', 'hujan'];
export const DICE_SKINS = ['klasik', 'sakura', 'berlian', 'kupu'];
export const money = (s: { settings: { currency?: Currency } }, v = 0) =>
  s.settings.currency === 'IDR' ? `Rp${(v * IDR_PER_USD).toLocaleString('id-ID')}` : `$${v.toLocaleString('en-US')}`;
const cardText = (s: MState, t: string) => t.replace(/Rp(\d+)/g, (_, n: string) => money(s, Number(n)));

// ── helpers ──────────────────────────────────────────────────────────
const log = (s: MState, t: string) => {
  s.seq++;
  s.log.push({ seq: s.seq, t });
  if (s.log.length > 80) s.log.splice(0, s.log.length - 80);
};
const alive = (s: MState) => s.players.map((_, i) => i).filter((i) => !s.players[i].out);
const groupTiles = (g: string) => BOARD.filter((t) => t.group === g).map((t) => t.i);
const ownsGroup = (s: MState, seat: number, g: string) => groupTiles(g).every((i) => s.props[i].owner === seat);
const groupHasBuildings = (s: MState, g: string) => groupTiles(g).some((i) => s.props[i].houses > 0);
const unmortgageCost = (i: number) => Math.ceil(((BOARD[i].price ?? 0) / 2) * 1.1);

export function netWorth(s: MState, seat: number): number {
  const p = s.players[seat];
  let w = p.cash;
  for (const [k, pr] of Object.entries(s.props)) {
    if (pr.owner !== seat) continue;
    const t = BOARD[+k];
    w += pr.mortgaged ? (t.price ?? 0) / 2 : (t.price ?? 0);
    w += pr.houses * (t.house ?? 0);
  }
  return w;
}

export function rentOf(s: MState, i: number, diceSum: number, cardMult?: 'station2' | 'utility10'): number {
  const t = BOARD[i];
  const pr = s.props[i];
  if (pr.owner === null || pr.mortgaged) return 0;
  if (t.type === 'property') {
    if (pr.houses > 0) return t.rent![pr.houses];
    return t.rent![0] * (ownsGroup(s, pr.owner, t.group!) ? 2 : 1);
  }
  const n = groupTiles(t.group!).filter((j) => s.props[j].owner === pr.owner).length;
  if (t.type === 'station') return 25 * 2 ** (n - 1) * (cardMult === 'station2' ? 2 : 1);
  return diceSum * (cardMult === 'utility10' || n === 2 ? 10 : 4);
}

function credit(s: MState, seat: number, amount: number) {
  s.players[seat].cash += amount;
}

/** Bayar; uang kurang → fase utang (pemain harus jual / gadai / tukar lalu bayar, atau bangkrut). */
function pay(s: MState, seat: number, amount: number, to: number | null, why: string, each?: number[]) {
  if (amount <= 0) return;
  const p = s.players[seat];
  if (p.cash >= amount) {
    settle(s, seat, amount, to, each);
    return;
  }
  s.debt = { seat, amount, to, each, why };
  s.resume = s.phase === 'debt' ? s.resume : s.phase;
  s.phase = 'debt';
  log(s, `${p.name} kurang uang untuk ${why} (${money(s, amount)}) — jual / gadai aset atau nyatakan bangkrut.`);
}
function settle(s: MState, seat: number, amount: number, to: number | null, each?: number[]) {
  s.players[seat].cash -= amount;
  if (each?.length) for (const j of each) credit(s, j, amount / each.length);
  else if (to !== null) credit(s, to, amount);
  else if (s.settings.jackpot) s.pot += amount;
}

/** Pemain non-giliran (kartu "terima dari setiap pemain"): jual / gadai otomatis, tidak cukup → bangkrut ke penagih. */
function forcePay(s: MState, seat: number, amount: number, to: number) {
  autoRaise(s, seat, amount);
  if (s.players[seat].cash >= amount) settle(s, seat, amount, to);
  else bankrupt(s, seat, to);
}

/** Kumpulkan uang tunai: jual bangunan (merata) lalu gadai properti termurah. */
function autoRaise(s: MState, seat: number, target: number) {
  for (let guard = 0; guard < 200 && s.players[seat].cash < target; guard++) {
    const a = raiseAction(s, seat);
    if (!a) return;
    if (a.type === 'sell') sellBuilding(s, seat, a.tile as number);
    else mortgage(s, seat, a.tile as number);
  }
}
function raiseAction(s: MState, seat: number): Action | null {
  const mine = Object.keys(s.props)
    .map(Number)
    .filter((i) => s.props[i].owner === seat);
  const built = mine.filter((i) => s.props[i].houses > 0 && canSell(s, i));
  if (built.length) return { type: 'sell', tile: built.sort((a, b) => (BOARD[b].house ?? 0) - (BOARD[a].house ?? 0))[0] };
  const m = mine.filter((i) => !s.props[i].mortgaged && !groupHasBuildings(s, BOARD[i].group!));
  if (m.length) return { type: 'mortgage', tile: m.sort((a, b) => (BOARD[a].price ?? 0) - (BOARD[b].price ?? 0))[0] };
  return null;
}

function canSell(s: MState, i: number): boolean {
  const g = groupTiles(BOARD[i].group!);
  const max = Math.max(...g.map((j) => s.props[j].houses));
  const h = s.props[i].houses;
  return h > 0 && h === max && (h !== 5 || s.bank.houses >= 4);
}
function sellBuilding(s: MState, seat: number, i: number) {
  const pr = s.props[i];
  if (pr?.owner !== seat || BOARD[i].type !== 'property') fail('Bukan propertimu');
  if (pr.houses === 0) fail('Tidak ada bangunan di petak ini');
  if (!canSell(s, i)) fail(pr.houses === 5 ? 'Stok rumah bank kurang untuk memecah hotel' : 'Jual bangunan harus merata dalam satu grup');
  if (pr.houses === 5) {
    s.bank.hotels++;
    s.bank.houses -= 4;
  } else s.bank.houses++;
  pr.houses--;
  credit(s, seat, BOARD[i].house! / 2);
  log(s, `${s.players[seat].name} menjual ${pr.houses === 4 ? 'hotel' : 'rumah'} di ${BOARD[i].name} (+${money(s, BOARD[i].house! / 2)}).`);
}
function mortgage(s: MState, seat: number, i: number) {
  const pr = s.props[i];
  if (pr?.owner !== seat) fail('Bukan propertimu');
  if (pr.mortgaged) fail('Sudah digadaikan');
  if (groupHasBuildings(s, BOARD[i].group!)) fail('Jual dulu semua bangunan di grup ini');
  pr.mortgaged = true;
  credit(s, seat, BOARD[i].price! / 2);
  log(s, `${s.players[seat].name} menggadaikan ${BOARD[i].name} (+${money(s, BOARD[i].price! / 2)}).`);
}

function bankrupt(s: MState, seat: number, to: number | null) {
  const p = s.players[seat];
  if (p.out) return;
  // bangunan dijual ke bank setengah harga dulu
  for (const [k, pr] of Object.entries(s.props)) {
    if (pr.owner !== seat || pr.houses === 0) continue;
    const t = BOARD[+k];
    if (pr.houses === 5) s.bank.hotels++;
    else s.bank.houses += pr.houses;
    p.cash += (pr.houses * t.house!) / 2;
    pr.houses = 0;
  }
  for (const pr of Object.values(s.props)) {
    if (pr.owner !== seat) continue;
    if (to !== null) pr.owner = to;
    else Object.assign(pr, { owner: null, mortgaged: false });
  }
  if (to !== null) {
    credit(s, to, Math.max(0, p.cash));
    s.players[to].cards.push(...p.cards);
  } else for (const d of p.cards) s.decks[d].push(CARDS[d].findIndex((c) => 'jailCard' in c.fx));
  p.cash = 0;
  p.cards = [];
  p.out = true;
  log(s, `💥 ${p.name} bangkrut${to !== null ? ` — semua aset untuk ${s.players[to].name}` : ''}.`);
  // bersihkan proses yang melibatkan pemain ini
  if (s.debt?.seat === seat) {
    s.debt = null;
    s.phase = s.resume === 'debt' ? 'turn' : s.resume;
  }
  if (s.auction) {
    s.auction.active = s.auction.active.filter((x) => x !== seat);
    if (s.auction.bidder === seat) s.auction.bidder = null;
    if (s.phase === 'auction') checkAuction(s);
  }
  if (s.trade && (s.trade.from === seat || s.trade.to === seat)) {
    s.trade = null;
    if (s.phase === 'trade') s.phase = s.resume;
  }
  const left = alive(s);
  if (left.length <= 1) {
    finish(s, left[0] ?? null);
    return;
  }
  if (s.turn === seat) {
    s.auction = null;
    s.trade = null;
    s.debt = null;
    nextTurn(s);
  }
}

function finish(s: MState, winner: number | null) {
  s.phase = 'over';
  s.winner = winner;
  s.auction = null;
  s.trade = null;
  s.debt = null;
  if (winner !== null) log(s, `🏆 ${s.players[winner].name} menang dengan kekayaan ${money(s, netWorth(s, winner))}!`);
}

function nextTurn(s: MState) {
  s.doubles = 0;
  s.again = false;
  s.rolled = false;
  const n = s.players.length;
  let j = s.turn;
  for (let k = 0; k < n; k++) {
    j = (j + 1) % n;
    if (!s.players[j].out) break;
  }
  if (j <= s.turn) {
    s.round++;
    if (s.settings.maxRounds > 0 && s.round > s.settings.maxRounds) {
      const best = alive(s).sort((a, b) => netWorth(s, b) - netWorth(s, a))[0];
      log(s, `⏱️ Batas ${s.settings.maxRounds} putaran tercapai.`);
      finish(s, best);
      return;
    }
  }
  s.turn = j;
  s.phase = 'turn';
  log(s, `Giliran ${s.players[j].name}.`);
}

function moveTo(s: MState, seat: number, target: number, passGo: boolean, direct = false) {
  const p = s.players[seat];
  if (passGo && target <= p.pos && target !== p.pos) {
    credit(s, seat, s.settings.salary);
    log(s, `${p.name} melewati START, terima gaji ${money(s, s.settings.salary)}.`);
  }
  p.pos = target;
  p.moveSeq++;
  p.direct = direct;
}

function sendJail(s: MState, seat: number) {
  const p = s.players[seat];
  p.pos = JAIL;
  p.inJail = true;
  p.jailTurns = 0;
  p.moveSeq++;
  p.direct = true;
  s.again = false;
  s.doubles = 0;
  log(s, `🚔 ${p.name} masuk penjara.`);
}

function land(s: MState, seat: number, mult?: 'station2' | 'utility10') {
  const p = s.players[seat];
  const t = BOARD[p.pos];
  const sum = s.dice[0] + s.dice[1];
  if (OWNABLE.has(t.type)) {
    const pr = s.props[t.i];
    if (pr.owner === null) {
      s.phase = 'buy';
      return;
    }
    if (pr.owner === seat) return;
    if (pr.mortgaged) {
      log(s, `${t.name} sedang digadaikan — bebas sewa.`);
      return;
    }
    const rent = rentOf(s, t.i, sum, mult);
    log(s, `${p.name} membayar sewa ${t.name} ${money(s, rent)} ke ${s.players[pr.owner].name}.`);
    pay(s, seat, rent, pr.owner, `sewa ${t.name}`);
    return;
  }
  if (t.type === 'tax') {
    log(s, `${p.name} membayar ${t.name} ${money(s, t.tax)}.`);
    pay(s, seat, t.tax!, null, t.name);
  } else if (t.type === 'gotojail') sendJail(s, seat);
  else if (t.type === 'parking' && s.settings.jackpot && s.pot > 0) {
    log(s, `🎉 ${p.name} mendapat jackpot Parkir Bebas ${money(s, s.pot)}!`);
    credit(s, seat, s.pot);
    s.pot = 0;
  } else if (t.type === 'chance' || t.type === 'community') drawCard(s, seat, t.type);
}

function drawCard(s: MState, seat: number, deck: Deck) {
  const id = s.decks[deck].shift()!;
  const card = CARDS[deck][id];
  const p = s.players[seat];
  s.card = { seq: s.seq + 1, deck, text: cardText(s, card.t), seat };
  log(s, `🃏 ${p.name} mengambil kartu ${deck === 'chance' ? 'Peluang' : 'Dana Umum'}: "${cardText(s, card.t)}"`);
  if ('jailCard' in card.fx) {
    p.cards.push(deck);
    return; // kartu disimpan pemain, tidak kembali ke tumpukan
  }
  s.decks[deck].push(id);
  const fx = card.fx;
  if ('goto' in fx) {
    moveTo(s, seat, fx.goto, true);
    land(s, seat);
  } else if ('nearest' in fx) {
    let i = p.pos;
    do i = (i + 1) % 40;
    while (BOARD[i].type !== fx.nearest);
    moveTo(s, seat, i, true);
    land(s, seat, fx.nearest === 'station' ? 'station2' : 'utility10');
  } else if ('cash' in fx) {
    if (fx.cash > 0) credit(s, seat, fx.cash);
    else pay(s, seat, -fx.cash, null, 'kartu');
  } else if ('back' in fx) {
    moveTo(s, seat, (p.pos + 40 - fx.back) % 40, false, true);
    land(s, seat);
  } else if ('jail' in fx) sendJail(s, seat);
  else if ('repair' in fx) {
    let total = 0;
    for (const pr of Object.values(s.props)) if (pr.owner === seat) total += pr.houses === 5 ? fx.repair[1] : pr.houses * fx.repair[0];
    if (total) pay(s, seat, total, null, 'renovasi');
    else log(s, `${p.name} belum punya bangunan — tidak bayar apa-apa.`);
  } else if ('each' in fx) {
    const others = alive(s).filter((j) => j !== seat);
    if (fx.each > 0) for (const j of others) forcePay(s, j, fx.each, seat);
    else pay(s, seat, -fx.each * others.length, null, 'kartu', others);
  }
}

function checkAuction(s: MState) {
  const a = s.auction!;
  const done = a.active.length === 0 || (a.active.length === 1 && a.bidder === a.active[0]);
  if (!done) {
    if (!a.active.includes(a.turn)) a.turn = a.active[0];
    return;
  }
  const t = BOARD[a.tile];
  if (a.bidder !== null && !s.players[a.bidder].out) {
    s.players[a.bidder].cash -= a.high;
    s.props[a.tile].owner = a.bidder;
    log(s, `🔨 ${t.name} terjual ke ${s.players[a.bidder].name} seharga ${money(s, a.high)}.`);
  } else log(s, `Lelang ${t.name} tanpa penawar.`);
  s.auction = null;
  s.phase = 'turn';
}
function auctionAdvance(s: MState) {
  const a = s.auction!;
  const k = a.active.indexOf(a.turn);
  a.turn = a.active[(k + 1) % a.active.length];
}

function validateOffer(s: MState, seat: number, o: Offer, label: string) {
  const p = s.players[seat];
  if (o.cash > p.cash) fail(`Uang ${label} tidak cukup`);
  if (o.cards > p.cards.length) fail(`Kartu bebas penjara ${label} tidak cukup`);
  for (const i of o.tiles) {
    if (s.props[i]?.owner !== seat) fail(`${BOARD[i]?.name ?? 'Petak'} bukan milik ${label}`);
    if (groupHasBuildings(s, BOARD[i].group!)) fail(`Jual dulu bangunan di grup ${BOARD[i].name}`);
  }
}
function parseOffer(v: unknown): Offer {
  const o = (v ?? {}) as Record<string, unknown>;
  const tiles = Array.isArray(o.tiles) ? [...new Set(o.tiles.map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < 40))] : [];
  return { cash: int(o.cash, 0, 1e7, 0), tiles, cards: int(o.cards, 0, 2, 0) };
}
function transfer(s: MState, from: number, to: number, o: Offer) {
  s.players[from].cash -= o.cash;
  s.players[to].cash += o.cash;
  for (const i of o.tiles) s.props[i].owner = to;
  s.players[to].cards.push(...s.players[from].cards.splice(0, o.cards));
}

function doRoll(s: MState, seat: number) {
  const p = s.players[seat];
  const d: [number, number] = [roll(), roll()];
  s.dice = d;
  s.rollSeq++;
  s.rolled = true;
  s.again = false;
  const sum = d[0] + d[1];
  const dbl = d[0] === d[1];
  log(s, `🎲 ${p.name} melempar ${d[0]} + ${d[1]} = ${sum}${dbl ? ' (ganda!)' : ''}.`);
  if (p.inJail) {
    if (dbl) {
      p.inJail = false;
      p.jailTurns = 0;
      log(s, `${p.name} keluar penjara dengan dadu ganda.`);
    } else {
      p.jailTurns++;
      if (p.jailTurns < 3) return;
      autoRaise(s, seat, 50);
      if (p.cash < 50) {
        bankrupt(s, seat, null);
        return;
      }
      settle(s, seat, 50, null);
      p.inJail = false;
      p.jailTurns = 0;
      log(s, `${p.name} wajib membayar denda ${money(s, 50)} setelah 3 giliran di penjara.`);
    }
  } else if (dbl) {
    s.doubles++;
    if (s.doubles >= 3) {
      log(s, `${p.name} melempar ganda 3× berturut-turut!`);
      sendJail(s, seat);
      return;
    }
    s.again = true;
  }
  moveTo(s, seat, (p.pos + sum) % 40, true);
  land(s, seat);
  if (p.inJail) s.again = false;
}

// ── aksi ─────────────────────────────────────────────────────────────
function act(s: MState, seat: number, a: Action) {
  if (s.phase === 'over') fail('Permainan sudah selesai');
  const p = s.players[seat];
  if (!p || p.out) fail('Kamu sudah tidak ikut bermain');
  const myTurn = s.turn === seat;
  const tile = Number(a.tile);
  switch (a.type) {
    case 'dice':
      p.dice = DICE_SKINS.includes(a.skin as string) ? (a.skin as string) : fail('Skin dadu tidak dikenal');
      return;
    case 'roll':
      if (!myTurn || s.phase !== 'turn') fail('Bukan saatnya melempar dadu');
      if (s.rolled && !s.again) fail('Kamu sudah melempar dadu');
      return doRoll(s, seat);
    case 'payBail':
      if (!myTurn || s.phase !== 'turn' || !p.inJail || s.rolled) fail('Tidak bisa membayar denda sekarang');
      if (p.cash < 50) fail('Uang tidak cukup');
      settle(s, seat, 50, null);
      p.inJail = false;
      p.jailTurns = 0;
      return log(s, `${p.name} membayar denda ${money(s, 50)} dan bebas dari penjara.`);
    case 'useCard': {
      if (!myTurn || s.phase !== 'turn' || !p.inJail || s.rolled) fail('Tidak bisa memakai kartu sekarang');
      const d = p.cards.shift() ?? fail('Kamu tidak punya kartu bebas penjara');
      s.decks[d].push(CARDS[d].findIndex((c) => 'jailCard' in c.fx));
      p.inJail = false;
      p.jailTurns = 0;
      return log(s, `${p.name} memakai Kartu Bebas Penjara.`);
    }
    case 'buy': {
      if (!myTurn || s.phase !== 'buy') fail('Tidak ada properti untuk dibeli');
      const t = BOARD[p.pos];
      if (p.cash < t.price!) fail('Uang tidak cukup — tolak untuk melelang');
      p.cash -= t.price!;
      s.props[t.i].owner = seat;
      s.phase = 'turn';
      return log(s, `🏠 ${p.name} membeli ${t.name} seharga ${money(s, t.price)}.`);
    }
    case 'decline': {
      if (!myTurn || s.phase !== 'buy') fail('Tidak ada properti untuk ditolak');
      const t = BOARD[p.pos];
      if (!s.settings.auction) {
        s.phase = 'turn';
        return log(s, `${p.name} tidak membeli ${t.name}.`);
      }
      const order = alive(s);
      const k = order.indexOf(seat);
      const active = [...order.slice(k + 1), ...order.slice(0, k + 1)];
      s.auction = { tile: t.i, high: 0, bidder: null, active, turn: active[0] };
      s.phase = 'auction';
      return log(s, `🔨 ${t.name} dilelang! Penawaran dimulai.`);
    }
    case 'bid': {
      const au = s.auction;
      if (s.phase !== 'auction' || !au || au.turn !== seat) fail('Belum giliranmu menawar');
      const amount = int(a.amount, 1, 1e7, 0);
      if (amount <= au!.high) fail(`Tawaran harus lebih dari ${money(s, au!.high)}`);
      if (amount > p.cash) fail('Uang tidak cukup');
      au!.high = amount;
      au!.bidder = seat;
      log(s, `${p.name} menawar ${money(s, amount)}.`);
      auctionAdvance(s);
      return checkAuction(s);
    }
    case 'pass': {
      const au = s.auction;
      if (s.phase !== 'auction' || !au || au.turn !== seat) fail('Belum giliranmu');
      const k = au!.active.indexOf(seat);
      au!.active.splice(k, 1);
      log(s, `${p.name} mundur dari lelang.`);
      if (au!.active.length) au!.turn = au!.active[k % au!.active.length];
      return checkAuction(s);
    }
    case 'build': {
      if (!myTurn || s.phase !== 'turn') fail('Bangun hanya saat giliranmu');
      const t = BOARD[tile];
      const pr = s.props[tile];
      if (!t || t.type !== 'property' || pr.owner !== seat) fail('Bukan propertimu');
      if (!ownsGroup(s, seat, t.group!)) fail('Kuasai semua kota segrup dulu');
      const g = groupTiles(t.group!);
      if (g.some((j) => s.props[j].mortgaged)) fail('Ada kota segrup yang masih digadaikan');
      if (pr.houses >= 5) fail('Sudah ada hotel');
      if (pr.houses > Math.min(...g.map((j) => s.props[j].houses))) fail('Bangun harus merata dalam satu grup');
      if (p.cash < t.house!) fail('Uang tidak cukup');
      if (pr.houses === 4) {
        if (s.bank.hotels < 1) fail('Stok hotel bank habis');
        s.bank.hotels--;
        s.bank.houses += 4;
      } else {
        if (s.bank.houses < 1) fail('Stok rumah bank habis');
        s.bank.houses--;
      }
      pr.houses++;
      p.cash -= t.house!;
      return log(s, `🏗️ ${p.name} membangun ${pr.houses === 5 ? 'hotel' : `rumah ke-${pr.houses}`} di ${t.name}.`);
    }
    case 'sell':
    case 'mortgage':
      if (!((myTurn && s.phase === 'turn') || (s.phase === 'debt' && s.debt?.seat === seat))) fail('Hanya saat giliranmu');
      return a.type === 'sell' ? sellBuilding(s, seat, tile) : mortgage(s, seat, tile);
    case 'unmortgage': {
      if (!myTurn || s.phase !== 'turn') fail('Tebus hanya saat giliranmu');
      const pr = s.props[tile];
      if (pr?.owner !== seat || !pr.mortgaged) fail('Properti ini tidak sedang digadaikan');
      const cost = unmortgageCost(tile);
      if (p.cash < cost) fail('Uang tidak cukup');
      p.cash -= cost;
      pr.mortgaged = false;
      return log(s, `${p.name} menebus ${BOARD[tile].name} (${money(s, cost)}).`);
    }
    case 'payDebt': {
      const d = s.debt;
      if (s.phase !== 'debt' || d?.seat !== seat) fail('Tidak ada utang');
      if (p.cash < d!.amount) fail(`Uang belum cukup (perlu ${money(s, d!.amount)})`);
      settle(s, seat, d!.amount, d!.to, d!.each);
      log(s, `${p.name} melunasi ${d!.why} ${money(s, d!.amount)}.`);
      s.debt = null;
      s.phase = s.resume;
      return;
    }
    case 'bankrupt':
      return bankrupt(s, seat, s.phase === 'debt' && s.debt?.seat === seat && !s.debt.each ? s.debt.to : null);
    case 'trade': {
      if (!myTurn || s.phase !== 'turn') fail('Tawarkan tukar saat giliranmu');
      const to = int(a.to, 0, s.players.length - 1, -1);
      if (to < 0 || to === seat || s.players[to].out) fail('Pilih pemain lain');
      const give = parseOffer(a.give);
      const get = parseOffer(a.get);
      if (!give.cash && !give.tiles.length && !give.cards && !get.cash && !get.tiles.length && !get.cards) fail('Tawaran kosong');
      validateOffer(s, seat, give, 'kamu');
      validateOffer(s, to, get, s.players[to].name);
      s.trade = { from: seat, to, give, get };
      s.resume = 'turn';
      s.phase = 'trade';
      return log(s, `🤝 ${p.name} menawarkan tukar-menukar ke ${s.players[to].name}.`);
    }
    case 'accept':
    case 'reject':
    case 'cancel': {
      const tr = s.trade;
      if (s.phase !== 'trade' || !tr) fail('Tidak ada tawaran');
      if (a.type === 'cancel' ? tr!.from !== seat : tr!.to !== seat) fail('Bukan tawaran untukmu');
      if (a.type === 'accept') {
        validateOffer(s, tr!.from, tr!.give, s.players[tr!.from].name);
        validateOffer(s, tr!.to, tr!.get, 'kamu');
        transfer(s, tr!.from, tr!.to, tr!.give);
        transfer(s, tr!.to, tr!.from, tr!.get);
        // properti tergadai berpindah tangan: penerima membayar bunga 10% (dari uang yang ada, minimal 0)
        for (const [o, rcv] of [
          [tr!.give, tr!.to],
          [tr!.get, tr!.from],
        ] as const)
          for (const i of o.tiles)
            if (s.props[i].mortgaged) s.players[rcv].cash = Math.max(0, s.players[rcv].cash - Math.ceil(BOARD[i].price! * 0.05));
        log(s, `✅ ${s.players[tr!.to].name} menerima tawaran ${s.players[tr!.from].name}.`);
      } else log(s, a.type === 'reject' ? `❌ ${p.name} menolak tawaran.` : `${p.name} membatalkan tawaran.`);
      s.trade = null;
      s.phase = s.resume;
      return;
    }
    case 'end':
      if (!myTurn || s.phase !== 'turn') fail('Belum bisa mengakhiri giliran');
      if (!s.rolled || s.again) fail(s.again ? 'Dadu ganda — lempar lagi!' : 'Lempar dadu dulu');
      return nextTurn(s);
    default:
      fail('Aksi tidak dikenal');
  }
}

// ── bot ──────────────────────────────────────────────────────────────
function completesGroup(s: MState, seat: number, i: number): boolean {
  const g = BOARD[i].group;
  return !!g && groupTiles(g).every((j) => j === i || s.props[j].owner === seat);
}
/** Nilai petak bagi `seat`: yang melengkapi grup jauh lebih berharga. */
const tileValue = (s: MState, seat: number, i: number) => (BOARD[i].price ?? 0) * (completesGroup(s, seat, i) ? 2.5 : 1);
function improve(s: MState, seat: number): Action | null {
  const p = s.players[seat];
  const mine = Object.keys(s.props)
    .map(Number)
    .filter((i) => s.props[i].owner === seat);
  const um = mine.find((i) => s.props[i].mortgaged && p.cash - unmortgageCost(i) > 500);
  if (um !== undefined) return { type: 'unmortgage', tile: um };
  const buildable = mine
    .filter((i) => {
      const t = BOARD[i];
      if (t.type !== 'property' || !ownsGroup(s, seat, t.group!)) return false;
      const g = groupTiles(t.group!);
      const pr = s.props[i];
      return (
        !g.some((j) => s.props[j].mortgaged) &&
        pr.houses < 5 &&
        pr.houses === Math.min(...g.map((j) => s.props[j].houses)) &&
        p.cash - t.house! > 250 &&
        (pr.houses === 4 ? s.bank.hotels > 0 : s.bank.houses > 0)
      );
    })
    .sort((a, b) => s.props[a].houses - s.props[b].houses || (BOARD[b].price ?? 0) - (BOARD[a].price ?? 0));
  return buildable.length ? { type: 'build', tile: buildable[0] } : null;
}

function bot(s: MState, seats: Seat[]): { seat: number; action: Action } | null {
  if (s.phase === 'over') return null;
  const actor = s.phase === 'auction' ? s.auction!.turn : s.phase === 'trade' ? s.trade!.to : s.phase === 'debt' ? s.debt!.seat : s.turn;
  if (!seats[actor]?.isBot) return null;
  const p = s.players[actor];
  const go = (action: Action) => ({ seat: actor, action });
  const lv = s.settings.level ?? 2;
  const slip = blunder(lv); // tingkat rendah: kadang keputusan buruk (lewatkan beli / lelang / bangun)
  switch (s.phase) {
    case 'debt':
      if (p.cash >= s.debt!.amount) return go({ type: 'payDebt' });
      return go(raiseAction(s, actor) ?? { type: 'bankrupt' });
    case 'trade': {
      const tr = s.trade!;
      const gain = tr.give.cash + tr.give.tiles.reduce((v, i) => v + tileValue(s, actor, i), 0) + tr.give.cards * 50;
      const loss = tr.get.cash + tr.get.tiles.reduce((v, i) => v + tileValue(s, tr.from, i), 0) + tr.get.cards * 50;
      // makin tinggi tingkatnya makin pelit menerima tukar
      return go({ type: gain >= loss * [0.85, 1, 1.1, 1.2, 1.3][lv - 1] ? 'accept' : 'reject' });
    }
    case 'auction': {
      const au = s.auction!;
      const price = BOARD[au.tile].price!;
      const cap = Math.min(p.cash - 100, price * (completesGroup(s, actor, au.tile) ? 1.5 : 0.9));
      const next = au.high + 10;
      return go(next <= cap && au.bidder !== actor && !slip ? { type: 'bid', amount: next } : { type: 'pass' });
    }
    case 'buy': {
      const t = BOARD[p.pos];
      const want = p.cash - t.price! >= 150 || (completesGroup(s, actor, t.i) && p.cash >= t.price!);
      return go({ type: want && !slip ? 'buy' : 'decline' });
    }
    default: {
      if (p.inJail && !s.rolled) {
        if (p.cards.length) return go({ type: 'useCard' });
        if (p.cash > 600 && s.round < 15) return go({ type: 'payBail' });
      }
      const imp = slip ? null : improve(s, actor);
      if (imp) return go(imp);
      return go({ type: !s.rolled || s.again ? 'roll' : 'end' });
    }
  }
}

export const monopoly: Engine<MState> = {
  code: 'monopoly',
  name: 'Juragan Nusantara',
  description: 'Jual-beli properti kota-kota Nusantara dalam papan 3D: dadu, kartu, lelang, rumah & hotel, tukar aset.',
  icon: 'building-2',
  menuName: 'Juragan Nusantara',
  minPlayers: 2,
  maxPlayers: 6,
  settings: (i) => ({
    startCash: int(i?.startCash, 500, 5000, 1500),
    salary: int(i?.salary, 100, 500, 200),
    maxRounds: int(i?.maxRounds, 0, 200, 0),
    auction: i?.auction !== false,
    jackpot: i?.jackpot === true,
    currency: i?.currency === 'IDR' ? 'IDR' : 'USD',
    map: MAPS.includes(i?.map as string) ? (i?.map as string) : 'klasik',
    level: levelOf(i),
  }),
  init(seats, st) {
    const settings = st as MState['settings'];
    const props: Record<number, Prop> = {};
    for (const t of BOARD) if (OWNABLE.has(t.type)) props[t.i] = { owner: null, houses: 0, mortgaged: false };
    const s: MState = {
      players: seats.map((x, i) => ({
        name: x.name,
        color: x.color,
        token: i,
        isBot: x.isBot,
        cash: settings.startCash,
        pos: 0,
        inJail: false,
        jailTurns: 0,
        cards: [],
        out: false,
        moveSeq: 0,
        direct: false,
      })),
      props,
      turn: 0,
      phase: 'turn',
      rolled: false,
      again: false,
      doubles: 0,
      dice: [1, 1],
      rollSeq: 0,
      decks: { chance: shuffle([...CARDS.chance.keys()]), community: shuffle([...CARDS.community.keys()]) },
      card: null,
      auction: null,
      trade: null,
      debt: null,
      resume: 'turn',
      bank: { houses: 32, hotels: 12 },
      pot: 0,
      round: 1,
      settings,
      log: [],
      seq: 0,
      winner: null,
    };
    log(s, `Permainan dimulai! Modal awal ${money(s, settings.startCash)}. Giliran ${s.players[0].name}.`);
    return s;
  },
  act,
  bot,
  result: (s) => ({ over: s.phase === 'over', winner: s.winner }),
  resign: (s, seat) => {
    if (s.phase !== 'over') bankrupt(s, seat, null);
  },
  view: (s) => ({
    ...s,
    decks: { chance: s.decks.chance.length, community: s.decks.community.length },
    worth: s.players.map((_, i) => netWorth(s, i)),
  }),
  meta: { board: BOARD, groups: GROUP_COLORS },
};
