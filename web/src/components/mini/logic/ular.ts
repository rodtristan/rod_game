// ================================================================
// ular.ts — Aturan Ular Rakus (papan 20×20). Sel = y*N + x. Tanpa tampilan, diuji di api/test/mini.spec.ts.
// ================================================================
export const CONFIG = { n: 20, startMs: 150, stepMs: 3, minMs: 70, food: 10, bonus: 50, bonusEvery: 5, bonusMs: 5000 };
const N = CONFIG.n;
export type Dir = 'U' | 'D' | 'L' | 'R';
const DX: Record<Dir, [number, number]> = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
const OPP: Record<Dir, Dir> = { U: 'D', D: 'U', L: 'R', R: 'L' };

export interface Snake {
  body: number[]; // kepala di depan
  dir: Dir;
  queue: Dir[]; // maks 2 arah tertunda
  food: number;
  bonus: { cell: number; ms: number } | null;
  eaten: number;
  score: number;
  wrap: boolean;
  dead: boolean;
  won: boolean;
}

function spawn(body: readonly number[], also: number[], rnd: () => number): number {
  const taken = new Set([...body, ...also]);
  const free: number[] = [];
  for (let c = 0; c < N * N; c++) if (!taken.has(c)) free.push(c);
  return free.length ? free[Math.floor(rnd() * free.length)] : -1; // hanya di kotak kosong
}

export function newSnake(wrap = false, rnd: () => number = Math.random): Snake {
  const y = N / 2;
  const body = [y * N + 10, y * N + 9, y * N + 8]; // tengah, panjang 3, menghadap kanan
  return { body, dir: 'R', queue: [], food: spawn(body, [], rnd), bonus: null, eaten: 0, score: 0, wrap, dead: false, won: false };
}

/** Antre arah baru: dibandingkan dengan arah terakhir di antrean, tolak balik 180° & arah sama, maks 2. */
export function turn(s: Snake, d: Dir): Snake {
  const last = s.queue.at(-1) ?? s.dir;
  if (s.queue.length >= 2 || d === last || d === OPP[last]) return s;
  return { ...s, queue: [...s.queue, d] };
}

export const interval = (s: Snake) => Math.max(CONFIG.minMs, CONFIG.startMs - CONFIG.stepMs * s.eaten);

/** Satu langkah ular. */
export function step(s: Snake, rnd: () => number = Math.random): Snake {
  if (s.dead || s.won) return s;
  const [dir, ...queue] = s.queue.length ? s.queue : [s.dir];
  const head = s.body[0];
  let x = (head % N) + DX[dir][0];
  let y = Math.floor(head / N) + DX[dir][1];
  if (s.wrap) {
    x = (x + N) % N;
    y = (y + N) % N;
  } else if (x < 0 || y < 0 || x >= N || y >= N) return { ...s, dir, queue, dead: true };
  const next = y * N + x;
  const eatFood = next === s.food;
  const eatBonus = s.bonus?.cell === next;
  // kepala boleh masuk ke sel ekor yang sedang ditinggalkan, kecuali sedang makan
  const blocked = eatFood ? s.body : s.body.slice(0, -1);
  if (blocked.includes(next)) return { ...s, dir, queue, dead: true };
  const body = [next, ...s.body];
  if (!eatFood) body.pop();
  let { food, eaten, score, bonus } = s;
  if (eatBonus) {
    score += CONFIG.bonus;
    bonus = null;
  }
  if (eatFood) {
    eaten++;
    score += CONFIG.food;
    if (body.length === N * N) return { ...s, body, dir, queue, eaten, score, food: -1, bonus: null, won: true };
    food = spawn(body, bonus ? [bonus.cell] : [], rnd);
    if (eaten % CONFIG.bonusEvery === 0) {
      const cell = spawn(body, [food], rnd);
      bonus = cell >= 0 ? { cell, ms: CONFIG.bonusMs } : null;
    }
  }
  return { ...s, body, dir, queue, food, bonus, eaten, score };
}

/** Waktu berjalan untuk makanan bonus (hilang setelah 5 detik). */
export function tick(s: Snake, ms: number): Snake {
  if (!s.bonus) return s;
  const left = s.bonus.ms - ms;
  return { ...s, bonus: left > 0 ? { ...s.bonus, ms: left } : null };
}

/** Bot pengganti: jalur terpendek (BFS) ke makanan; kalau buntu pilih arah aman dengan ruang terluas. */
export function botDir(s: Snake): Dir {
  const blocked = new Set(s.body.slice(0, -1));
  const nb = (c: number) =>
    (Object.keys(DX) as Dir[]).flatMap((d) => {
      let x = (c % N) + DX[d][0];
      let y = Math.floor(c / N) + DX[d][1];
      if (s.wrap) [x, y] = [(x + N) % N, (y + N) % N];
      else if (x < 0 || y < 0 || x >= N || y >= N) return [];
      const n = y * N + x;
      return blocked.has(n) ? [] : [[d, n] as const];
    });
  const room = (start: number) => {
    const seen = new Set([start]);
    const q = [start];
    while (q.length) for (const [, n] of nb(q.shift()!)) if (!seen.has(n)) (seen.add(n), q.push(n));
    return seen.size;
  };
  const all = nb(s.body[0]).filter(([d]) => d !== OPP[s.dir]);
  const safe = all.filter(([, n]) => room(n) >= s.body.length); // jangan masuk kantong yang lebih kecil dari badan
  const first = safe.length ? safe : all;
  const from = new Map<number, Dir>();
  const q: number[] = [];
  for (const [d, n] of first) if (!from.has(n)) (from.set(n, d), q.push(n));
  while (q.length) {
    const c = q.shift()!;
    if (c === s.food && room(c) > s.body.length / 2) return from.get(c)!;
    for (const [, n] of nb(c)) if (!from.has(n)) (from.set(n, from.get(c)!), q.push(n));
  }
  return first.sort((a, b) => room(b[1]) - room(a[1]))[0]?.[0] ?? s.dir;
}
