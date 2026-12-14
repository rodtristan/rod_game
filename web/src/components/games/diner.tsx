'use client';
// ================================================================
// diner.tsx — Warung Sibuk: permainan manajemen waktu (genre diner-dash), 5 hari × shift 2½ menit dengan target skor
// ================================================================
// Alur tamu: antre → (klik tamu lalu meja / klik meja kosong) duduk & baca menu → ✋ siap pesan → pelayan catat pesanan
// → antar nota ke dapur (klik dapur) → koki memasak → piring siap di konter (klik piring) → antar ke meja → makan
// → 💰 bayar (klik meja) → meja kotor → bersihkan (klik meja).
// Sabar tamu (♥) turun selama menunggu; habis → pergi marah (−20). Aksi sejenis beruntun = combo. Pelayan mengerjakan
// klik secara berurutan (antrean tugas) dan membawa maks. 2 piring.
// ================================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '@/api';
import { Button, cx, Icon, useToast } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { useAsync } from '@/lib/hooks';
import { fmtNumber } from '@/lib/format';
import { useSession } from '@/lib/session';
import { beep, FullscreenButton, useFullscreen } from './common';

const W = 1000;
const H = 620;
const SHIFT = 150;
const FACES = ['🧑', '👩', '👨‍🦱', '👵', '🧔', '👧', '👴', '👱‍♀️', '🧕', '👨‍🦳'];
/** Warna baju rombongan = warna kursi; duduk di kursi sewarna → bonus. */
const COLORS = [
  { name: 'merah', hex: '#dc2626' },
  { name: 'biru', hex: '#2563eb' },
  { name: 'hijau', hex: '#16a34a' },
  { name: 'kuning', hex: '#d97706' },
];
/** Tipe tamu: drain = kecepatan ♥ turun, tip = pengali bayaran, eat = lama makan. */
const TYPES = {
  biasa: { label: 'Biasa', icon: '', drain: 1, tip: 1, eat: 1 },
  buru: { label: 'Buru-buru', icon: '⏰', drain: 1.6, tip: 1.6, eat: 0.6 },
  santai: { label: 'Santai', icon: '🍵', drain: 0.6, tip: 0.8, eat: 1.5 },
} as const;
type CType = keyof typeof TYPES;
/** Hari 1–5: target lulus & target ahli, jeda kedatangan (detik), peluang rombongan besar & tamu buru-buru. */
const DAYS = [
  { goal: 300, expert: 500, spawn: 9, big: 0.15, rush: 0 },
  { goal: 450, expert: 700, spawn: 8, big: 0.25, rush: 0.15 },
  { goal: 600, expert: 900, spawn: 7, big: 0.35, rush: 0.25 },
  { goal: 750, expert: 1100, spawn: 6.2, big: 0.45, rush: 0.3 },
  { goal: 900, expert: 1300, spawn: 5.5, big: 0.5, rush: 0.35 },
];
const MENU = [
  { id: 'mie', icon: '🍜', name: 'Mie ayam', cook: 4 },
  { id: 'nasgor', icon: '🍛', name: 'Nasi goreng', cook: 5 },
  { id: 'sate', icon: '🍢', name: 'Sate', cook: 6 },
  { id: 'bakso', icon: '🥣', name: 'Bakso', cook: 4.5 },
  { id: 'es', icon: '🧋', name: 'Es teh', cook: 2.5 },
];
/** [x, y, kapasitas, warna kursi] */
const TABLES = [
  [300, 230, 2, 0],
  [520, 230, 4, 1],
  [740, 230, 2, 2],
  [300, 450, 4, 3],
  [520, 450, 2, 1],
  [740, 450, 4, 0],
] as const;
const QUEUE = [
  [80, 560],
  [80, 480],
  [80, 400],
  [80, 320],
] as const;
const PASS: [number, number] = [930, 95];
const SLOT_X = [470, 560, 650, 740, 830];
const SLOT_Y = 95;
const SPEED = 380;
/** Tamu masuk & keluar lewat pintu (di bawah papan, kiri) dengan berjalan kaki. */
const DOOR: [number, number] = [75, 700];
const WALK = 240;

