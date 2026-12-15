// ================================================================
// biliar.ts — Biliar bola-8: fisika meja 2:1 (6 lubang) + aturan lengkap (break, meja terbuka, kelompok,
// pelanggaran, bola 8 dengan lubang pilihan) + komputer 5 tingkat. Tanpa tampilan, diuji di api/test/mini.spec.ts.
// ================================================================
export const CONFIG = {
  L: 800,
  W: 400,
  r: 10,
  maxSpeed: 1500, // tenaga 100%
  ballE: 0.95,
  railE: 0.75,
  decel: 230, // px/dtk² (gesekan)
  damp: 0.3, // per dtk
  stopV: 4,
  aimSecs: 30,
};
const C = CONFIG;
export const POCKETS = [
  { x: 0, y: 0, cap: 24 },
  { x: C.L / 2, y: -6, cap: 22 },
  { x: C.L, y: 0, cap: 24 },
  { x: 0, y: C.W, cap: 24 },
  { x: C.L / 2, y: C.W + 6, cap: 22 },
  { x: C.L, y: C.W, cap: 24 },
];
export const POCKET_NAMES = ['kiri atas', 'tengah atas', 'kanan atas', 'kiri bawah', 'tengah bawah', 'kanan bawah'];
export const HEAD_X = C.L / 4; // garis kepala
export const FOOT = { x: (C.L * 3) / 4, y: C.W / 2 }; // titik kaki

export type Group = 'solid' | 'belang';
export const groupOf = (id: number): Group | null => (id >= 1 && id <= 7 ? 'solid' : id >= 9 ? 'belang' : null);
export interface Ball {
  id: number; // 0 = putih
  x: number;
  y: number;
  vx: number;
  vy: number;
  in: boolean;
}
export interface Events {
  first: number | null; // bola pertama yang dikenai putih
  railAfter: boolean; // ada bola menyentuh bantalan setelah benturan pertama
  breakRails: Set<number>; // bola sasaran yang menyentuh bantalan (untuk break)
  pocketed: { id: number; pocket: number }[];
  off: boolean;
}
export const newEvents = (): Events => ({ first: null, railAfter: false, breakRails: new Set(), pocketed: [], off: false });

export interface Pool {
  balls: Ball[];
  turn: 0 | 1;
  groups: [Group | null, Group | null];
  isBreak: boolean;
  breaker: 0 | 1;
  inHand: null | 'kepala' | 'bebas';
  breakChoice: boolean; // break tidak sah → lawan memilih lanjut / susun ulang
  winner: 0 | 1 | null;
  msg: string[];
}

const shuffle = <T>(a: T[], rnd: () => number) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Segitiga di titik kaki: bola 8 di tengah baris ketiga, dua sudut belakang satu solid satu belang. */
export function rack(rnd: () => number = Math.random): Ball[] {
  const solids = shuffle([1, 2, 3, 4, 5, 6, 7], rnd);
  const stripes = shuffle([9, 10, 11, 12, 13, 14, 15], rnd);
  const [cornerA, cornerB] = rnd() < 0.5 ? [solids.pop()!, stripes.pop()!] : [stripes.pop()!, solids.pop()!];
  const rest = shuffle([...solids, ...stripes], rnd);
  const balls: Ball[] = [{ id: 0, x: HEAD_X / 2, y: C.W / 2, vx: 0, vy: 0, in: false }];
  const dx = C.r * 2 * Math.cos(Math.PI / 6) + 0.2;
  for (let k = 0; k < 5; k++)
    for (let j = 0; j <= k; j++) {
      const id = k === 2 && j === 1 ? 8 : k === 4 && j === 0 ? cornerA : k === 4 && j === 4 ? cornerB : rest.pop()!;
      balls.push({ id, x: FOOT.x + k * dx, y: FOOT.y + (j - k / 2) * (C.r * 2 + 0.2), vx: 0, vy: 0, in: false });
    }
  return balls.sort((a, b) => a.id - b.id);
}

export function newPool(breaker: 0 | 1 = 0, rnd: () => number = Math.random): Pool {
  return { balls: rack(rnd), turn: breaker, groups: [null, null], isBreak: true, breaker, inHand: 'kepala', breakChoice: false, winner: null, msg: [] };
}

export const moving = (balls: readonly Ball[]) => balls.some((b) => !b.in && (b.vx || b.vy));

