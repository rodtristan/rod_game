// ================================================================
// bata.ts — Aturan Pecah Bata (area 480×640, bata 8×6, 3 nyawa). Bola = arah satuan (dx, dy) × laju.
// Tanpa tampilan, diuji di api/test/mini.spec.ts.
// ================================================================
export const CONFIG = {
  w: 480,
  h: 640,
  cols: 8,
  rows: 6,
  brickTop: 70,
  brickH: 22,
  gapPx: 4,
  paddle: { y: 596, w: 84, h: 12, wide: 132, keySpeed: 620 },
  r: 7,
  speed: 320,
  speedUp: 1.05, // +5% tiap 10 bata
  maxSpeed: 560,
  lives: 3,
  maxLives: 5,
  dropChance: 0.15,
  dropSpeed: 160,
  wideMs: 10, // detik
  slowMs: 8,
  slowFactor: 0.6,
  stuckSecs: 15,
  maxAngle: Math.PI / 3, // 60°
};
const C = CONFIG;
export const BRICK_W = (C.w - C.gapPx * (C.cols + 1)) / C.cols;

/** '.' kosong · '1' biasa (1 pukulan, 10) · '2' kuat (2 pukulan, 25) · '#' baja (tak bisa hancur). */
export const LEVELS = [
  ['22222222', '11111111', '11111111', '11111111', '11111111', '11111111'],
  ['2.2222.2', '11111111', '#11..11#', '11111111', '1#1111#1', '11111111'],
  ['22#22#22', '1111111.', '.1111111', '#2#22#2#', '11111111', '11.11.11'],
  ['22222222', '1#1##1#1', '11111111', '2..22..2', '#111111#', '11111111'],
];

export type Power = 'lebar' | 'tiga' | 'lambat' | 'nyawa';
export interface Brick {
  x: number;
  y: number;
  hp: number; // Infinity = baja
  kind: '1' | '2' | '#';
}
export interface Ball {
  x: number;
  y: number;
  dx: number;
  dy: number;
}
export interface Drop {
  x: number;
  y: number;
  p: Power;
}
export interface Bata {
  level: number;
  bricks: Brick[];
  balls: Ball[];
  stuck: boolean; // bola menempel di papan
  px: number; // tengah papan
  lives: number;
  score: number;
  broken: number;
  speed: number;
  wide: number; // sisa detik
  slow: number;
  drops: Drop[];
  since: number; // detik sejak bola terakhir kena papan
  over: boolean;
  cleared: boolean;
}

export function layout(level: number): Brick[] {
  const rows = LEVELS[level % LEVELS.length];
  const out: Brick[] = [];
  rows.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch === '.') return;
      out.push({ x: C.gapPx + c * (BRICK_W + C.gapPx), y: C.brickTop + r * (C.brickH + C.gapPx), hp: ch === '#' ? Infinity : Number(ch), kind: ch as Brick['kind'] });
    }),
  );
  return out;
}

export function newBata(level = 0, keep?: Pick<Bata, 'score' | 'lives'>): Bata {
  return { level, bricks: layout(level), balls: [{ x: C.w / 2, y: C.paddle.y - C.r, dx: 0, dy: -1 }], stuck: true, px: C.w / 2, lives: keep?.lives ?? C.lives, score: keep?.score ?? 0, broken: 0, speed: C.speed, wide: 0, slow: 0, drops: [], since: 0, over: false, cleared: false };
}
export const paddleW = (s: Bata) => (s.wide > 0 ? C.paddle.wide : C.paddle.w);
export const movePaddle = (s: Bata, x: number): Bata => {
  const half = paddleW(s) / 2;
  return { ...s, px: Math.max(half, Math.min(C.w - half, x)) };
};

/** Pantulan papan: selisih −1..1 → sudut ±60° dari tegak; laju tetap, tidak pernah mendatar. */
export function paddleBounce(ballX: number, px: number, pw: number) {
  const diff = Math.max(-1, Math.min(1, (ballX - px) / (pw / 2)));
  const a = diff * C.maxAngle;
  return { dx: Math.sin(a), dy: -Math.cos(a) };
}

export function launch(s: Bata): Bata {
  if (!s.stuck) return s;
  const d = paddleBounce(s.px + 10, s.px, paddleW(s)); // sedikit miring agar tidak lurus vertikal
  return { ...s, stuck: false, since: 0, balls: s.balls.map((b) => ({ ...b, ...d })) };
}

const SUB = 3; // sub-langkah per langkah tetap → maks ±1,6 px per sub-langkah pada 560 px/dtk (tidak menembus)

