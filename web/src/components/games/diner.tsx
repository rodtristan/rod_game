'use client';
// ================================================================
// diner.tsx — Warung Sibuk: permainan manajemen waktu (gaya diner-dash) satu shift 3 menit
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
import { beep } from './common';

const W = 1000;
const H = 620;
const SHIFT = 180;
const FACES = ['🧑', '👩', '👨‍🦱', '👵', '🧔', '👧', '👴', '👱‍♀️', '🧕', '👨‍🦳'];
const MENU = [
  { id: 'mie', icon: '🍜', name: 'Mie ayam', cook: 4 },
  { id: 'nasgor', icon: '🍛', name: 'Nasi goreng', cook: 5 },
  { id: 'sate', icon: '🍢', name: 'Sate', cook: 6 },
  { id: 'bakso', icon: '🥣', name: 'Bakso', cook: 4.5 },
  { id: 'es', icon: '🧋', name: 'Es teh', cook: 2.5 },
];
const TABLES = [
  [300, 230],
  [520, 230],
  [740, 230],
  [300, 450],
  [520, 450],
  [740, 450],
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

type CState = 'queue' | 'reading' | 'order' | 'waitFood' | 'eating' | 'pay';
interface Customer {
  id: number;
  face: string;
  hearts: number;
  state: CState;
  table: number | null;
  dish: (typeof MENU)[number];
  timer: number;
  x: number;
  y: number;
}
interface Task {
  kind: 'take' | 'drop' | 'pick' | 'serve' | 'pay' | 'clean';
  target: number;
}
interface World {
  t: number;
  over: boolean;
  score: number;
  served: number;
  lost: number;
  combo: number;
  lastKind: string;
  nextSpawn: number;
  nextId: number;
  customers: Customer[];
  dirty: boolean[];
  waiter: { x: number; y: number; tickets: { table: number; dish: (typeof MENU)[number] }[]; dishes: { table: number; dish: (typeof MENU)[number] }[]; busy: number };
  tasks: Task[];
  cooking: { table: number; dish: (typeof MENU)[number]; left: number; total: number }[];
  counter: ({ table: number; dish: (typeof MENU)[number] } | null)[];
  floats: { id: number; x: number; y: number; text: string; t: number }[];
  selected: number | null;
}

function newWorld(): World {
  return {
    t: 0,
    over: false,
    score: 0,
    served: 0,
    lost: 0,
    combo: 0,
    lastKind: '',
    nextSpawn: 1,
    nextId: 1,
    customers: [],
    dirty: TABLES.map(() => false),
    waiter: { x: 500, y: 340, tickets: [], dishes: [], busy: 0 },
    tasks: [],
    cooking: [],
    counter: SLOT_X.map(() => null),
    floats: [],
    selected: null,
  };
}

const tableFree = (w: World, i: number) => !w.dirty[i] && !w.customers.some((c) => c.table === i);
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

function seat(w: World, c: Customer, table: number) {
  c.state = 'reading';
  c.table = table;
  c.timer = 2.5 + Math.random() * 2;
  c.hearts = Math.min(5, c.hearts + 1);
  c.x = TABLES[table][0];
  c.y = TABLES[table][1] - 10;
  reward(w, 'seat', 5, c.x, c.y - 40);
  beep(520, 0.05, 'triangle');
  // rapikan antrean
  w.customers.filter((q) => q.state === 'queue').forEach((q, k) => ([q.x, q.y] = QUEUE[k]));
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
      atTable.timer = 4 + Math.random() * 3;
      atTable.hearts = Math.min(5, atTable.hearts + 1);
      reward(w, 'serve', 10, wt.x, wt.y - 60);
      return beep(880, 0.06, 'triangle');
    }
    case 'pay':
      if (atTable?.state !== 'pay') return;
      w.customers = w.customers.filter((c) => c !== atTable);
      w.dirty[task.target] = true;
      w.served++;
      reward(w, 'pay', 20 + Math.round(atTable.hearts) * 6, wt.x, wt.y - 60);
      return beep(1046, 0.08, 'triangle', 0.05);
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
  if (w.nextSpawn <= 0 && w.t < SHIFT - 15) {
    if (queue.length < QUEUE.length) {
      const [x, y] = QUEUE[queue.length];
      w.customers.push({ id: w.nextId++, face: FACES[Math.floor(Math.random() * FACES.length)], hearts: 5, state: 'queue', table: null, dish: MENU[Math.floor(Math.random() * MENU.length)], timer: 0, x, y });
      beep(330, 0.06, 'sine', 0.02);
    }
    w.nextSpawn = Math.max(3.5, 9 - w.t / 30) + Math.random() * 2;
  }
  // tamu
  for (const c of [...w.customers]) {
    const waiting = c.state === 'queue' || c.state === 'order' || c.state === 'waitFood' || c.state === 'pay';
    if (waiting) c.hearts -= dt / (c.state === 'waitFood' ? 9 : 7);
    if (c.state === 'reading' || c.state === 'eating') {
      c.timer -= dt;
      if (c.timer <= 0) c.state = c.state === 'reading' ? 'order' : 'pay';
    }
    if (c.hearts <= 0) {
      w.customers = w.customers.filter((x) => x !== c);
      if (c.table !== null) w.dirty[c.table] = true;
      w.waiter.dishes = w.waiter.dishes.filter((d) => d.table !== c.table);
      w.waiter.tickets = w.waiter.tickets.filter((d) => d.table !== c.table);
      w.cooking = w.cooking.filter((d) => d.table !== c.table);
      w.counter = w.counter.map((d) => (d && d.table === c.table ? null : d));
      w.score = Math.max(0, w.score - 20);
      w.lost++;
      w.combo = 0;
      float(w, c.x, c.y - 40, '😡 −20');
      beep(150, 0.25, 'sawtooth', 0.04);
      w.customers.filter((q) => q.state === 'queue').forEach((q, k) => ([q.x, q.y] = QUEUE[k]));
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
  if (wt.busy > 0) wt.busy -= dt;
  else if (w.tasks.length) {
    const [tx, ty] = posOf(w.tasks[0]);
    const dx = tx - wt.x;
    const dy = ty - wt.y;
    const d = Math.hypot(dx, dy);
    const mv = SPEED * dt;
    if (d <= mv) {
      wt.x = tx;
      wt.y = ty;
      perform(w, w.tasks.shift()!);
    } else {
      wt.x += (dx / d) * mv;
      wt.y += (dy / d) * mv;
    }
  }
  for (const f of w.floats) f.t -= dt;
  w.floats = w.floats.filter((f) => f.t > 0);
  if (w.t >= SHIFT) w.over = true;
}

const BUBBLE: Record<CState, string> = { queue: '', reading: '📖', order: '✋', waitFood: '', eating: '😋', pay: '💰' };

export default function Diner() {
  // loop & klik memutasi world (ref); render membaca salinan dangkal (w) yang disetel ±40×/detik
  const [w, setSnap] = useState<World>(newWorld);
  const world = useRef<World>(w);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ score: number; best?: number } | null>(null);
  const [run, setRun] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const { me } = useSession();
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
      setResult({ score: w.score });
      try {
        const r = await request<{ best: number }>('post', 'games/scores', { game: 'diner', score: w.score, meta: { served: w.served, lost: w.lost } });
        setResult({ score: w.score, best: r.best });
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

  const start = () => {
    world.current = newWorld();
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
      const pick = w.customers.find((x) => x.id === w.selected && x.state === 'queue') ?? w.customers.find((x) => x.state === 'queue');
      if (pick && tableFree(w, i)) seat(w, pick, i);
      w.selected = null;
      return;
    }
    if (c.state === 'order') queue({ kind: 'take', target: i });
    else if (c.state === 'waitFood') queue({ kind: 'serve', target: i });
    else if (c.state === 'pay') queue({ kind: 'pay', target: i });
  };
  const left = Math.max(0, SHIFT - w.t);
  const stars = w.score >= 1200 ? 3 : w.score >= 800 ? 2 : w.score >= 400 ? 1 : 0;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-3 sm:p-6 lg:flex-row">
      <div className="min-w-0 flex-1">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <GameLogo code="diner" className="size-10" />
          <h1 className="text-xl font-bold text-highlighted">Warung Sibuk</h1>
          <div className="ms-auto flex flex-wrap gap-1.5 text-sm">
            <span className="rounded-full bg-elevated px-3 py-1">⭐ {fmtNumber(w.score)}</span>
            <span className={cx('rounded-full px-3 py-1', left < 20 && running ? 'animate-pulse bg-error/20 text-error' : 'bg-elevated')}>
              ⏱️ {Math.floor(left / 60)}:{String(Math.floor(left % 60)).padStart(2, '0')}
            </span>
            <span className="rounded-full bg-elevated px-3 py-1">😊 {w.served} · 😡 {w.lost}</span>
            {w.combo > 0 && <span className="animate-pop rounded-full bg-warning/20 px-3 py-1 font-bold text-warning">combo ×{w.combo + 1}</span>}
          </div>
        </div>
        <div ref={box} className="relative w-full overflow-hidden rounded-2xl shadow-2xl ring-4 ring-amber-900/40 select-none" style={{ aspectRatio: `${W} / ${H}` }}>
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
            {TABLES.map(([x, y], i) => {
              const c = w.customers.find((q) => q.table === i);
              const ready = !c && !w.dirty[i] && w.customers.some((q) => q.state === 'queue');
              return (
                <button key={i} onClick={() => clickTable(i)} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: x, top: y }} aria-label={`Meja ${i + 1}`}>
                  <div className={cx('relative flex h-[90px] w-[150px] items-center justify-center rounded-2xl bg-gradient-to-b from-amber-700 to-amber-900 shadow-xl ring-4', ready ? 'ring-emerald-400' : 'ring-amber-950/30')}>
                    <span className="absolute left-2 top-1 text-xs font-bold text-amber-200">{i + 1}</span>
                    {w.dirty[i] && <span className="text-4xl">🍽️</span>}
                    {c?.state === 'eating' && <span className="text-4xl">{c.dish.icon}</span>}
                  </div>
                  <span className="absolute -left-6 top-6 h-10 w-6 rounded-md bg-red-800/80" />
                  <span className="absolute -right-6 top-6 h-10 w-6 rounded-md bg-red-800/80" />
                </button>
              );
            })}
            {/* tamu */}
            {w.customers.map((c) => (
              <button
                key={c.id}
                onClick={() => c.state === 'queue' && (world.current.selected = c.id)}
                className={cx('absolute left-0 top-0 flex flex-col items-center transition-transform duration-500 ease-out will-change-transform', c.state === 'queue' && 'cursor-grab')}
                style={{ transform: `translate(${c.state === 'queue' ? c.x : c.x - 60}px, ${c.y + (c.state === 'queue' ? 0 : 20)}px) translate(-50%, -100%) scale(${w.selected === c.id ? 1.1 : 1})`, zIndex: 30 }}
              >
                {(BUBBLE[c.state] || c.state === 'waitFood') && (
                  <span className={cx('mb-1 rounded-full bg-white px-2 py-0.5 text-xl shadow', (c.state === 'order' || c.state === 'pay') && 'animate-bounce')}>
                    {c.state === 'waitFood' ? `⏳${c.dish.icon}` : BUBBLE[c.state]}
                  </span>
                )}
                <span className={cx('text-5xl drop-shadow', w.selected === c.id && 'rounded-full ring-4 ring-sky-400')}>{c.face}</span>
                <span aria-hidden className="-mt-2 h-2.5 w-12 rounded-full bg-black/30 blur-[2px]" />
                <span className="mt-0.5 rounded bg-black/40 px-1 text-[11px] leading-tight text-red-300">{'♥'.repeat(Math.max(0, Math.ceil(c.hearts)))}</span>
              </button>
            ))}
            {/* pelayan */}
            <div className="pointer-events-none absolute left-0 top-0 flex flex-col items-center will-change-transform" style={{ transform: `translate(${w.waiter.x}px, ${w.waiter.y}px) translate(-50%, -100%)`, zIndex: 40 }}>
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
              <span className="flex size-14 items-center justify-center rounded-full border-4 border-white text-2xl font-black text-white shadow-xl" style={{ background: me?.user.Color ?? '#7c3aed' }}>
                {me?.user.Name.slice(0, 1).toUpperCase() ?? '🙂'}
              </span>
              <span aria-hidden className="-mt-1.5 h-3 w-14 rounded-full bg-black/30 blur-[2px]" />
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
                      <div className="text-4xl">{'⭐'.repeat(stars) || '🙂'}</div>
                      <div className="mt-2 text-2xl font-bold text-highlighted">Shift selesai!</div>
                      <p className="text-muted">
                        Skor <b>{fmtNumber(result.score)}</b> · {w.served} tamu puas · {w.lost} pergi
                        {result.best !== undefined && <> · rekor {fmtNumber(result.best)}</>}
                      </p>
                    </>
                  ) : (
                    <>
                      <GameLogo code="diner" className="mx-auto size-20" />
                      <div className="mt-2 text-2xl font-bold text-highlighted">Warung Sibuk</div>
                      <p className="mt-1 text-sm text-muted">Shift 3 menit. Dudukkan tamu, catat pesanan, antar nota ke dapur, sajikan, terima bayaran, bersihkan meja. Jangan biarkan ♥ tamu habis!</p>
                    </>
                  )}
                  <Button size="md" icon="play" className="mt-4" onClick={start}>
                    {result ? 'Main lagi' : 'Buka warung'}
                  </Button>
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
            <li>Klik meja kosong (bercahaya hijau) → tamu terdepan duduk. Atau klik tamu dulu lalu mejanya.</li>
            <li>✋ → klik meja untuk mencatat pesanan.</li>
            <li>Klik 🧾 nota di dapur untuk menyerahkan pesanan.</li>
            <li>Piring siap → klik piring (bernomor meja), lalu klik mejanya.</li>
            <li>💰 → klik meja untuk menerima bayaran, 🍽️ → klik untuk membersihkan.</li>
          </ol>
          <p className="mt-1">Klik beberapa tugas sekaligus — pelayan mengerjakannya berurutan. Aksi sejenis beruntun = combo!</p>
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