/** Satu langkah fisika; dibagi sub-langkah agar perpindahan < setengah jari-jari (bola tidak saling menembus). */
export function physics(balls: Ball[], dt: number, ev: Events) {
  const vmax = Math.max(...balls.map((b) => (b.in ? 0 : Math.hypot(b.vx, b.vy))));
  const n = Math.max(1, Math.ceil((vmax * dt) / (C.r / 2)));
  const h = dt / n;
  const live = balls.filter((b) => !b.in);
  for (let s = 0; s < n; s++) {
    for (const b of live) {
      if (b.in) continue;
      b.x += b.vx * h;
      b.y += b.vy * h;
      const p = POCKETS.findIndex((q) => (q.x - b.x) ** 2 + (q.y - b.y) ** 2 < q.cap ** 2);
      if (p >= 0) {
        b.in = true;
        b.vx = b.vy = 0;
        ev.pocketed.push({ id: b.id, pocket: p });
        continue;
      }
      let rail = false;
      if (b.x < C.r) [b.x, b.vx, rail] = [C.r, Math.abs(b.vx) * C.railE, true];
      if (b.x > C.L - C.r) [b.x, b.vx, rail] = [C.L - C.r, -Math.abs(b.vx) * C.railE, true];
      if (b.y < C.r) [b.y, b.vy, rail] = [C.r, Math.abs(b.vy) * C.railE, true];
      if (b.y > C.W - C.r) [b.y, b.vy, rail] = [C.W - C.r, -Math.abs(b.vy) * C.railE, true];
      if (rail) {
        if (ev.first !== null) ev.railAfter = true;
        if (b.id !== 0) ev.breakRails.add(b.id);
      }
      if (b.x < -C.r * 4 || b.x > C.L + C.r * 4 || b.y < -C.r * 4 || b.y > C.W + C.r * 4) ev.off = true; // keluar meja
    }
    // beberapa putaran: satu pemisahan bisa mendorong bola ke tetangganya di susunan rapat
    for (let it = 0; it < 4; it++)
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        if (a.in || b.in) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * C.r * C.r || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const push = (2 * C.r - d) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const imp = ((1 + C.ballE) / 2) * rel; // massa sama, hampir lenting sempurna
        a.vx -= imp * nx;
        a.vy -= imp * ny;
        b.vx += imp * nx;
        b.vy += imp * ny;
        if (ev.first === null && (a.id === 0 || b.id === 0)) ev.first = a.id === 0 ? b.id : a.id;
      }
  }
  for (const b of live) {
    const v = Math.hypot(b.vx, b.vy);
    if (!v) continue;
    const nv = Math.max(0, v - (C.decel + C.damp * v) * dt);
    if (nv < C.stopV) b.vx = b.vy = 0;
    else [b.vx, b.vy] = [(b.vx / v) * nv, (b.vy / v) * nv];
  }
}

/** Pukul bola putih: sudut (radian) & tenaga 0–1. */
export function strike(balls: Ball[], angle: number, power: number) {
  const cue = balls[0];
  const v = Math.max(0.02, Math.min(1, power)) * C.maxSpeed;
  cue.vx = Math.cos(angle) * v;
  cue.vy = Math.sin(angle) * v;
}
/** Simulasikan sampai semua bola berhenti (dipakai komputer & tes). */
export function settle(balls: Ball[], ev: Events = newEvents(), maxSecs = 30) {
  for (let t = 0; t < maxSecs && moving(balls); t += 1 / 120) physics(balls, 1 / 120, ev);
  return ev;
}

export const ownLeft = (p: Pool, who: 0 | 1) => {
  const g = p.groups[who];
  return g ? p.balls.filter((b) => !b.in && groupOf(b.id) === g).length : 7;
};
/** Pemain ini sedang mengincar bola 8 (kelompoknya sudah habis) → wajib memilih lubang. */
export const onEight = (p: Pool, who: 0 | 1 = p.turn) => !!p.groups[who] && ownLeft(p, who) === 0;
/** Posisi bola putih sah (tidak menindih bola lain; di belakang garis kepala bila 'kepala'). */
export function canPlace(p: Pool, x: number, y: number) {
  if (x < C.r || x > C.L - C.r || y < C.r || y > C.W - C.r) return false;
  if (p.inHand === 'kepala' && x > HEAD_X) return false;
  return p.balls.every((b) => b.id === 0 || b.in || (b.x - x) ** 2 + (b.y - y) ** 2 >= (2 * C.r + 0.5) ** 2);
}
function respot(balls: Ball[], id: number) {
  const b = balls.find((x) => x.id === id)!;
  let x = FOOT.x;
  while (balls.some((o) => o !== b && !o.in && (o.x - x) ** 2 + (o.y - FOOT.y) ** 2 < (2 * C.r) ** 2) && x < C.L - C.r) x += 1;
  Object.assign(b, { in: false, x, y: FOOT.y, vx: 0, vy: 0 });
}
function spotCue(balls: Ball[], p: Pool) {
  const cue = balls[0];
  let y = C.W / 2;
  for (let k = 0; !canPlace({ ...p, balls, inHand: 'kepala' }, HEAD_X / 2, y) && k < 40; k++) y += (k % 2 ? 1 : -1) * k * C.r;
  Object.assign(cue, { in: false, x: HEAD_X / 2, y, vx: 0, vy: 0 });
}

