'use client';
// ================================================================
// kit.tsx — Kerangka bersama 15 mini game (dimainkan di browser, tanpa backend kecuali kirim skor ke papan peringkat)
// ================================================================
//   status: menu → bermain → jeda → selesai · jeda otomatis saat tab ditinggalkan (useLoop / usePauseOnHide)
//   penyimpanan: localStorage berawalan per game (mis. "snake.best"), dibungkus try/catch (rusak / tidak ada → bawaan)
//   suara: bisa dimatikan, baru berbunyi setelah pemain berinteraksi · hormati prefers-reduced-motion
//   bot: 5 menit tanpa sentuhan saat bermain → useIdle() menyalakan mode bot (skor ronde itu tidak dicatat)
// ================================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '@/api';
import { Button, cx, Icon } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { GuideButton } from '@/components/games/guide';
import { beep, FullscreenButton, useFullscreen } from '@/components/games/common';

export type Status = 'menu' | 'bermain' | 'jeda' | 'selesai';
/** 5 tingkat lawan komputer, dipakai semua mini game yang punya bot. */
export const LEVEL_NAMES = [
  [1, 'Mudah'],
  [2, 'Sedang'],
  [3, 'Sulit'],
  [4, 'Sangat Sulit'],
  [5, 'Ekstrem'],
] as const;
export type Level = (typeof LEVEL_NAMES)[number][0];

// ── penyimpanan ─────────────────────────────────────────────────────
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    const v = JSON.parse(raw) as T;
    // data rusak / tipe berbeda → pakai bawaan
    return v !== null && typeof v === typeof fallback ? v : fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* penyimpanan penuh / diblokir — permainan tetap jalan */
  }
}
/** useState yang tersimpan di localStorage. */
export function useSaved<T>(key: string, fallback: T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => load(key, fallback));
  const set = useCallback(
    (x: T | ((p: T) => T)) =>
      setV((p) => {
        const n = typeof x === 'function' ? (x as (p: T) => T)(p) : x;
        save(key, n);
        return n;
      }),
    [key],
  );
  return [v, set];
}

// ── acak ────────────────────────────────────────────────────────────
export const rint = (n: number) => Math.floor(Math.random() * n);
/** Fisher-Yates (bukan sort acak) — mengacak salinan. */
export function shuffle<T>(a: readonly T[], rnd: () => number = Math.random): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

// ── suara ───────────────────────────────────────────────────────────
let muted = false;
let touched = false;
if (typeof window !== 'undefined') {
  muted = load('mini.mute', false);
  const arm = () => (touched = true);
  window.addEventListener('pointerdown', arm, { once: true, capture: true });
  window.addEventListener('keydown', arm, { once: true, capture: true });
}
/** Bunyi pendek; diam bila dimatikan atau pemain belum berinteraksi (aturan autoplay browser). */
export function sfx(freq = 440, dur = 0.08, type: OscillatorType = 'sine', vol = 0.04) {
  if (!muted && touched) beep(freq, dur, type, vol);
}
export function MuteButton() {
  const [m, setM] = useState(muted);
  return (
    <Button
      size="xs"
      variant="soft"
      color="neutral"
      icon={m ? 'volume-x' : 'volume-2'}
      aria-label={m ? 'Nyalakan suara' : 'Matikan suara'}
      aria-pressed={m}
      onClick={() => {
        muted = !m;
        save('mini.mute', muted);
        setM(muted);
      }}
    >
      <span className="hidden sm:inline">{m ? 'Suara mati' : 'Suara'}</span>
    </Button>
  );
}

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── waktu ───────────────────────────────────────────────────────────
export const STEP = 1 / 120;
/**
 * Loop permainan: requestAnimationFrame + langkah waktu tetap 1/120 dtk (kecepatan sama di 60 Hz dan 144 Hz),
 * selisih antar-frame dibatasi 50 ms (tidak melompat setelah tab lama tidak aktif). `step` memutasi state, `draw` menggambar.
 */
export function useLoop(running: boolean, step: (dt: number) => void, draw: () => void) {
  const fns = useRef({ step, draw });
  useEffect(() => {
    fns.current = { step, draw };
  });
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let acc = 0;
    const frame = (t: number) => {
      const dt = last ? Math.min((t - last) / 1000, 0.05) : 0;
      last = t;
      if (running) {
        acc += dt;
        while (acc >= STEP) {
          fns.current.step(STEP);
          acc -= STEP;
        }
      }
      fns.current.draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}
/** Tab ditinggalkan → panggil onHide (permainan bergerak dijeda otomatis). */
export function usePauseOnHide(onHide: () => void) {
  const f = useRef(onHide);
  useEffect(() => {
    f.current = onHide;
  });
  useEffect(() => {
    const h = () => document.hidden && f.current();
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);
}
/** Cegah halaman ikut tergulir oleh panah / spasi saat bermain (kecuali sedang mengetik di kolom isian). */
export function useNoScrollKeys(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable=true]')) return;
      if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    };
    window.addEventListener('keydown', h, { passive: false });
    return () => window.removeEventListener('keydown', h);
  }, [active]);
}

