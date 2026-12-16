// ================================================================
// biliar.ts — Biliar bola-8: fisika meja 2:1 (6 lubang) + aturan lengkap (break, meja terbuka, kelompok,
// pelanggaran, bola 8 dengan lubang pilihan) + komputer 5 tingkat. Tanpa tampilan, diuji di api/test/mini.spec.ts.
// ================================================================
// Skala: meja 9 kaki (2,54 m) = 800 px → 315 px/m. Model bola: kecepatan v + "kecepatan putar" s (= R·ω mendatar,
// s = v berarti menggelinding murni) + efek samping ez (= R·ω tegak). Selip v−s dikikis gesekan kain (bola meluncur
// lalu menggelinding) → bola putih bisa follow / draw / stun seperti meja sungguhan.
export const CONFIG = {
  L: 800,
  W: 400,
  r: 10,
  maxSpeed: 1700, // tenaga 100% ≈ 5,4 m/dtk
  g: 3090, // 9,81 m/dtk² dalam px
  muSlide: 0.15, // gesekan luncur bola–kain (sedikit di bawah kain asli agar efek terasa)
  muRoll: 0.012, // hambatan gulir
  muSpin: 0.012, // peluruhan efek samping
  linDamp: 0.12, // hambatan udara/kain sebanding kecepatan (per dtk)
  ballE: 0.95,
  railE: 0.78,
  railMu: 0.2, // gesekan bantalan (efek samping membelokkan pantulan)
  railSpin: 0.4, // sisa putaran gulir setelah memantul (bantalan mengenai bola di atas khatulistiwa)
  stopV: 3,
  maxTip: 0.5, // titik pukul maks. ½ jari-jari dari pusat (lebih jauh = meleset)
  aimSecs: 30,
};
const C = CONFIG;
/** Geometri lubang: bantalan berhenti CM px dari sudut, mulut tengah selebar 2·SM, rahang sepanjang J. */
export const CM = 32;
export const SM = 24;
export const J = 12;
/** x,y = pusat jatuh, cap = radius jatuh (pusat bola masuk lingkaran ini → masuk), ax,ay = titik bidik di mulut. */
export const POCKETS = [
  { x: -6, y: -6, cap: 20, ax: 3, ay: 3 },
  { x: C.L / 2, y: -12, cap: 20, ax: C.L / 2, ay: 2 },
  { x: C.L + 6, y: -6, cap: 20, ax: C.L - 3, ay: 3 },
  { x: -6, y: C.W + 6, cap: 20, ax: 3, ay: C.W - 3 },
  { x: C.L / 2, y: C.W + 12, cap: 20, ax: C.L / 2, ay: C.W - 2 },
  { x: C.L + 6, y: C.W + 6, cap: 20, ax: C.L - 3, ay: C.W - 3 },
];
type Seg = readonly [number, number, number, number];
/** Bantalan sebagai ruas garis: 6 sisi lurus + rahang miring di tiap mulut lubang (ujung rahang membulat). */
export const CUSHIONS: Seg[] = [
  [CM, 0, C.L / 2 - SM, 0],
  [C.L / 2 + SM, 0, C.L - CM, 0],
  [CM, C.W, C.L / 2 - SM, C.W],
  [C.L / 2 + SM, C.W, C.L - CM, C.W],
  [0, CM, 0, C.W - CM],
  [C.L, CM, C.L, C.W - CM],
  [CM, 0, CM - J, -J],
  [0, CM, -J, CM - J],
  [C.L - CM, 0, C.L - CM + J, -J],
  [C.L, CM, C.L + J, CM - J],
  [CM, C.W, CM - J, C.W + J],
  [0, C.W - CM, -J, C.W - CM + J],
  [C.L - CM, C.W, C.L - CM + J, C.W + J],
  [C.L, C.W - CM, C.L + J, C.W - CM + J],
  [C.L / 2 - SM, 0, C.L / 2 - SM + 6, -14],
  [C.L / 2 + SM, 0, C.L / 2 + SM - 6, -14],
  [C.L / 2 - SM, C.W, C.L / 2 - SM + 6, C.W + 14],
  [C.L / 2 + SM, C.W, C.L / 2 + SM - 6, C.W + 14],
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
  sx?: number; // putaran gulir (px/dtk); tidak ada = 0
  sy?: number;
  ez?: number; // efek samping (px/dtk)
  in: boolean;
}
/** Efek pukulan: x = kiri(−)/kanan(+), y = bawah/draw(−)/atas/follow(+), dalam satuan jari-jari. */
export interface Spin {
  x: number;
  y: number;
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

export const moving = (balls: readonly Ball[]) => balls.some((b) => !b.in && (b.vx || b.vy || b.sx || b.sy));

/** Gesekan kain selama h detik: meluncur (selip v−s berkurang 3,5·μ·g) lalu menggelinding (hambatan gulir). */
function cloth(b: Ball, h: number) {
  let sx = b.sx ?? 0;
  let sy = b.sy ?? 0;
  const ux = b.vx - sx;
  const uy = b.vy - sy;
  const u = Math.hypot(ux, uy);
  const a = C.muSlide * C.g;
  if (u > 0) {
    const k = Math.min(a * h, u / 3.5) / u; // jangan melewati titik menggelinding
    b.vx -= ux * k;
    b.vy -= uy * k;
    sx += 2.5 * ux * k;
    sy += 2.5 * uy * k;
  }
  if (u <= 3.5 * a * h) {
    const v = Math.hypot(b.vx, b.vy);
    const f = v ? Math.max(0, v - (C.muRoll * C.g + C.linDamp * v) * h) / v : 0;
    b.vx *= f;
    b.vy *= f;
    [sx, sy] = [b.vx, b.vy];
  }
  [b.sx, b.sy] = [sx, sy];
  const ez = b.ez ?? 0;
  const d = 2.5 * C.muSpin * C.g * h;
  b.ez = Math.abs(ez) <= d ? 0 : ez - Math.sign(ez) * d;
}

/** Benturan dengan satu ruas bantalan. true = memantul. */
function cushion(b: Ball, [x1, y1, x2, y2]: Seg) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / (dx * dx + dy * dy)));
  const qx = x1 + dx * t;
  const qy = y1 + dy * t;
  const d = Math.hypot(b.x - qx, b.y - qy);
  if (d >= C.r || d === 0) return false;
  const nx = (b.x - qx) / d;
  const ny = (b.y - qy) / d;
  b.x = qx + nx * C.r;
  b.y = qy + ny * C.r;
  const vn = b.vx * nx + b.vy * ny;
  if (vn >= 0) return false;
  const tx = -ny;
  const ty = nx;
  const vt = b.vx * tx + b.vy * ty;
  // gesekan bantalan mengurangi selip titik sentuh (vt − ez), dibatasi μ·impuls normal → efek samping membelokkan pantulan
  const lim = C.railMu * (1 + C.railE) * -vn;
  const j = Math.max(-lim, Math.min(lim, -(vt - (b.ez ?? 0)) / 3.5));
  b.ez = (b.ez ?? 0) - 2.5 * j;
  const vn2 = -C.railE * vn;
  b.vx = nx * vn2 + tx * (vt + j);
  b.vy = ny * vn2 + ty * (vt + j);
  const sn = (b.sx ?? 0) * nx + (b.sy ?? 0) * ny;
  const st = (b.sx ?? 0) * tx + (b.sy ?? 0) * ty;
  b.sx = nx * -C.railSpin * sn + tx * st;
  b.sy = ny * -C.railSpin * sn + ty * st;
  return true;
}