/**
 * Nilai satu pukulan setelah semua bola berhenti. `pre` = keadaan sebelum pukulan (untuk "kelompok habis sebelum pukulan
 * ini"), `called` = lubang yang dipilih untuk bola 8, `timeout` = waktu membidik habis.
 */
export function judge(pre: Pool, after: Ball[], ev: Events, called: number | null, timeout = false): Pool {
  const me = pre.turn;
  const opp = (1 - me) as 0 | 1;
  const name = (w: 0 | 1) => `P${w + 1}`;
  const balls = after.map((b) => ({ ...b }));
  const p: Pool = { ...pre, balls, isBreak: false, inHand: null, breakChoice: false, msg: [] };
  const cueIn = ev.pocketed.some((x) => x.id === 0);
  const eight = ev.pocketed.find((x) => x.id === 8);
  const objs = ev.pocketed.filter((x) => x.id !== 0 && x.id !== 8);
  const fouls: string[] = [];
  if (timeout) fouls.push('Waktu membidik habis');
  if (cueIn) fouls.push('Bola putih masuk lubang');
  if (ev.off) fouls.push('Bola keluar meja');

  // ── pukulan pembuka ───────────────────────────────────────────
  if (pre.isBreak) {
    const legal = ev.pocketed.some((x) => x.id !== 0) || ev.breakRails.size >= 4;
    if (eight) respot(balls, 8);
    if (cueIn) spotCue(balls, p);
    if (!legal) return { ...p, turn: opp, isBreak: false, breakChoice: true, inHand: cueIn ? 'kepala' : null, msg: [`Break tidak sah: tidak ada bola masuk dan kurang dari 4 bola menyentuh bantalan. ${name(opp)} memilih: lanjut dari posisi ini, atau susun ulang dan ${name(opp)} yang break.`] };
    if (eight && cueIn) return { ...p, turn: opp, inHand: 'kepala', msg: ['Bola 8 dan bola putih masuk saat break: bola 8 dikembalikan ke titik kaki, giliran pindah. Lawan meletakkan bola putih di belakang garis kepala.'] };
    if (cueIn) return { ...p, turn: opp, inHand: 'kepala', msg: ['Pelanggaran saat break: bola putih masuk. Lawan meletakkan bola putih di belakang garis kepala.'] };
    const msg = eight ? ['Bola 8 masuk saat break: dikembalikan ke titik kaki, pemain lanjut.'] : [];
    const goOn = objs.length > 0;
    const next = goOn || eight ? me : opp;
    return { ...p, turn: next, msg: [...msg, goOn ? `Break sah, ${objs.length} bola masuk. Meja masih terbuka — ${name(me)} lanjut.` : `Break sah. Meja terbuka — giliran ${name(next)}.`] };
  }

  // ── bola pertama yang dikena ──────────────────────────────────
  const mine = pre.groups[me];
  const clearedBefore = onEight(pre, me);
  if (ev.first === null) fouls.push('Bola putih tidak mengenai bola apa pun');
  else if (clearedBefore) {
    if (ev.first !== 8) fouls.push('Kelompokmu sudah habis: bola pertama yang dikena wajib bola 8');
  } else if (!mine) {
    if (ev.first === 8) fouls.push('Meja terbuka: bola 8 tidak boleh dikena lebih dulu');
  } else if (groupOf(ev.first) !== mine) fouls.push(`Bola pertama yang dikena bukan kelompokmu (${mine})`);
  if (ev.first !== null && !ev.pocketed.length && !ev.railAfter) fouls.push('Setelah benturan tidak ada bola masuk maupun menyentuh bantalan');
  const foul = fouls.length > 0;

  // ── bola 8 ────────────────────────────────────────────────────
  if (eight) {
    let lose = '';
    if (!clearedBefore) lose = 'Bola 8 masuk sebelum kelompokmu habis';
    else if (foul) lose = `Bola 8 masuk bersama pelanggaran (${fouls.join('; ')})`;
    else if (called === null || eight.pocket !== called) lose = `Bola 8 masuk ke lubang ${POCKET_NAMES[eight.pocket]}, bukan lubang yang dipilih`;
    if (lose) return { ...p, winner: opp, msg: [`${lose} — ${name(me)} kalah.`] };
    return { ...p, winner: me, msg: [`Bola 8 masuk ke lubang ${POCKET_NAMES[eight.pocket]} yang dipilih — ${name(me)} menang!`] };
  }
  if (ev.off && balls.find((b) => b.id === 8)!.in) return { ...p, winner: opp, msg: ['Bola 8 keluar meja — kalah.'] };

  // ── penentuan kelompok (meja terbuka) ─────────────────────────
  if (!mine && !foul && objs.length) {
    const g = groupOf(objs[0].id)!;
    p.groups = me === 0 ? [g, g === 'solid' ? 'belang' : 'solid'] : [g === 'solid' ? 'belang' : 'solid', g];
    p.msg.push(`${name(me)} mendapat bola ${g} (${g === 'solid' ? '1–7' : '9–15'}), ${name(opp)} bola ${g === 'solid' ? 'belang' : 'solid'}.`);
  }
  if (cueIn) spotCue(balls, p);
  if (foul) return { ...p, turn: opp, inHand: 'bebas', msg: [...p.msg, `Pelanggaran: ${fouls.join('; ')}. ${name(opp)} bebas meletakkan bola putih.`] };
  const g = p.groups[me];
  const own = objs.filter((x) => groupOf(x.id) === g).length;
  if (own > 0) return { ...p, turn: me, msg: [...p.msg, `${own} bola sendiri masuk — ${name(me)} lanjut.`] };
  return { ...p, turn: opp, msg: [...p.msg, objs.length ? `Hanya bola lawan yang masuk (tetap dihitung untuk lawan). Giliran ${name(opp)}.` : `Tidak ada bola sendiri yang masuk. Giliran ${name(opp)}.`] };
}