// ── bot pengganti: 5 menit tanpa sentuhan ───────────────────────────
export const IDLE_MS = 5 * 60_000;
/**
 * `active` = permainan sedang menunggu langkah pemain. Setelah IDLE_MS tanpa klik / sentuh / tombol → `auto` true
 * (game menjalankan langkah bot). Sentuhan apa pun mengembalikan kendali ke pemain.
 */
export function useIdle(active: boolean, ms = IDLE_MS) {
  const [auto, setAuto] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    last.current = Date.now();
    const wake = () => {
      last.current = Date.now();
      setAuto(false);
    };
    const evs = ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const;
    evs.forEach((e) => window.addEventListener(e, wake, { capture: true, passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, wake, { capture: true }));
  }, []);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => Date.now() - last.current >= ms && setAuto(true), 1000);
    return () => clearInterval(t);
  }, [active, ms]);
  return active && auto;
}
export function AutoBanner({ on }: { on: boolean }) {
  if (!on) return null;
  return (
    <div role="status" className="flex items-center gap-2 rounded-xl bg-warning/15 px-3 py-2 text-sm ring-1 ring-warning/40">
      <span className="text-lg">🤖</span>
      <span>
        <b>Bot sedang bermain</b> karena 5 menit tidak ada sentuhan. Sentuh, klik, atau tekan tombol apa pun untuk main sendiri lagi. Skor ronde ini tidak dicatat sebagai rekor.
      </span>
    </div>
  );
}

// ── skor ke papan peringkat (portal) ────────────────────────────────
export async function submitScore(game: string, score: number, meta?: Record<string, unknown>) {
  try {
    return (await request<{ best: number }>('post', 'games/scores', { game, score: Math.max(0, Math.round(score)), meta })).best;
  } catch {
    return null; // offline / tanpa akses — rekor lokal tetap tersimpan
  }
}

// ── tata letak ──────────────────────────────────────────────────────
export interface Stat {
  label: string;
  value: React.ReactNode;
  icon?: string;
}
/** Halaman mini game: judul + statistik + Cara main (terbuka otomatis pertama kali) + suara + layar penuh. */
export function MiniPage({ code, title, stats = [], tools, children, wide }: { code: string; title: string; stats?: Stat[]; tools?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  const fs = useFullscreen();
  return (
    <main className={cx('mx-auto flex w-full flex-1 flex-col gap-3 px-3 py-4 sm:px-6', wide || fs.full ? 'max-w-7xl' : 'max-w-4xl', fs.className)}>
      <header className="flex flex-wrap items-center gap-2">
        <GameLogo code={code} className="size-9 shrink-0" />
        <h1 className="text-xl font-bold text-highlighted">{title}</h1>
        <div className="ms-auto flex flex-wrap items-center gap-1.5">
          {tools}
          <GuideButton code={code} auto />
          <MuteButton />
          <FullscreenButton full={fs.full} toggle={fs.toggle} />
        </div>
      </header>
      {stats.length > 0 && (
        <dl className="flex flex-wrap gap-1.5 text-sm">
          {stats.map((s) => (
            <div key={s.label} className="flex items-center gap-1.5 rounded-full bg-elevated px-3 py-1 ring-1 ring-default">
              {s.icon && <Icon name={s.icon} className="size-3.5 text-muted" />}
              <dt className="text-muted">{s.label}</dt>
              <dd className="font-bold tabular-nums text-highlighted">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </main>
  );
}

/** Layar menu / jeda / selesai di atas area permainan. */
export function Overlay({ title, emoji, children, actions }: { title: string; emoji?: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px]">
      <div role="dialog" aria-label={title} className="animate-pop w-full max-w-sm rounded-2xl bg-default p-5 text-center shadow-2xl ring-1 ring-default">
        {emoji && <div className="text-4xl">{emoji}</div>}
        <h2 className="mt-1 text-xl font-bold text-highlighted">{title}</h2>
        {children && <div className="mt-2 text-sm text-muted">{children}</div>}
        {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Pilihan segmen kecil (tingkat, mode, durasi). */
export function Segmented<T extends string | number>({ value, options, onChange, label, disabled }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-lg bg-elevated p-1 ring-1 ring-default">
      {options.map(([v, l]) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={v === value}
          disabled={disabled}
          onClick={() => onChange(v)}
          className={cx('rounded-md px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50', v === value ? 'bg-primary text-inverted shadow' : 'text-muted hover:text-highlighted')}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

/** Canvas tajam di layar HiDPI: ukuran logis tetap (w×h), skala CSS mengikuti lebar wadah. */
export function useCanvas(w: number, h: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ctx = useRef<CanvasRenderingContext2D | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr;
    c.height = h * dpr;
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.current = g;
  }, [w, h]);
  return { ref, ctx };
}
/** Koordinat pointer → koordinat logis canvas. */
export function canvasPoint(c: HTMLCanvasElement, e: { clientX: number; clientY: number }, w: number, h: number) {
  const r = c.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
}

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