/** Satu langkah fisika; dibagi sub-langkah agar perpindahan < setengah jari-jari (bola tidak menembus bola/bantalan). */
export function physics(balls: Ball[], dt: number, ev: Events) {
  const vmax = Math.max(...balls.map((b) => (b.in ? 0 : Math.hypot(b.vx, b.vy))));
  const n = Math.max(1, Math.ceil((vmax * dt) / (C.r / 2)));
  const h = dt / n;
  const live = balls.filter((b) => !b.in);
  for (let s = 0; s < n; s++) {
    for (const b of live) {
      if (b.in) continue;
      cloth(b, h);
      b.x += b.vx * h;
      b.y += b.vy * h;
      const p = POCKETS.findIndex((q) => (q.x - b.x) ** 2 + (q.y - b.y) ** 2 < q.cap ** 2);
      if (p >= 0) {
        Object.assign(b, { in: true, vx: 0, vy: 0, sx: 0, sy: 0, ez: 0 });
        ev.pocketed.push({ id: b.id, pocket: p });
        continue;
      }
      let rail = false;
      for (const sg of CUSHIONS) if (cushion(b, sg)) rail = true;
      if (rail) {
        if (ev.first !== null) ev.railAfter = true;
        if (b.id !== 0) ev.breakRails.add(b.id);
      }
      if (b.x < -C.r * 4 || b.x > C.L + C.r * 4 || b.y < -C.r * 4 || b.y > C.W + C.r * 4) {
        ev.off = true; // keluar meja (bola lompat tidak dikembalikan; bola 8 = kalah)
        Object.assign(b, { in: true, vx: 0, vy: 0, sx: 0, sy: 0, ez: 0 });
      }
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
          // massa sama, hampir lenting: kecepatan normal bertukar, putaran tetap (bola licin) → follow/draw muncul sesudahnya
          const imp = ((1 + C.ballE) / 2) * rel;
          a.vx -= imp * nx;
          a.vy -= imp * ny;
          b.vx += imp * nx;
          b.vy += imp * ny;
          if (ev.first === null && (a.id === 0 || b.id === 0)) ev.first = a.id === 0 ? b.id : a.id;
        }
  }
  for (const b of live)
    if (!b.in && Math.hypot(b.vx, b.vy) < C.stopV && Math.hypot(b.sx ?? 0, b.sy ?? 0) < C.stopV) Object.assign(b, { vx: 0, vy: 0, sx: 0, sy: 0, ez: 0 });
}

