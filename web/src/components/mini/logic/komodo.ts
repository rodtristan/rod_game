// ================================================================
// komodo.ts — Aturan Komodo Lari (area 800×250). y = tinggi di atas tanah (0 = menapak). Diuji di api/test/mini.spec.ts.
// ================================================================
export const CONFIG = {
  w: 800,
  h: 250,
  groundY: 220, // garis tanah di kanvas
  runner: { x: 50, w: 44, h: 47, duckH: 26 },
  gravity: 2600,
  jump: 780, // → tinggi 117 px, 0,6 dtk di udara
  fastFall: 3, // pengali gravitasi saat panah bawah di udara
  buffer: 0.1, // lompat ditekan ≤ 100 ms sebelum mendarat tetap dijalankan
  speed: 360,
  accel: 6,
  maxSpeed: 780,
  pxPerPoint: 36,
  birdsFrom: 300,
  hitbox: 0.85, // area tabrakan 15% lebih kecil
};
const C = CONFIG;

export type Kind = 'kaktus-kecil' | 'kaktus-besar' | 'burung-rendah' | 'burung-tengah' | 'burung-tinggi';
export interface Obstacle {
  kind: Kind;
  x: number;
  w: number;
  h: number;
  y: number; // jarak sisi bawah dari tanah
}
export interface Komodo {
  y: number;
  vy: number;
  ducking: boolean;
  down: boolean; // panah bawah ditahan
  buffered: number; // sisa waktu lompat tertunda (dtk)
  speed: number;
  dist: number;
  obs: Obstacle[];
  nextGap: number;
  last: Kind[];
  dead: boolean;
  t: number;
}

export const newKomodo = (): Komodo => ({ y: 0, vy: 0, ducking: false, down: false, buffered: 0, speed: C.speed, dist: 0, obs: [], nextGap: 600, last: [], dead: false, t: 0 });
export const score = (s: Komodo) => Math.floor(s.dist / C.pxPerPoint);

export function make(kind: Kind, x: number, n = 1): Obstacle {
  if (kind === 'kaktus-kecil') return { kind, x, w: 17 * n, h: 35, y: 0 };
  if (kind === 'kaktus-besar') return { kind, x, w: 25 * n, h: 50, y: 0 };
  return { kind, x, w: 46, h: 30, y: kind === 'burung-rendah' ? 10 : kind === 'burung-tengah' ? 35 : 75 };
}

/** Lompat hanya dari tanah (tanpa lompat ganda); di udara → disimpan 100 ms. */
export function jump(s: Komodo): Komodo {
  if (s.dead) return s;
  if (s.y > 0) return { ...s, buffered: C.buffer };
  return { ...s, vy: C.jump, y: 0.0001, ducking: false, buffered: 0 };
}
export const duck = (s: Komodo, down: boolean): Komodo => ({ ...s, down });

export function size(s: Komodo) {
  return { w: C.runner.w, h: s.ducking ? C.runner.duckH : C.runner.h };
}
function overlap(s: Komodo, o: Obstacle) {
  const r = size(s);
  const k = C.hitbox;
  const shrink = (x: number, y: number, w: number, h: number) => [x + (w * (1 - k)) / 2, y + (h * (1 - k)) / 2, w * k, h * k];
  const [ax, ay, aw, ah] = shrink(C.runner.x, s.y, r.w, r.h);
  const [bx, by, bw, bh] = shrink(o.x, o.y, o.w, o.h);
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function spawn(s: Komodo, rnd: () => number): Obstacle {
  const kinds: Kind[] = ['kaktus-kecil', 'kaktus-besar'];
  if (score(s) >= C.birdsFrom) kinds.push('burung-rendah', 'burung-tengah', 'burung-tinggi');
  // jenis yang sama tidak muncul lebih dari dua kali berturut-turut
  const ok = s.last.length >= 2 && s.last[0] === s.last[1] ? kinds.filter((k) => k !== s.last[0]) : kinds;
  const kind = ok[Math.floor(rnd() * ok.length)];
  return make(kind, C.w + 10, 1 + Math.floor(rnd() * 3));
}

export function step(s: Komodo, dt: number, rnd: () => number = Math.random): Komodo {
  if (s.dead) return s;
  let { y, vy, buffered } = s;
  const air = y > 0;
  if (air) {
    const g = C.gravity * (s.down ? C.fastFall : 1);
    y += vy * dt - 0.5 * g * dt * dt; // parabola tepat → tinggi 117 px
    vy -= g * dt;
    buffered = Math.max(0, buffered - dt);
    if (y <= 0) {
      [y, vy] = [0, 0];
      if (buffered > 0) [y, vy, buffered] = [0.0001, C.jump, 0]; // lompat tertunda saat mendarat
    }
  }
  const ducking = y <= 0 && s.down;
  const speed = Math.min(C.maxSpeed, s.speed + C.accel * dt);
  const dx = speed * dt;
  let obs = s.obs.map((o) => ({ ...o, x: o.x - dx })).filter((o) => o.x + o.w > 0);
  let { nextGap, last } = s;
  nextGap -= dx;
  if (nextGap <= 0) {
    const o = spawn(s, rnd);
    obs = [...obs, o];
    last = [o.kind, ...last].slice(0, 2);
    nextGap = o.w + speed * 0.95 * (1 + rnd() * 0.6); // jarak minimal = laju × 0,95 dtk + acak 0–60%
  }
  const n: Komodo = { ...s, y, vy, buffered, ducking, speed, dist: s.dist + dx, obs, nextGap, last, t: s.t + dt };
  return obs.some((o) => overlap(n, o)) ? { ...n, dead: true } : n;
}

/** Penghindar otomatis (dipakai tes "semua rintangan bisa dilewati"): lompat / tunduk tepat waktu. */
export function auto(s: Komodo): Komodo {
  const o = s.obs.find((x) => x.x + x.w > C.runner.x);
  if (!o) return duck(s, false);
  const gap = o.x - (C.runner.x + C.runner.w);
  if (o.kind === 'burung-tinggi') return duck(s, false);
  if (o.kind === 'burung-tengah') return duck(s, gap < s.speed * 0.25);
  const lead = s.speed * 0.3 - C.runner.w / 2 - o.w / 2; // puncak lompatan (0,3 dtk) tepat di atas tengah rintangan
  return gap <= Math.max(lead, 4) && s.y === 0 ? jump(duck(s, false)) : duck(s, false);
}
