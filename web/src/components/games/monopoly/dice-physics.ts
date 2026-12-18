// ================================================================
// dice-physics.ts — Fisika lemparan dua dadu (benda tegar kubus bertepi bulat), murni tanpa three.js agar bisa diuji di api/test.
//   throwDice([a, b], seed, halfW, halfD) → lintasan 60 fps (posisi + quaternion) + waktu benturan (untuk bunyi).
// Hasil dadu ditentukan server: lemparan disimulasikan bebas, lalu `fix` (rotasi 90°/180° yang tidak mengubah bentuk kubus)
// memutar mesh di dalam badan dadu agar muka yang berakhir di atas adalah angka dari server.
// Satuan: sisi dadu = 1. Lantai y = 0; dinding x = ±halfW, z = ±halfD. Dadu dijatuhkan dari atas ke tengah arena.
// ================================================================
export type V3 = [number, number, number];
export type Q = [number, number, number, number]; // x y z w

/** Nilai muka per sumbu lokal, urutan material BoxGeometry: +x −x +y −y +z −z (berseberangan berjumlah 7). */
export const FACE_VALUES = [3, 4, 1, 6, 2, 5];
const AXES: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const FPS = 60;
export const EDGE = 0.24; // tepi membulat besar ≈ dadu kubus-bola di dice3d.ts (sudut terpotong bola R 0,66)
const SUB = 4;
const DT = 1 / (FPS * SUB);
const G = 40;
const MU = 0.4;
const INV_I = 6; // massa 1, inersia kubus sisi 1 = 1/6 (isotropik → cukup skalar)
const MAX_T = 2.6;
const PAIR = 1.15; // jarak pusat minimum antar dadu (bola pendekatan)

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.sqrt(dot(a, a));
export function rot(q: Q, v: V3): V3 {
  const u: V3 = [q[0], q[1], q[2]];
  const t = mul(cross(u, v), 2);
  return add(add(v, mul(t, q[3])), cross(u, t));
}
const qmul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qnorm = (q: Q): Q => {
  const l = Math.hypot(...q);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};
/** Rotasi terpendek dari a ke b (keduanya vektor satuan). */
function fromTo(a: V3, b: V3): Q {
  const r = dot(a, b) + 1;
  if (r < 1e-6) return Math.abs(a[0]) > 0.5 ? [0, 1, 0, 0] : [1, 0, 0, 0]; // berlawanan: putar 180° di sumbu tegak lurus
  const c = cross(a, b);
  return qnorm([c[0], c[1], c[2], r]);
}
function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Throw {
  frames: Float32Array[]; // per dadu: [px,py,pz,qx,qy,qz,qw] × jumlah frame
  fix: Q[]; // rotasi mesh di dalam badan dadu
  hits: { t: number; v: number }[]; // benturan (detik, kekuatan 0..1)
  dur: number;
}
interface Body {
  x: V3;
  v: V3;
  q: Q;
  w: V3;
  rest: number;
  lastHit: number;
}
interface Contact {
  b: Body;
  n: V3;
  r: V3;
  target: number;
  acc: number;
}

const CORNERS: V3[] = [];
for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) CORNERS.push([sx * (0.5 - EDGE), sy * (0.5 - EDGE), sz * (0.5 - EDGE)]);