type CState = 'queue' | 'toTable' | 'reading' | 'order' | 'waitFood' | 'eating' | 'pay' | 'leave';
interface Customer {
  id: number;
  faces: string[];
  color: number;
  type: CType;
  hearts: number;
  state: CState;
  table: number | null;
  dish: (typeof MENU)[number];
  timer: number;
  /** posisi sekarang & tujuan jalan; face = arah hadap (1 kanan, -1 kiri) */
  x: number;
  y: number;
  tx: number;
  ty: number;
  face: number;
  moving: boolean;
  mood?: 'happy' | 'angry';
}
const seatSpot = (t: number): [number, number] => [TABLES[t][0], TABLES[t][1] + 10];
/** Gerakkan menuju (tx, ty); true = sudah tiba. */
function walk(o: { x: number; y: number; tx: number; ty: number; face: number; moving: boolean }, speed: number, dt: number) {
  const dx = o.tx - o.x;
  const dy = o.ty - o.y;
  const d = Math.hypot(dx, dy);
  if (Math.abs(dx) > 2) o.face = dx > 0 ? 1 : -1;
  o.moving = d > 1;
  if (d <= speed * dt) {
    o.x = o.tx;
    o.y = o.ty;
    return true;
  }
  o.x += (dx / d) * speed * dt;
  o.y += (dy / d) * speed * dt;
  return false;
}
const tidyQueue = (w: World) => w.customers.filter((q) => q.state === 'queue').forEach((q, k) => ([q.tx, q.ty] = QUEUE[k]));
function leave(c: Customer, mood: 'happy' | 'angry') {
  c.state = 'leave';
  c.mood = mood;
  c.table = null;
  [c.tx, c.ty] = DOOR;
}
interface Task {
  kind: 'take' | 'drop' | 'pick' | 'serve' | 'pay' | 'clean';
  target: number;
}
interface World {
  day: number;
  /** skor hari-hari sebelumnya */
  total: number;
  t: number;
  over: boolean;
  score: number;
  tips: number;
  served: number;
  lost: number;
  combo: number;
  lastKind: string;
  nextSpawn: number;
  nextId: number;
  customers: Customer[];
  dirty: boolean[];
  waiter: { x: number; y: number; face: number; moving: boolean; tickets: { table: number; dish: (typeof MENU)[number] }[]; dishes: { table: number; dish: (typeof MENU)[number] }[]; busy: number };
  tasks: Task[];
  cooking: { table: number; dish: (typeof MENU)[number]; left: number; total: number }[];
  counter: ({ table: number; dish: (typeof MENU)[number] } | null)[];
  floats: { id: number; x: number; y: number; text: string; t: number }[];
  selected: number | null;
}

function newWorld(day = 0, total = 0): World {
  return {
    day,
    total,
    t: 0,
    over: false,
    score: 0,
    tips: 0,
    served: 0,
    lost: 0,
    combo: 0,
    lastKind: '',
    nextSpawn: 1,
    nextId: 1,
    customers: [],
    dirty: TABLES.map(() => false),
    waiter: { x: 500, y: 340, face: 1, moving: false, tickets: [], dishes: [], busy: 0 },
    tasks: [],
    cooking: [],
    counter: SLOT_X.map(() => null),
    floats: [],
    selected: null,
  };
}

const tableFree = (w: World, i: number) => !w.dirty[i] && !w.customers.some((c) => c.table === i);
const fits = (w: World, c: Customer, i: number) => tableFree(w, i) && c.faces.length <= TABLES[i][2];
const posOf = (task: Task): [number, number] =>
  task.kind === 'drop' ? PASS : task.kind === 'pick' ? [SLOT_X[task.target], SLOT_Y + 40] : [TABLES[task.target][0], TABLES[task.target][1] + 70];

function float(w: World, x: number, y: number, text: string) {
  w.floats.push({ id: w.nextId++, x, y, text, t: 1.2 });
}
function reward(w: World, kind: string, base: number, x: number, y: number) {
  w.combo = w.lastKind === kind ? w.combo + 1 : 0;
  w.lastKind = kind;
  const bonus = w.combo * 5;
  w.score += base + bonus;
  float(w, x, y, `+${base + bonus}${bonus ? ` combo×${w.combo + 1}` : ''}`);
}

/** Tamu menuju meja (berjalan dari antrean, atau dari titik lepas seret); mulai baca menu setelah tiba. */
function seat(w: World, c: Customer, table: number, from?: { x: number; y: number }) {
  c.state = 'toTable';
  c.table = table;
  c.hearts = Math.min(5, c.hearts + 1);
  if (from) [c.x, c.y] = [from.x, from.y];
  [c.tx, c.ty] = seatSpot(table);
  const [sx, sy] = seatSpot(table);
  reward(w, 'seat', 5 * c.faces.length, sx, sy - 50);
  if (TABLES[table][3] === c.color) {
    w.score += 10 * c.faces.length;
    float(w, sx, sy - 90, `🎨 kursi sewarna +${10 * c.faces.length}`);
  }
  beep(520, 0.05, 'triangle');
  tidyQueue(w);
}