/** Lawan memilih setelah break tidak sah. */
export function breakDecision(p: Pool, rerack: boolean, rnd: () => number = Math.random): Pool {
  if (!rerack) return { ...p, breakChoice: false, msg: [`P${p.turn + 1} melanjutkan dari posisi meja.`] };
  return { ...newPool(p.turn, rnd), msg: [`Meja disusun ulang, P${p.turn + 1} melakukan break.`] };
}

// ── komputer 5 tingkat ────────────────────────────────────────────
const ERR = [
  { ang: 3.2, pow: 0.3, look: 0 },
  { ang: 1.6, pow: 0.18, look: 0 },
  { ang: 0.8, pow: 0.1, look: 4 },
  { ang: 0.35, pow: 0.05, look: 8 },
  { ang: 0.12, pow: 0.02, look: 14 },
];
export interface Shot {
  angle: number;
  power: number;
  called: number | null;
}
const clear = (balls: Ball[], ax: number, ay: number, bx: number, by: number, skip: number[]) =>
  balls.every((o) => {
    if (o.in || skip.includes(o.id)) return true;
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / l2));
    return (ax + dx * t - o.x) ** 2 + (ay + dy * t - o.y) ** 2 >= (2 * C.r) ** 2;
  });

/** Kandidat pukulan masuk: bola sasaran sah × lubang, lewat titik "bola bayangan", jalur bersih, sudut potong < 75°. */
function candidates(p: Pool, cueX: number, cueY: number) {
  const me = p.turn;
  const g = p.groups[me];
  const targets = p.balls.filter((b) => !b.in && b.id !== 0 && (onEight(p) ? b.id === 8 : b.id !== 8 && (!g || groupOf(b.id) === g)));
  const out: (Shot & { score: number; target: number })[] = [];
  for (const t of targets)
    POCKETS.forEach((pk, pi) => {
      const dx = pk.x - t.x;
      const dy = pk.y - t.y;
      const dist = Math.hypot(dx, dy);
      const gx = t.x - (dx / dist) * 2 * C.r;
      const gy = t.y - (dy / dist) * 2 * C.r;
      const ax = gx - cueX;
      const ay = gy - cueY;
      const ad = Math.hypot(ax, ay);
      const cut = Math.acos(Math.max(-1, Math.min(1, (ax * dx + ay * dy) / (ad * dist))));
      if (cut > (75 * Math.PI) / 180) return;
      if (!clear(p.balls, cueX, cueY, gx, gy, [0, t.id]) || !clear(p.balls, t.x, t.y, pk.x, pk.y, [0, t.id])) return;
      const power = Math.min(1, 0.25 + (ad + dist * 1.6) / 1400 / Math.max(0.3, Math.cos(cut)));
      out.push({ angle: Math.atan2(ay, ax), power, called: t.id === 8 ? pi : null, score: Math.cos(cut) ** 2 * 1000 - ad * 0.3 - dist * 0.5, target: t.id });
    });
  return out.sort((a, b) => b.score - a.score);
}