function simulate(rand: () => number, halfW: number, halfD: number) {
  const unit = (): V3 => {
    const v: V3 = [rand() - 0.5, rand() - 0.5, rand() - 0.5];
    return mul(v, 1 / (len(v) || 1));
  };
  const bodies: Body[] = [0, 1].map((k) => {
    const side = k ? 1 : -1;
    return {
      x: [side * (0.7 + rand() * 0.6), 4.5 + rand() * 1, 1 + rand() * 0.6],
      v: [-side * (0.4 + rand() * 1.2), -1 + rand() * 2, -(2.5 + rand() * 2)],
      q: qnorm([rand() - 0.5, rand() - 0.5, rand() - 0.5, rand() - 0.5]),
      w: mul(unit(), 10 + rand() * 10),
      rest: 0,
      lastHit: -1,
    };
  });
  const planes: { n: V3; d: number; e: number }[] = [
    { n: [0, 1, 0], d: 0, e: 0.3 },
    { n: [1, 0, 0], d: halfW, e: 0.5 },
    { n: [-1, 0, 0], d: halfW, e: 0.5 },
    { n: [0, 0, 1], d: halfD, e: 0.5 },
    { n: [0, 0, -1], d: halfD, e: 0.5 },
  ];
  const frames: number[][] = [[], []];
  const hits: { t: number; v: number }[] = [];
  const hit = (b: Body, t: number, vn: number) => {
    if (vn < -1.5 && t - b.lastHit > 0.06) {
      b.lastHit = t;
      hits.push({ t, v: Math.min(1, -vn / 10) });
    }
  };
  let t = 0;
  let settled = false;
  for (let step = 0; t < MAX_T; step++) {
    t = step * DT;
    const cs: Contact[] = [];
    const floor: boolean[] = [];
    for (const b of bodies) {
      b.v[1] -= G * DT;
      b.x = add(b.x, mul(b.v, DT));
      b.q = qnorm(add4(b.q, mul4(qmul([b.w[0], b.w[1], b.w[2], 0], b.q), 0.5 * DT)));
      let onFloor = false;
      for (const p of planes) {
        let pen = 0;
        for (const c of CORNERS) {
          const r0 = rot(b.q, c);
          const dist = dot(p.n, add(b.x, r0)) + p.d - EDGE;
          if (dist >= 0) continue;
          pen = Math.max(pen, -dist);
          const r = sub(r0, mul(p.n, EDGE));
          const vn = dot(add(b.v, cross(b.w, r)), p.n);
          hit(b, t, vn);
          cs.push({ b, n: p.n, r, target: vn < -0.8 ? -p.e * vn : 0, acc: 0 });
          if (p.d === 0) onFloor = true;
        }
        if (pen) b.x = add(b.x, mul(p.n, pen));
      }
      floor.push(onFloor);
    }
    // antar dadu: pendekatan bola, cukup untuk saling senggol
    const [A, B] = bodies;
    const dAB = sub(B.x, A.x);
    const L = len(dAB);
    let pair: { n: V3; target: number; acc: number } | null = null;
    if (L < PAIR && L > 1e-6) {
      const n = mul(dAB, 1 / L);
      A.x = sub(A.x, mul(n, (PAIR - L) / 2));
      B.x = add(B.x, mul(n, (PAIR - L) / 2));
      const vn = dot(sub(B.v, A.v), n);
      if (vn < 0) {
        hit(A, t, vn);
        pair = { n, target: vn < -0.8 ? -0.5 * vn : 0, acc: 0 };
      }
    }
    for (let it = 0; it < 6; it++) {
      for (const c of cs) {
        const { b, n, r } = c;
        const vp = add(b.v, cross(b.w, r));
        const rn = cross(r, n);
        let j = (c.target - dot(vp, n)) / (1 + INV_I * dot(rn, rn));
        const acc = Math.max(0, c.acc + j);
        j = acc - c.acc;
        c.acc = acc;
        b.v = add(b.v, mul(n, j));
        b.w = add(b.w, mul(rn, INV_I * j));
        // gesek Coulomb
        const vp2 = add(b.v, cross(b.w, r));
        const vt = sub(vp2, mul(n, dot(vp2, n)));
        const lt = len(vt);
        if (lt < 1e-6) continue;
        const tn = mul(vt, 1 / lt);
        const rt = cross(r, tn);
        const jt = Math.max(-MU * c.acc, -lt / (1 + INV_I * dot(rt, rt)));
        b.v = add(b.v, mul(tn, jt));
        b.w = add(b.w, mul(rt, INV_I * jt));
      }
      if (pair) {
        let j = (pair.target - dot(sub(B.v, A.v), pair.n)) / 2;
        const acc = Math.max(0, pair.acc + j);
        j = acc - pair.acc;
        pair.acc = acc;
        A.v = sub(A.v, mul(pair.n, j));
        B.v = add(B.v, mul(pair.n, j));
      }
    }
    bodies.forEach((b, i) => {
      if (floor[i]) {
        // hambatan guling: dadu melambat lalu diam (tanpa ini bergoyang lama)
        const slow = len(b.v) < 1 && len(b.w) < 5 ? 16 : 3;
        b.w = mul(b.w, 1 - slow * DT);
        b.v = [b.v[0] * (1 - slow * 0.5 * DT), b.v[1], b.v[2] * (1 - slow * 0.5 * DT)];
      }
      b.rest = floor[i] && len(b.v) < 0.06 && len(b.w) < 0.12 ? b.rest + DT : 0;
    });
    if (step % SUB === 0) bodies.forEach((b, k) => frames[k].push(...b.x, ...b.q));
    if (t > 0.6 && bodies.every((b) => b.rest > 0.15)) {
      settled = true;
      break;
    }
  }
  bodies.forEach((b, k) => frames[k].push(...b.x, ...b.q)); // frame terakhir = posisi diam
  const flat = bodies.every((b) => Math.max(...AXES.map((a) => rot(b.q, a)[1])) > 0.995);
  return settled && flat ? { frames, hits, q: bodies.map((b) => b.q), dur: t } : null;
}
const add4 = (a: Q, b: Q): Q => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]];
const mul4 = (a: Q, s: number): Q => [a[0] * s, a[1] * s, a[2] * s, a[3] * s];

/** Lempar dua dadu yang berakhir menunjukkan `target`. Lemparan yang miring/menumpuk diulang dengan acakan berikutnya. */
export function throwDice(target: [number, number], seed: number, halfW = 4.5, halfD = 3.5): Throw {
  const rand = mulberry(seed);
  let sim = simulate(rand, halfW, halfD);
  for (let i = 0; !sim && i < 40; i++) sim = simulate(rand, halfW, halfD);
  // shortcut: setelah 40 lemparan gagal (praktis tidak terjadi, lihat tes) dadu dibiarkan apa adanya
  sim ??= { ...(simulate(rand, halfW, halfD) ?? { frames: [[0, 0.5, 0, 0, 0, 0, 1], [1.2, 0.5, 0, 0, 0, 0, 1]], hits: [], dur: 0 }), q: [[0, 0, 0, 1], [0, 0, 0, 1]] };
  const fix = sim.q.map((q, k) => {
    const up = AXES[AXES.map((a) => rot(q, a)[1]).reduce((m, y, i, ys) => (y > ys[m] ? i : m), 0)];
    return fromTo(AXES[FACE_VALUES.indexOf(target[k])], up);
  });
  return { frames: sim.frames.map((f) => new Float32Array(f)), fix, hits: sim.hits, dur: sim.dur };
}

/** Angka yang menghadap atas di frame terakhir (untuk tes). */
export function topValue(th: Throw, k: number): number {
  const f = th.frames[k];
  const q: Q = [f[f.length - 4], f[f.length - 3], f[f.length - 2], f[f.length - 1]];
  const ys = AXES.map((a) => rot(q, rot(th.fix[k], a))[1]);
  return FACE_VALUES[ys.indexOf(Math.max(...ys))];
}