/** Pukul bola putih: sudut (radian), tenaga 0–1, efek (titik pukul, dibatasi lingkaran maxTip). */
export function strike(balls: Ball[], angle: number, power: number, spin: Spin = { x: 0, y: 0 }) {
  const cue = balls[0];
  const v = Math.max(0.02, Math.min(1, power)) * C.maxSpeed;
  const m = Math.hypot(spin.x, spin.y);
  const k = m > C.maxTip ? C.maxTip / m : 1;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  // impuls di titik (x,y) dari pusat: putaran ω = 5·v·offset / 2R → s = 2,5·y·v searah pukulan, ez = −2,5·x·v
  Object.assign(cue, { vx: dx * v, vy: dy * v, sx: dx * 2.5 * spin.y * k * v, sy: dy * 2.5 * spin.y * k * v, ez: -2.5 * spin.x * k * v });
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
  Object.assign(b, { in: false, x, y: FOOT.y, vx: 0, vy: 0, sx: 0, sy: 0, ez: 0 });
}
function spotCue(balls: Ball[], p: Pool) {
  const cue = balls[0];
  let y = C.W / 2;
  for (let k = 0; !canPlace({ ...p, balls, inHand: 'kepala' }, HEAD_X / 2, y) && k < 40; k++) y += (k % 2 ? 1 : -1) * k * C.r;
  Object.assign(cue, { in: false, x: HEAD_X / 2, y, vx: 0, vy: 0, sx: 0, sy: 0, ez: 0 });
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
  spin?: Spin;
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
      const dx = pk.ax - t.x;
      const dy = pk.ay - t.y;
      const dist = Math.hypot(dx, dy);
      const gx = t.x - (dx / dist) * 2 * C.r;
      const gy = t.y - (dy / dist) * 2 * C.r;
      const ax = gx - cueX;
      const ay = gy - cueY;
      const ad = Math.hypot(ax, ay);
      const cut = Math.acos(Math.max(-1, Math.min(1, (ax * dx + ay * dy) / (ad * dist))));
      if (cut > (75 * Math.PI) / 180) return;
      if ((pi === 1 || pi === 4) && Math.abs(dy) < dist * 0.45) return; // lubang tengah hanya bisa dimasuki dari sudut curam
      if (!clear(p.balls, cueX, cueY, gx, gy, [0, t.id]) || !clear(p.balls, t.x, t.y, pk.ax, pk.ay, [0, t.id])) return;
      // tenaga dari fisika: bola sasaran harus sampai lubang (menggelinding 5/7 kecepatan awal), putih harus sampai bola sasaran
      const a = C.muRoll * C.g + C.linDamp * 200;
      const vHit = (1.4 * Math.sqrt(2 * a * dist) + 90) / (0.975 * Math.max(0.3, Math.cos(cut)));
      const power = Math.min(1, (1.4 * Math.sqrt(vHit ** 2 + 2 * a * ad) + 40) / C.maxSpeed);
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
  let list: Shot[] = candidates(p, cue.x, cue.y);
  if (e.look && list.length) {
    // uji kandidat terbaik dengan fisika sungguhan, utamakan yang benar-benar masuk tanpa pelanggaran
    // tingkat 4+ juga mencoba tenaga lain & efek follow/draw agar putih tidak ikut masuk
    const variants: [number, number][] = level >= 4 ? [[1, 0], [1.35, 0], [1, 0.3], [1, -0.3]] : [[1, 0], [1.35, 0]];
    const tried = list.slice(0, e.look).flatMap((c) =>
      variants.map(([pw, sp]) => {
        const s: Shot = { angle: c.angle, power: Math.min(1, c.power * pw), called: c.called, spin: { x: 0, y: sp } };
        const balls = p.balls.map((b) => ({ ...b }));
        strike(balls, s.angle, s.power, s.spin);
        const ev = settle(balls, newEvents(), 12);
        const res = judge(p, balls, ev, s.called);
        const ok = res.winner === p.turn ? 3 : res.turn === p.turn && !res.inHand ? 2 : res.winner === null && !res.inHand ? 1 : 0;
        return { s, ok };
      }),
    );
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
  return { angle: shot.angle + (gauss() * e.ang * Math.PI) / 180, power: Math.max(0.05, Math.min(1, shot.power * (1 + gauss() * e.pow))), called: shot.called, spin: shot.spin };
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