/** Selesaikan tugas saat pelayan tiba. */
function perform(w: World, task: Task) {
  const wt = w.waiter;
  const atTable = task.kind !== 'drop' && task.kind !== 'pick' ? w.customers.find((c) => c.table === task.target) : undefined;
  switch (task.kind) {
    case 'take':
      if (atTable?.state !== 'order') return;
      atTable.state = 'waitFood';
      atTable.hearts = Math.min(5, atTable.hearts + 1);
      wt.tickets.push({ table: task.target, dish: atTable.dish });
      reward(w, 'take', 5, wt.x, wt.y - 60);
      return beep(700, 0.05);
    case 'drop':
      if (!wt.tickets.length) return;
      for (const tk of wt.tickets) w.cooking.push({ ...tk, left: tk.dish.cook, total: tk.dish.cook });
      reward(w, 'drop', 3 * wt.tickets.length, wt.x, wt.y - 60);
      wt.tickets = [];
      return beep(600, 0.05);
    case 'pick': {
      const d = w.counter[task.target];
      if (!d || wt.dishes.length >= 2) return;
      wt.dishes.push(d);
      w.counter[task.target] = null;
      return beep(660, 0.04);
    }
    case 'serve': {
      const k = wt.dishes.findIndex((d) => d.table === task.target);
      if (k < 0 || atTable?.state !== 'waitFood') return;
      wt.dishes.splice(k, 1);
      atTable.state = 'eating';
      atTable.timer = (4 + Math.random() * 3) * TYPES[atTable.type].eat;
      atTable.hearts = Math.min(5, atTable.hearts + 1);
      reward(w, 'serve', 10, wt.x, wt.y - 60);
      return beep(880, 0.06, 'triangle');
    }
    case 'pay': {
      if (atTable?.state !== 'pay') return;
      leave(atTable, 'happy');
      w.dirty[task.target] = true;
      w.served += atTable.faces.length;
      // bayaran per orang + tip dari sisa ♥ (tamu buru-buru memberi tip lebih besar)
      const tip = Math.round(Math.ceil(atTable.hearts) * 4 * atTable.faces.length * TYPES[atTable.type].tip);
      w.tips += tip;
      reward(w, 'pay', 15 * atTable.faces.length + tip, wt.x, wt.y - 60);
      return beep(1046, 0.08, 'triangle', 0.05);
    }
    case 'clean':
      if (!w.dirty[task.target]) return;
      w.dirty[task.target] = false;
      wt.busy = 0.6;
      reward(w, 'clean', 5, wt.x, wt.y - 60);
      return beep(400, 0.05);
  }
}

function step(w: World, dt: number) {
  if (w.over) return;
  w.t += dt;
  // tamu datang
  w.nextSpawn -= dt;
  const queue = w.customers.filter((c) => c.state === 'queue');
  const day = DAYS[w.day];
  if (w.nextSpawn <= 0 && w.t < SHIFT - 15) {
    if (queue.length < QUEUE.length) {
      const [tx, ty] = QUEUE[queue.length];
      const r = Math.random();
      const size = r < day.big ? 3 + Math.round(Math.random()) : r < day.big + 0.35 ? 2 : 1;
      const type: CType = Math.random() < day.rush ? 'buru' : Math.random() < 0.2 ? 'santai' : 'biasa';
      const faces = Array.from({ length: size }, () => FACES[Math.floor(Math.random() * FACES.length)]);
      const [x, y] = DOOR;
      w.customers.push({ id: w.nextId++, faces, color: Math.floor(Math.random() * COLORS.length), type, hearts: 5, state: 'queue', table: null, dish: MENU[Math.floor(Math.random() * MENU.length)], timer: 0, x, y, tx, ty, face: 1, moving: true });
      beep(330, 0.06, 'sine', 0.02);
    }
    w.nextSpawn = day.spawn * (0.8 + Math.random() * 0.4);
  }
  // tamu
  for (const c of [...w.customers]) {
    const arrived = walk(c, WALK, dt);
    if (arrived && c.state === 'toTable') {
      c.state = 'reading';
      c.timer = 2.5 + Math.random() * 2;
    }
    if (arrived && c.state === 'leave') {
      w.customers = w.customers.filter((x) => x !== c);
      continue;
    }
    const waiting = c.state === 'queue' || c.state === 'order' || c.state === 'waitFood' || c.state === 'pay';
    if (waiting) c.hearts -= (dt / (c.state === 'waitFood' ? 9 : 7)) * TYPES[c.type].drain;
    if (c.state === 'reading' || c.state === 'eating') {
      c.timer -= dt;
      if (c.timer <= 0) c.state = c.state === 'reading' ? 'order' : 'pay';
    }
    if (waiting && c.hearts <= 0) {
      const t = c.table;
      if (t !== null) w.dirty[t] = true;
      w.waiter.dishes = w.waiter.dishes.filter((d) => d.table !== t);
      w.waiter.tickets = w.waiter.tickets.filter((d) => d.table !== t);
      w.cooking = w.cooking.filter((d) => d.table !== t);
      w.counter = w.counter.map((d) => (d && d.table === t ? null : d));
      w.score = Math.max(0, w.score - 20);
      w.lost += c.faces.length;
      w.combo = 0;
      float(w, c.x, c.y - 40, '😡 −20');
      beep(150, 0.25, 'sawtooth', 0.04);
      leave(c, 'angry');
      tidyQueue(w);
    }
  }
  // dapur
  for (const ck of w.cooking) ck.left -= dt;
  for (const ck of w.cooking.filter((x) => x.left <= 0)) {
    const slot = w.counter.indexOf(null);
    if (slot < 0) break;
    w.counter[slot] = { table: ck.table, dish: ck.dish };
    w.cooking = w.cooking.filter((x) => x !== ck);
    beep(1200, 0.04, 'sine', 0.02);
  }
  // pelayan
  const wt = w.waiter;
  wt.moving = false;
  if (wt.busy > 0) wt.busy -= dt;
  else if (w.tasks.length) {
    const [tx, ty] = posOf(w.tasks[0]);
    const go = { ...wt, tx, ty };
    const arrived = walk(go, SPEED, dt);
    Object.assign(wt, { x: go.x, y: go.y, face: go.face, moving: !arrived });
    if (arrived) perform(w, w.tasks.shift()!);
  }
  for (const f of w.floats) f.t -= dt;
  w.floats = w.floats.filter((f) => f.t > 0);
  if (w.t >= SHIFT) w.over = true;
}

