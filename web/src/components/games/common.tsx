'use client';
// ================================================================
// common.tsx — Potongan bersama papan permainan: dadu 3D (CSS), daftar pemain + giliran, log kejadian, suara kecil
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx, Icon } from '@/components/ui';
import type { Seat } from '@/api';
import { useStoredValue } from '@/lib/hooks';

// titik dadu per muka (koordinat 3×3)
export const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// rotasi kubus agar muka n menghadap depan
export const FACE_ROT: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
export const FACES: [number, string][] = [
  [1, 'translateZ(var(--h))'],
  [6, 'rotateY(180deg) translateZ(var(--h))'],
  [2, 'rotateY(90deg) translateZ(var(--h))'],
  [5, 'rotateY(-90deg) translateZ(var(--h))'],
  [3, 'rotateX(90deg) translateZ(var(--h))'],
  [4, 'rotateX(-90deg) translateZ(var(--h))'],
];

/** Dadu kubus 3D: setiap `seq` berubah → berguling lalu berhenti di `value`. */
export function Dice({ value, seq, size = 56, color = '#fff', pip = '#111827' }: { value: number; seq: number; size?: number; color?: string; pip?: string }) {
  const spins = useRef(0);
  const [rot, setRot] = useState<[number, number]>(FACE_ROT[value] ?? [0, 0]);
  const last = useRef(seq);
  useEffect(() => {
    if (seq === last.current) return;
    last.current = seq;
    spins.current += 2;
    const [x, y] = FACE_ROT[value] ?? [0, 0];
    const extra = spins.current * 360;
    queueMicrotask(() => setRot([x + extra, y + extra]));
    beep(220 + value * 40, 0.05);
  }, [seq, value]);
  return (
    <div className="relative" style={{ width: size, height: size, perspective: size * 6 }}>
      <div aria-hidden className="absolute inset-x-[8%] -bottom-[14%] h-[18%] rounded-full bg-black/35 blur-[3px]" />
      <div
        className="relative size-full transition-transform duration-[900ms] ease-[cubic-bezier(.2,.8,.25,1.1)] [transform-style:preserve-3d]"
        style={{ transform: `rotateX(${rot[0]}deg) rotateY(${rot[1]}deg)`, ['--h' as string]: `${size / 2}px` }}
      >
        {FACES.map(([n, t]) => (
          <div key={n} className="absolute inset-0 grid grid-cols-3 grid-rows-3 rounded-[18%] p-[14%] shadow-[inset_0_0_8px_rgba(0,0,0,.25)]" style={{ transform: t, background: `radial-gradient(circle at 30% 25%, #fff, ${color} 55%, color-mix(in srgb, ${color} 80%, #000))`, backfaceVisibility: 'hidden' }}>
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className="m-auto block size-[70%] rounded-full shadow-[inset_0_1px_2px_rgba(0,0,0,.55)]" style={{ background: PIPS[n].includes(i) ? (n === 1 ? '#dc2626' : pip) : 'transparent' }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Players({ seats, turn, me, extra }: { seats: Seat[]; turn: number | null; me: number; extra?: (i: number) => React.ReactNode }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {seats.map((s, i) => (
        <li key={i} className={cx('flex items-center gap-2 rounded-lg px-2 py-1.5 ring-1 transition', i === turn ? 'bg-primary/10 ring-primary/50' : 'ring-transparent')}>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: s.color }}>
            {s.isBot || s.auto ? <Icon name="bot" className="size-4" /> : s.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-highlighted">
            {s.name}
            {i === me && <span className="ms-1 text-xs text-primary">(kamu)</span>}
            {s.auto && <span className="ms-1 text-xs text-warning" title="Diam 5 menit — sementara dimainkan bot">· bot sementara</span>}
          </span>
          {extra?.(i)}
          {i === turn && <span className="size-2 animate-ping rounded-full bg-primary" />}
        </li>
      ))}
    </ul>
  );
}

export function Log({ items, className }: { items: { seq: number; t: string }[]; className?: string }) {
  const ref = useRef<HTMLUListElement>(null);
  const lastSeq = items.at(-1)?.seq;
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' });
  }, [lastSeq]);
  return (
    <ul ref={ref} className={cx('flex flex-col gap-1 overflow-y-auto text-xs text-default', className)}>
      {items.map((l) => (
        <li key={l.seq} className="animate-pop rounded bg-elevated/50 px-2 py-1">
          {l.t}
        </li>
      ))}
    </ul>
  );
}

/** Banner giliran. */
export function TurnBanner({ mine, name, text }: { mine: boolean; name: string; text?: string }) {
  return (
    <div className={cx('rounded-xl px-3 py-2 text-center text-sm font-semibold', mine ? 'bg-primary text-inverted shadow-lg shadow-primary/30' : 'bg-elevated text-muted')}>
      {mine ? (text ?? 'Giliranmu!') : `Menunggu ${name}…`}
    </div>
  );
}

let ctx: AudioContext | null = null;
/** Bunyi pendek (tanpa file audio). */
export function beep(freq = 440, dur = 0.08, type: OscillatorType = 'sine', vol = 0.04) {
  try {
    ctx ??= new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch {
    /* audio tidak tersedia */
  }
}

/**
 * Papan 3D ringan berbasis CSS (tanpa WebGL / library): papan dimiringkan dengan perspektif, geser untuk memutar.
 * Anak yang diberi class `b3d-stand` (beserta leluhurnya ber-`[transform-style:preserve-3d]`) berdiri menghadap kamera.
 * Pilihan 2D/3D disimpan di localStorage. Catatan: overflow-hidden / opacity / filter pada elemen papan meratakan 3D.
 */
export function Board3D({ tilt = 48, className, style, children, ...rest }: { tilt?: number } & React.HTMLAttributes<HTMLDivElement>) {
  const [mode, setMode] = useStoredValue('rodgame.3d', '1');
  const on = mode !== '0';
  const [ang, setAng] = useState({ rx: tilt, rz: 0 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; rx: number; rz: number; moved: boolean } | null>(null);
  const toggle = () => setMode(on ? '0' : '1');
  const rx = on ? ang.rx : 0;
  const rz = on ? ang.rz : 0;
  return (
    <div
      className="relative mx-auto w-full touch-pan-y select-none [--b3d-s:0.92] lg:[--b3d-s:1]"
      style={{ perspective: 1600 }}
      onPointerDown={(e) => on && (drag.current = { x: e.clientX, y: e.clientY, ...ang, moved: false })}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !e.buttons) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 6) return;
        d.moved = true;
        setDragging(true);
        setAng({ rz: d.rz - dx * 0.35, rx: Math.max(0, Math.min(68, d.rx - (e.pointerType === 'touch' ? 0 : dy * 0.3))) });
      }}
      onPointerUp={() => setDragging(false)}
      onClickCapture={(e) => {
        // seret bukan klik: jangan sampai menggerakkan pion
        if (drag.current?.moved) e.stopPropagation();
        drag.current = null;
      }}
    >
      <div
        {...rest}
        className={cx('relative [transform-style:preserve-3d]', !dragging && 'transition-transform duration-500 ease-out', className)}
        style={{ ...style, transform: `rotateX(${rx}deg) rotateZ(${rz}deg) scale(${on ? 'var(--b3d-s)' : 1})`, ['--rx' as string]: `${rx}deg`, ['--rz' as string]: `${rz}deg` }}
      >
        {on && (
          <>
            <div aria-hidden className="pointer-events-none absolute inset-[3%] rounded-[inherit] bg-black/45 blur-2xl" style={{ transform: 'translateZ(-70px)' }} />
            <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] bg-black/50" style={{ transform: 'translateZ(-16px)' }} />
          </>
        )}
        {children}
        {on && <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ background: 'linear-gradient(135deg, rgba(255,255,255,.22), transparent 45%, rgba(0,0,0,.16))', transform: 'translateZ(.5px)' }} />}
      </div>
      <div className="absolute right-1 top-1 z-10 flex gap-1">
        {on && (ang.rx !== tilt || ang.rz !== 0) && (
          <button onClick={() => setAng({ rx: tilt, rz: 0 })} className="rounded-full bg-black/50 p-1.5 text-white backdrop-blur hover:bg-black/70" title="Reset sudut">
            <Icon name="refresh-cw" className="size-4" />
          </button>
        )}
        <button onClick={toggle} className="rounded-full bg-black/50 px-2.5 py-1 text-xs font-bold text-white backdrop-blur hover:bg-black/70" title="Ganti tampilan">
          {on ? '2D' : '3D'}
        </button>
      </div>
    </div>
  );
}