/** Bola putih di tangan: pilih tempat yang memberi pukulan termudah. */
export function botPlace(p: Pool, rnd: () => number = Math.random): { x: number; y: number } {
  let best = { x: HEAD_X / 2, y: C.W / 2 };
  let bs = -Infinity;
  for (let k = 0; k < 60; k++) {
    const x = C.r + rnd() * ((p.inHand === 'kepala' ? HEAD_X : C.L) - 2 * C.r);
    const y = C.r + rnd() * (C.W - 2 * C.r);
    if (!canPlace(p, x, y)) continue;
    const s = candidates(p, x, y)[0]?.score ?? -1000;
    if (s > bs) [bs, best] = [s, { x, y }];
  }
  return best;
}

/** Pukulan komputer: kesalahan acak sudut & tenaga sesuai tingkat; tingkat 3+ menguji kandidat dengan simulasi. */
export function botShot(p: Pool, level: number, rnd: () => number = Math.random): Shot {
  const e = ERR[Math.max(1, Math.min(5, level)) - 1];
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  const cue = p.balls[0];
  if (p.isBreak) {
    const apex = p.balls.find((b) => b.id !== 0 && Math.abs(b.y - FOOT.y) < 1 && Math.abs(b.x - FOOT.x) < 1) ?? p.balls[1];
    return { angle: Math.atan2(apex.y - cue.y, apex.x - cue.x) + (gauss() * e.ang * Math.PI) / 180, power: 1 - rnd() * e.pow, called: null };
  }
  let list = candidates(p, cue.x, cue.y);
  if (e.look && list.length) {
    // uji kandidat terbaik dengan fisika sungguhan, utamakan yang benar-benar masuk tanpa pelanggaran
    const tried = list.slice(0, e.look).map((s) => {
      const balls = p.balls.map((b) => ({ ...b }));
      strike(balls, s.angle, s.power);
      const ev = settle(balls, newEvents(), 12);
      const res = judge(p, balls, ev, s.called);
      const ok = res.winner === p.turn ? 3 : res.turn === p.turn && !res.inHand ? 2 : res.winner === null && !res.inHand ? 1 : 0;
      return { s, ok };
    });
    list = tried.sort((a, b) => b.ok - a.ok).map((x) => x.s);
  }
  let shot: Shot;
  if (list.length) shot = list[0];
  else {
    // tidak ada peluang masuk: pukulan aman ke bola sah terdekat
    const g = p.groups[p.turn];
    const legal = p.balls.filter((b) => !b.in && b.id !== 0 && (onEight(p) ? b.id === 8 : b.id !== 8 && (!g || groupOf(b.id) === g)));
    const t = legal.sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y))[0] ?? p.balls.find((b) => !b.in && b.id)!;
    shot = { angle: Math.atan2(t.y - cue.y, t.x - cue.x), power: 0.45, called: t.id === 8 ? 0 : null };
  }
  return { angle: shot.angle + (gauss() * e.ang * Math.PI) / 180, power: Math.max(0.05, Math.min(1, shot.power * (1 + gauss() * e.pow))), called: shot.called };
}

/** Titik bidik: bola pertama yang akan dikena dari bola putih pada sudut ini (untuk garis bidik). */
export function aimHit(balls: Ball[], angle: number) {
  const cue = balls[0];
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best: { t: number; ball: Ball | null } = { t: Infinity, ball: null };
  for (const b of balls) {
    if (b.in || b.id === 0) continue;
    const fx = b.x - cue.x;
    const fy = b.y - cue.y;
    const proj = fx * dx + fy * dy;
    if (proj <= 0) continue;
    const perp2 = fx * fx + fy * fy - proj * proj;
    if (perp2 > (2 * C.r) ** 2) continue;
    const t = proj - Math.sqrt((2 * C.r) ** 2 - perp2);
    if (t < best.t) best = { t, ball: b };
  }
  // tanpa bola: sampai bantalan
  if (!best.ball) {
    const tx = dx > 0 ? (C.L - C.r - cue.x) / dx : dx < 0 ? (C.r - cue.x) / dx : Infinity;
    const ty = dy > 0 ? (C.W - C.r - cue.y) / dy : dy < 0 ? (C.r - cue.y) / dy : Infinity;
    best.t = Math.min(tx, ty);
  }
  return { x: cue.x + dx * best.t, y: cue.y + dy * best.t, ball: best.ball };
}
