// ================================================================
// jalak.ts — Aturan Kepak Jalak (area 360×640, tanah 80). Tanpa tampilan, diuji di api/test/mini.spec.ts.
// ================================================================
export const CONFIG = {
  w: 360,
  h: 640,
  ground: 80,
  bird: { x: 100, w: 34, h: 24 },
  gravity: 1400,
  flap: -420, // diganti, bukan ditambah → naik 63 px
  maxFall: 600,
  pipeW: 60,
  speed: 140,
  spacing: 220,
  gap: 160,
  gapMin: 130,
  margin: 50,
  maxShift: 180,
  medals: [
    [40, 'Platinum', '💠'],
    [30, 'Emas', '🥇'],
    [20, 'Perak', '🥈'],
    [10, 'Perunggu', '🥉'],
  ] as const,
};
const C = CONFIG;
export const FLOOR = C.h - C.ground;

export interface Pipe {
  x: number;
  top: number; // tepi atas celah
  gap: number;
  scored: boolean;
}
export interface Jalak {
  y: number; // tepi atas burung
  vy: number;
  pipes: Pipe[];
  score: number;
  started: boolean;
  dead: boolean;
}

export const newJalak = (): Jalak => ({ y: FLOOR / 2 - C.bird.h / 2, vy: 0, pipes: [], score: 0, started: false, dead: false });
export const gapFor = (score: number) => Math.max(C.gapMin, C.gap - 2 * Math.floor(score / 5));

/** Kepakan: kecepatan vertikal DIGANTI −420. Ketukan pertama memulai permainan. */
export function flap(s: Jalak): Jalak {
  return s.dead ? s : { ...s, started: true, vy: C.flap };
}

function newPipe(x: number, prev: Pipe | undefined, score: number, rnd: () => number): Pipe {
  const gap = gapFor(score);
  let lo = C.margin;
  let hi = FLOOR - C.margin - gap;
  if (prev) {
    // selisih titik tengah celah antarpipa maks 180 px → selalu bisa dilewati
    const pc = prev.top + prev.gap / 2;
    lo = Math.max(lo, pc - C.maxShift - gap / 2);
    hi = Math.min(hi, pc + C.maxShift - gap / 2);
  }
  return { x, top: lo + rnd() * Math.max(0, hi - lo), gap, scored: false };
}

const hit = (s: Jalak, p: Pipe) => {
  const b = C.bird;
  if (b.x + b.w <= p.x || b.x >= p.x + C.pipeW) return false;
  return s.y < p.top || s.y + b.h > p.top + p.gap;
};

export function step(s: Jalak, dt: number, rnd: () => number = Math.random): Jalak {
  if (!s.started) return s; // melayang di tempat sampai ketukan pertama
  let vy = Math.min(s.vy + C.gravity * dt, C.maxFall);
  let y = s.y + vy * dt;
  if (y < 0) [y, vy] = [0, 0]; // batas atas menahan, tidak membunuh
  if (y + C.bird.h >= FLOOR) return { ...s, y: FLOOR - C.bird.h, vy: 0, dead: true };
  if (s.dead) return { ...s, y, vy }; // setelah kalah pipa berhenti, burung jatuh
  let score = s.score;
  const pipes = s.pipes
    .map((p) => ({ ...p, x: p.x - C.speed * dt }))
    .filter((p) => p.x + C.pipeW > 0) // pipa keluar layar dihapus
    .map((p) => {
      if (!p.scored && C.bird.x + C.bird.w / 2 >= p.x + C.pipeW / 2) {
        score++; // tiap pipa dihitung sekali
        return { ...p, scored: true };
      }
      return p;
    });
  const last = pipes.at(-1);
  if (!last || last.x <= C.w - C.spacing) pipes.push(newPipe(last ? last.x + C.spacing : C.w + 40, last, score, rnd));
  const n = { ...s, y, vy, pipes, score };
  return pipes.some((p) => hit(n, p)) ? { ...n, dead: true } : n;
}

export const medal = (score: number) => C.medals.find(([m]) => score >= m) ?? null;