export function step(s0: Bata, dt: number, rnd: () => number = Math.random): Bata {
  if (s0.over || s0.cleared) return s0;
  const s: Bata = { ...s0, bricks: s0.bricks.map((b) => ({ ...b })), balls: s0.balls.map((b) => ({ ...b })), drops: s0.drops.map((d) => ({ ...d })) };
  s.wide = Math.max(0, s.wide - dt);
  s.slow = Math.max(0, s.slow - dt);
  const pw = paddleW(s);
  const top = C.paddle.y;
  if (s.stuck) {
    s.balls = [{ x: s.px, y: top - C.r, dx: 0, dy: -1 }];
    return s;
  }
  s.since += dt;
  const v = s.speed * (s.slow > 0 ? C.slowFactor : 1);
  const h = dt / SUB;
  for (const b of s.balls)
    for (let k = 0; k < SUB; k++) {
      b.x += b.dx * v * h;
      b.y += b.dy * v * h;
      // dinding kiri, kanan, atas
      if (b.x < C.r) [b.x, b.dx] = [C.r, Math.abs(b.dx)];
      if (b.x > C.w - C.r) [b.x, b.dx] = [C.w - C.r, -Math.abs(b.dx)];
      if (b.y < C.r) [b.y, b.dy] = [C.r, Math.abs(b.dy)];
      // papan: kena dari atas ATAU samping → selalu dipantulkan ke atas dan diletakkan di atas papan (tidak tersangkut)
      if (b.dy > 0 && b.y + C.r >= top && b.y - C.r <= top + C.paddle.h && b.x + C.r >= s.px - pw / 2 && b.x - C.r <= s.px + pw / 2) {
        Object.assign(b, paddleBounce(b.x, s.px, pw));
        b.y = top - C.r;
        s.since = 0;
      }
      // bata: satu pantulan per sub-langkah
      for (const br of s.bricks) {
        if (br.hp <= 0) continue;
        const nx = Math.max(br.x, Math.min(b.x, br.x + BRICK_W));
        const ny = Math.max(br.y, Math.min(b.y, br.y + C.brickH));
        if ((b.x - nx) ** 2 + (b.y - ny) ** 2 > C.r * C.r) continue;
        const penX = Math.min(b.x + C.r - br.x, br.x + BRICK_W - (b.x - C.r));
        const penY = Math.min(b.y + C.r - br.y, br.y + C.brickH - (b.y - C.r));
        if (penX < penY) {
          b.dx = b.x < br.x + BRICK_W / 2 ? -Math.abs(b.dx) : Math.abs(b.dx);
          b.x += b.dx > 0 ? penX : -penX;
        } else {
          b.dy = b.y < br.y + C.brickH / 2 ? -Math.abs(b.dy) : Math.abs(b.dy);
          b.y += b.dy > 0 ? penY : -penY;
        }
        if (br.hp !== Infinity) {
          br.hp--;
          if (br.hp === 0) {
            s.score += br.kind === '2' ? 25 : 10;
            s.broken++;
            if (s.broken % 10 === 0) s.speed = Math.min(C.maxSpeed, s.speed * C.speedUp);
            if (rnd() < C.dropChance) s.drops.push({ x: br.x + BRICK_W / 2, y: br.y + C.brickH / 2, p: (['lebar', 'tiga', 'lambat', 'nyawa'] as const)[Math.floor(rnd() * 4)] });
          }
        }
        break;
      }
    }
  // terjebak di antara bata baja: 15 dtk tanpa kena papan → ubah sudut sedikit
  if (s.since > C.stuckSecs) {
    s.balls = s.balls.map((b) => {
      const a = Math.atan2(b.dx, -b.dy) + (rnd() < 0.5 ? -0.25 : 0.25);
      const dy = -Math.cos(a);
      return { ...b, dx: Math.sin(a), dy: Math.abs(dy) < 0.3 ? Math.sign(dy || 1) * 0.3 : dy };
    });
    s.since = 0;
  }
  // bonus jatuh
  s.drops = s.drops.filter((d) => {
    d.y += C.dropSpeed * dt;
    if (d.y >= top && d.y <= top + C.paddle.h + 10 && Math.abs(d.x - s.px) <= pw / 2 + 10) {
      if (d.p === 'lebar') s.wide = C.wideMs;
      if (d.p === 'lambat') s.slow = C.slowMs;
      if (d.p === 'nyawa') s.lives = Math.min(C.maxLives, s.lives + 1);
      if (d.p === 'tiga' && s.balls.length) {
        const b = s.balls[0];
        const a = Math.atan2(b.dx, -b.dy);
        for (const o of [-0.35, 0.35]) s.balls.push({ x: b.x, y: b.y, dx: Math.sin(a + o), dy: -Math.abs(Math.cos(a + o)) });
      }
      return false;
    }
    return d.y < C.h;
  });
  // bola jatuh; nyawa berkurang hanya jika semua bola jatuh
  s.balls = s.balls.filter((b) => b.y - C.r < C.h);
  if (!s.balls.length) {
    s.lives--;
    if (s.lives <= 0) return { ...s, lives: 0, over: true };
    return { ...s, stuck: true, speed: C.speed, slow: 0, wide: 0, drops: [], balls: [{ x: s.px, y: top - C.r, dx: 0, dy: -1 }] };
  }
  if (!s.bricks.some((b) => b.hp > 0 && b.hp !== Infinity)) s.cleared = true;
  return s;
}