const BUBBLE: Record<CState, string> = { queue: '', toTable: '', reading: '📖', order: '✋', waitFood: '', eating: '😋', pay: '💰', leave: '' };

/** Orang: kepala emoji, baju sewarna rombongan, kaki berayun saat induknya ber-class `walking` (lihat globals.css). */
function Person({ head, shirt, legs, delay }: { head: string; shirt: string; legs: boolean; delay: number }) {
  const lag = { animationDelay: `-${delay}s` };
  return (
    <span className="walker flex flex-col items-center" style={lag}>
      <span className="text-4xl leading-none">{head}</span>
      <span className="-mt-1 h-5 w-7 rounded-t-xl ring-1 ring-black/20" style={{ background: shirt }} />
      {legs && (
        <span className="flex gap-1">
          <span className="leg h-3.5 w-2 origin-top rounded-b bg-slate-700" style={lag} />
          <span className="leg h-3.5 w-2 origin-top rounded-b bg-slate-700" style={lag} />
        </span>
      )}
    </span>
  );
}

export default function Diner() {
  // loop & klik memutasi world (ref); render membaca salinan dangkal (w) yang disetel ±40×/detik
  const [w, setSnap] = useState<World>(newWorld);
  const world = useRef<World>(w);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ score: number; passed: boolean; final: boolean; best?: number } | null>(null);
  /** tamu yang sedang diseret (koordinat papan) */
  const [drag, setDrag] = useState<{ id: number; x: number; y: number } | null>(null);
  const [run, setRun] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const { me } = useSession();
  const fs = useFullscreen();
  const toast = useToast();
  const board = useAsync(`lb:diner:${run}:${!!result}`, () => request<{ solo: { Name: string; best: number }[] }>('get', 'games/leaderboard', undefined, { query: { game: 'diner' } }));

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const finish = useCallback(
    async (w: World) => {
      setRunning(false);
      setDrag(null);
      const passed = w.score >= DAYS[w.day].goal;
      const final = !passed || w.day === DAYS.length - 1;
      const total = w.total + w.score;
      setResult({ score: total, passed, final });
      if (!final) return; // lanjut ke hari berikutnya; skor dikirim saat perjalanan berakhir
      try {
        const r = await request<{ best: number }>('post', 'games/scores', { game: 'diner', score: total, meta: { days: w.day + (passed ? 1 : 0), served: w.served, lost: w.lost } });
        setResult({ score: total, passed, final, best: r.best });
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    },
    [toast],
  );

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      step(world.current, dt);
      acc += dt;
      if (acc > 1 / 40) {
        acc = 0;
        setSnap({ ...world.current });
      }
      if (world.current.over) {
        setSnap({ ...world.current });
        return void finish(world.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, finish]);

  const start = (day = 0, total = 0) => {
    world.current = newWorld(day, total);
    setSnap(world.current);
    setResult(null);
    setRun((r) => r + 1);
    setRunning(true);
  };

  const queue = (t: Task) => {
    if (!running) return;
    world.current.tasks.push(t);
    beep(900, 0.02, 'square', 0.01);
  };
  const clickTable = (i: number) => {
    if (!running) return;
    const w = world.current;
    const c = w.customers.find((x) => x.table === i);
    if (!c) {
      if (w.dirty[i]) return queue({ kind: 'clean', target: i });
      const sel = w.customers.find((x) => x.id === w.selected && x.state === 'queue');
      const pick = sel ?? w.customers.find((x) => x.state === 'queue' && fits(w, x, i));
      if (pick && fits(w, pick, i)) seat(w, pick, i);
      else if (pick) float(w, TABLES[i][0], TABLES[i][1] - 60, `meja ${TABLES[i][2]} kursi — rombongan ${pick.faces.length} orang`);
      w.selected = null;
      return;
    }
    if (c.state === 'order') queue({ kind: 'take', target: i });
    else if (c.state === 'waitFood') queue({ kind: 'serve', target: i });
    else if (c.state === 'pay') queue({ kind: 'pay', target: i });
  };
  const left = Math.max(0, SHIFT - w.t);
  const day = DAYS[w.day];
  const stars = w.score >= day.expert ? 3 : w.score >= day.goal ? 2 : w.score >= day.goal / 2 ? 1 : 0;
  // seret tamu dari antrean ke meja (mouse & sentuh); koordinat layar → koordinat papan
  const toBoard = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };
  const tableAt = (x: number, y: number) => TABLES.findIndex(([tx, ty]) => Math.abs(x - tx) < 95 && Math.abs(y - ty) < 75);
  const dropDrag = (e: React.PointerEvent) => {
    if (!drag) return;
    const { x, y } = toBoard(e);
    const i = tableAt(x, y);
    const w = world.current;
    const c = w.customers.find((q) => q.id === drag.id && q.state === 'queue');
    setDrag(null);
    if (c && i >= 0) {
      if (fits(w, c, i)) seat(w, c, i, { x, y: y + 40 });
      else float(w, TABLES[i][0], TABLES[i][1] - 60, tableFree(w, i) ? `meja ${TABLES[i][2]} kursi — terlalu kecil` : 'meja belum siap');
      w.selected = null;
    }
  };

  return (
    <main className={cx('mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-3 sm:p-6 lg:flex-row', fs.full && 'max-w-none', fs.className)}>
      <div className="min-w-0 flex-1">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <GameLogo code="diner" className="size-10" />
          <h1 className="text-xl font-bold text-highlighted">Warung Sibuk</h1>
          <div className="ms-auto flex flex-wrap gap-1.5 text-sm">
            <span className="rounded-full bg-primary/15 px-3 py-1 font-semibold text-primary">Hari {w.day + 1}/{DAYS.length}</span>
            <span className="rounded-full bg-elevated px-3 py-1" title={`Target ${day.goal} · ahli ${day.expert}`}>
              ⭐ {fmtNumber(w.score)} / {fmtNumber(day.goal)}
              <span className="ms-2 inline-block h-1.5 w-16 overflow-hidden rounded bg-black/10 align-middle">
                <span className={cx('block h-full', w.score >= day.goal ? 'bg-success' : 'bg-warning')} style={{ width: `${Math.min(100, (w.score / day.expert) * 100)}%` }} />
              </span>
            </span>
            <span className={cx('rounded-full px-3 py-1', left < 20 && running ? 'animate-pulse bg-error/20 text-error' : 'bg-elevated')}>
              ⏱️ {Math.floor(left / 60)}:{String(Math.floor(left % 60)).padStart(2, '0')}
            </span>
            <span className="rounded-full bg-elevated px-3 py-1">😊 {w.served} · 😡 {w.lost}</span>
            {w.combo > 0 && <span className="animate-pop rounded-full bg-warning/20 px-3 py-1 font-bold text-warning">combo ×{w.combo + 1}</span>}
            <FullscreenButton full={fs.full} toggle={fs.toggle} />
          </div>
        </div>
        <div
          ref={box}
          className={cx('relative w-full overflow-hidden rounded-2xl shadow-2xl ring-4 ring-amber-900/40 select-none', drag && 'touch-none')}
          style={{ aspectRatio: `${W} / ${H}` }}
          onPointerMove={(e) => drag && setDrag({ ...drag, ...toBoard(e) })}
          onPointerUp={dropDrag}
          onPointerCancel={() => setDrag(null)}
        >
          <div className="absolute left-0 top-0 origin-top-left" style={{ width: W, height: H, transform: `scale(${scale})` }}>
            {/* lantai & dinding */}
            <div className="absolute inset-0" style={{ background: 'repeating-conic-gradient(#fde68a 0% 25%, #fcd34d 0% 50%) 0 0 / 60px 60px' }} />
            <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-orange-800 to-orange-700 shadow-lg" />
            {/* dapur */}
            <div className="absolute left-[400px] top-[8px] flex h-[60px] w-[560px] items-center gap-3 rounded-xl bg-zinc-700/80 px-3 text-white">
              <span className="text-4xl">👨‍🍳</span>
              <div className="flex flex-1 gap-2 overflow-hidden">
                {w.cooking.map((ck, k) => (
                  <div key={k} className="flex w-14 flex-col items-center">
                    <span className="text-2xl">{ck.dish.icon}</span>
                    <div className="h-1.5 w-full overflow-hidden rounded bg-white/20">
                      <div className="h-full bg-orange-400" style={{ width: `${(1 - ck.left / ck.total) * 100}%` }} />
                    </div>
                  </div>
                ))}
                {!w.cooking.length && <span className="self-center text-sm text-white/60">dapur siap memasak…</span>}
              </div>
            </div>
            {/* konter piring */}
            <div className="absolute left-[420px] top-[78px] h-[40px] w-[480px] rounded-md bg-stone-300 shadow-md" />
            {SLOT_X.map((x, k) => {
              const d = w.counter[k];
              return (
                <button key={k} onClick={() => d && queue({ kind: 'pick', target: k })} className={cx('absolute flex size-[56px] -translate-x-1/2 items-center justify-center rounded-full', d && 'animate-bounce bg-white shadow-lg ring-2 ring-orange-400')} style={{ left: x, top: SLOT_Y - 30 }}>
                  {d && (
                    <span className="relative text-3xl">
                      {d.dish.icon}
                      <span className="absolute -right-3 -top-2 rounded-full bg-orange-600 px-1.5 text-xs font-bold text-white">{d.table + 1}</span>
                    </span>
                  )}
                </button>
              );
            })}
            {/* loket nota */}
            <button onClick={() => queue({ kind: 'drop', target: 0 })} className={cx('absolute flex h-[64px] w-[64px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-xl bg-white text-xs font-bold text-orange-700 shadow-lg ring-2', w.waiter.tickets.length ? 'animate-pulse ring-orange-500' : 'ring-orange-200')} style={{ left: PASS[0], top: PASS[1] + 6 }}>
              <span className="text-2xl">🧾</span>nota
            </button>
            {/* pintu & antrean */}
            <div className="absolute bottom-0 left-0 flex h-[340px] w-[150px] items-start justify-center rounded-tr-3xl bg-emerald-800/25 pt-2 text-xs font-bold text-emerald-900">PINTU MASUK</div>
            {/* meja */}
            {TABLES.map(([x, y, cap, col], i) => {
              const c = w.customers.find((q) => q.table === i);
              const held = w.customers.find((q) => q.id === (drag?.id ?? w.selected) && q.state === 'queue');
              const ready = !c && !w.dirty[i] && (held ? fits(w, held, i) : w.customers.some((q) => q.state === 'queue' && fits(w, q, i)));
              const hover = drag && tableAt(drag.x, drag.y) === i;
              const chair = COLORS[col].hex;
              return (
                <button key={i} onClick={() => clickTable(i)} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: x, top: y }} aria-label={`Meja ${i + 1}, ${cap} kursi ${COLORS[col].name}`}>
                  <div className={cx('relative flex h-[90px] items-center justify-center rounded-2xl bg-gradient-to-b from-amber-700 to-amber-900 shadow-xl ring-4 transition', cap === 4 ? 'w-[170px]' : 'w-[120px]', hover ? (ready ? 'scale-105 ring-emerald-300' : 'ring-red-400') : ready ? 'ring-emerald-400' : 'ring-amber-950/30')}>
                    <span className="absolute left-2 top-1 text-xs font-bold text-amber-200">{i + 1} · {cap} kursi</span>
                    {w.dirty[i] && <span className="text-4xl">🍽️</span>}
                    {c?.state === 'eating' && <span className="text-4xl">{c.dish.icon}</span>}
                  </div>
                  {/* kursi berwarna: kiri & kanan, 1 atau 2 per sisi */}
                  {Array.from({ length: cap }, (_, k) => (
                    <span key={k} className="absolute h-9 w-6 rounded-md shadow ring-2 ring-black/20" style={{ background: chair, [k % 2 ? 'right' : 'left']: -26, top: cap === 2 ? 26 : 6 + Math.floor(k / 2) * 42 }} />
                  ))}
                </button>
              );
            })}
            {/* tamu */}
            {w.customers.map((c) => {
              const dragging = drag?.id === c.id;
              const [px, py] = dragging ? [drag.x, drag.y + 40] : [c.x, c.y];
              const standing = c.state === 'queue' || c.state === 'toTable' || c.state === 'leave';
              return (
                <button
                  key={c.id}
                  onClick={() => c.state === 'queue' && (world.current.selected = c.id)}
                  onPointerDown={(e) => {
                    if (c.state !== 'queue' || !running) return;
                    e.currentTarget.releasePointerCapture?.(e.pointerId); // event move diterima papan
                    world.current.selected = c.id;
                    setDrag({ id: c.id, ...toBoard(e) });
                  }}
                  aria-label={`Rombongan ${c.faces.length} orang, baju ${COLORS[c.color].name}${TYPES[c.type].icon ? `, ${TYPES[c.type].label}` : ''}`}
                  className={cx('absolute left-0 top-0 flex flex-col items-center will-change-transform', c.moving && !dragging && 'walking', c.state === 'queue' && 'cursor-grab touch-none', (dragging || c.state === 'leave') && 'pointer-events-none')}
                  style={{ transform: `translate(${px}px, ${py}px) translate(-50%, -100%) scale(${dragging ? 1.15 : w.selected === c.id ? 1.1 : 1})`, zIndex: dragging ? 55 : 30 }}
                >
                  {(BUBBLE[c.state] || c.state === 'waitFood' || c.state === 'leave') && (
                    <span className={cx('mb-1 rounded-full bg-white px-2 py-0.5 text-xl shadow', (c.state === 'order' || c.state === 'pay') && 'animate-bounce')}>
                      {c.state === 'waitFood' ? `⏳${c.dish.icon}` : c.state === 'leave' ? (c.mood === 'angry' ? '😡' : '😊💸') : BUBBLE[c.state]}
                    </span>
                  )}
                  {/* rombongan berjalan berderet; baju = warna kursi favorit; menghadap arah jalan */}
                  <span className={cx('flex items-end gap-0.5 rounded-2xl px-1 drop-shadow', w.selected === c.id && 'ring-4 ring-sky-400')} style={{ transform: `scaleX(${c.face})` }}>
                    {c.faces.map((f, k) => (
                      <Person key={k} head={f} shirt={COLORS[c.color].hex} legs={standing || dragging} delay={k * 0.11} />
                    ))}
                  </span>
                  {c.state !== 'leave' && (
                    <span className="mt-0.5 rounded bg-black/45 px-1 text-[11px] leading-tight text-red-300">
                      {TYPES[c.type].icon && <span className="me-0.5">{TYPES[c.type].icon}</span>}
                      {'♥'.repeat(Math.max(0, Math.ceil(c.hearts)))}
                    </span>
                  )}
                </button>
              );
            })}
            {/* pelayan */}
            <div className={cx('pointer-events-none absolute left-0 top-0 flex flex-col items-center will-change-transform', w.waiter.moving && 'walking')} style={{ transform: `translate(${w.waiter.x}px, ${w.waiter.y}px) translate(-50%, -100%)`, zIndex: 40 }}>
              <div className="flex gap-0.5">
                {w.waiter.tickets.map((_, k) => (
                  <span key={k} className="text-lg">🧾</span>
                ))}
                {w.waiter.dishes.map((d, k) => (
                  <span key={`d${k}`} className="relative text-2xl">
                    {d.dish.icon}
                    <span className="absolute -right-1 -top-1 rounded-full bg-orange-600 px-1 text-[10px] font-bold text-white">{d.table + 1}</span>
                  </span>
                ))}
              </div>
              {/* pelayan: kepala inisial, kemeja putih + celemek warna pemain, kaki berayun saat berjalan */}
              <span className="walker flex flex-col items-center">
                <span className="z-10 flex size-12 items-center justify-center rounded-full border-4 border-white text-xl font-black text-white shadow-xl" style={{ background: me?.user.Color ?? '#7c3aed' }}>
                  {me?.user.Name.slice(0, 1).toUpperCase() ?? '🙂'}
                </span>
                <span className="-mt-1.5 flex h-8 w-11 justify-center rounded-t-2xl bg-white shadow ring-1 ring-black/15">
                  <span className="mt-2 h-6 w-6 rounded-t-md" style={{ background: me?.user.Color ?? '#7c3aed' }} />
                </span>
                <span className="flex gap-1.5">
                  <span className="leg h-4 w-2.5 origin-top rounded-b bg-slate-800" />
                  <span className="leg h-4 w-2.5 origin-top rounded-b bg-slate-800" />
                </span>
              </span>
              <span aria-hidden className="-mt-1 h-3 w-14 rounded-full bg-black/30 blur-[2px]" />
              {w.tasks.length > 0 && <span className="mt-0.5 rounded-full bg-sky-600 px-1.5 text-[11px] font-bold text-white">{w.tasks.length} tugas</span>}
            </div>
            {w.floats.map((f) => (
              <span key={f.id} className="pointer-events-none absolute -translate-x-1/2 text-lg font-black text-emerald-700 drop-shadow" style={{ left: f.x, top: f.y - (1.2 - f.t) * 40, opacity: Math.min(1, f.t * 2), zIndex: 50 }}>
                {f.text}
              </span>
            ))}
            {!running && (
              <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/45 p-6">
                <div className="animate-pop max-w-md rounded-2xl bg-default p-6 text-center shadow-2xl">
                  {result ? (
                    <>
                      <div className="text-4xl">{'⭐'.repeat(stars) || '😓'}</div>
                      <div className="mt-2 text-2xl font-bold text-highlighted">
                        {!result.passed ? `Hari ${w.day + 1} gagal` : result.final ? 'Semua hari selesai! 🎉' : `Hari ${w.day + 1} selesai!`}
                      </div>
                      <p className="text-muted">
                        Skor hari ini <b>{fmtNumber(w.score)}</b> (target {fmtNumber(day.goal)}, ahli {fmtNumber(day.expert)}) · tip {fmtNumber(w.tips)} · {w.served} tamu puas · {w.lost} pergi
                      </p>
                      <p className="mt-1 text-sm text-muted">
                        Total <b>{fmtNumber(result.score)}</b>
                        {result.best !== undefined && <> · rekor {fmtNumber(result.best)}</>}
                      </p>
                    </>
                  ) : (
                    <>
                      <GameLogo code="diner" className="mx-auto size-20" />
                      <div className="mt-2 text-2xl font-bold text-highlighted">Warung Sibuk</div>
                      <p className="mt-1 text-sm text-muted">
                        5 hari, tiap hari 2½ menit. Seret rombongan ke meja yang muat (kursi sewarna = bonus), catat pesanan, antar nota ke dapur, sajikan, terima bayaran, bersihkan meja. Capai target skor untuk lanjut ke hari berikutnya!
                      </p>
                    </>
                  )}
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {result?.passed && !result.final ? (
                      <Button size="md" icon="play" onClick={() => start(w.day + 1, result.score)}>
                        Lanjut ke hari {w.day + 2}
                      </Button>
                    ) : result && !result.passed ? (
                      <>
                        <Button size="md" icon="refresh-cw" onClick={() => start(w.day, w.total)}>Ulangi hari {w.day + 1}</Button>
                        <Button size="md" variant="soft" color="neutral" icon="play" onClick={() => start()}>Mulai dari hari 1</Button>
                      </>
                    ) : (
                      <Button size="md" icon="play" onClick={() => start()}>
                        {result ? 'Main lagi' : 'Buka warung'}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <aside className="flex w-full flex-col gap-3 lg:w-72">
        <div className="rounded-xl bg-elevated/40 p-3 text-xs text-muted ring-1 ring-default">
          <b className="text-highlighted">Cara main</b>
          <ol className="mt-1 list-decimal space-y-0.5 ps-4">
            <li>Seret rombongan dari antrean ke meja yang muat (meja 2 atau 4 kursi). Kursi sewarna baju = bonus 🎨. Bisa juga klik meja kosong bercahaya hijau.</li>
            <li>✋ → klik meja untuk mencatat pesanan.</li>
            <li>Klik 🧾 nota di dapur untuk menyerahkan pesanan.</li>
            <li>Piring siap → klik piring (bernomor meja), lalu klik mejanya.</li>
            <li>💰 → klik meja untuk menerima bayaran, 🍽️ → klik untuk membersihkan.</li>
          </ol>
          <p className="mt-1">Klik beberapa tugas sekaligus — pelayan mengerjakannya berurutan. Aksi sejenis beruntun = combo! Tip = sisa ♥ × jumlah tamu.</p>
          <p className="mt-1">⏰ Buru-buru: ♥ cepat habis tapi tip besar · 🍵 Santai: sabar, makan lama.</p>
        </div>
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-highlighted">
            <Icon name="trophy" className="size-4 text-warning" /> Papan skor
          </div>
          <ol className="flex flex-col gap-1 text-sm">
            {(board.data?.solo ?? []).slice(0, 10).map((r, i) => (
              <li key={i} className="flex justify-between">
                <span>
                  {['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} {r.Name}
                </span>
                <b>{fmtNumber(r.best)}</b>
              </li>
            ))}
            {!board.data?.solo.length && <li className="text-muted">Belum ada skor.</li>}
          </ol>
        </div>
      </aside>
    </main>
  );
}