/** Jam yang berdetak tiap 250 ms (hitung mundur batas waktu giliran). */
export function useNow(active = true) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/**
 * Mode layar penuh permainan: elemen jadi lapisan `fixed` di atas navigasi situs (jalan juga di Safari iPhone yang tidak
 * punya Fullscreen API untuk halaman), plus layar penuh asli browser bila didukung. Esc / tombol lagi = keluar.
 */
export function useFullscreen() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const off = () => !document.fullscreenElement && setFull(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    document.addEventListener('fullscreenchange', off);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('fullscreenchange', off);
      document.removeEventListener('keydown', esc);
    };
  }, [full]);
  const toggle = () => {
    // HP: kunci layar ke landscape saat layar penuh (Android/Chrome; iOS tidak mendukung → petunjuk "putar HP")
    const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    if (full) {
      orient?.unlock?.();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      return setFull(false);
    }
    setFull(true);
    void document.documentElement
      .requestFullscreen?.() // seluruh halaman → toast & dialog tetap tampil
      .then(() => (matchMedia('(pointer: coarse)').matches ? orient?.lock?.('landscape') : undefined))
      .catch(() => {});
  };
  return { full, toggle, className: full ? 'fixed inset-0 z-[45] overflow-y-auto bg-default' : '' };
}

export function FullscreenButton({ full, toggle }: { full: boolean; toggle: () => void }) {
  return (
    <>
      <Button size="xs" variant="ghost" color="neutral" icon={full ? 'minimize' : 'maximize'} onClick={toggle} aria-label={full ? 'Keluar layar penuh' : 'Layar penuh'} title={full ? 'Keluar layar penuh (Esc)' : 'Layar penuh'}>
        <span className="hidden sm:inline">{full ? 'Keluar layar penuh' : 'Layar penuh'}</span>
      </Button>
      {full && (
        <span className="pointer-events-none fixed inset-x-0 bottom-3 z-[60] mx-auto hidden w-fit items-center gap-2 rounded-full bg-black/75 px-4 py-2 text-sm font-semibold text-white shadow-lg portrait:max-md:flex">
          <span className="animate-[spin_2s_ease-in-out_infinite] inline-block">📱</span> Putar HP ke mode landscape untuk tampilan terbaik
        </span>
      )}
    </>
  );
}
