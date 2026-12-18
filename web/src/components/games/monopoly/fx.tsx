'use client';
// ================================================================
// fx.tsx — Efek Juragan Nusantara (semua di browser, server tidak terbebani):
//   • tema peta (es, hutan, kota, hujan): partikel cuaca + warna papan
//   • skin dadu per pemain (klasik, sakura, berlian, kupu): dua dadu 3D dilempar dengan fisika (dice3d.ts), lalu efek skin:
//     sakura = pusaran kelopak + 4 pilar cahaya pink · berlian = percikan berlian saat mendarat ·
//     kupu (eksklusif) = sakura + pilar + kupu-kupu terbang mengelilingi papan + kilau
//   • bunyi dadu (WebAudio, tanpa file) + suara angka ("Double dua belas!") lewat speechSynthesis bahasa Indonesia
// Kanvas memakai devicePixelRatio (maks 2) agar tajam; partikel dibatasi & loop berhenti saat tidak ada efek.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import type { Camera } from 'three';
import { cx } from '@/components/ui';
import { FACE_ROT, FACES, PIPS } from '../common';
import type { DiceView } from './dice3d';

export const THEMES: Record<string, { name: string; frame: string; grid: string; center: string; text: [string, string]; bg: string }> = {
  klasik: { name: 'Klasik', frame: '#6b3a16', grid: '#064e3b', center: 'radial-gradient(circle,#f0fdf4,#bbf7d0)', text: ['#065f46', '#b45309'], bg: 'linear-gradient(#0f172a,#022c22)' },
  es: { name: 'Es', frame: '#7dd3fc', grid: '#0c4a6e', center: 'radial-gradient(circle,#ffffff,#e0f2fe 55%,#7dd3fc)', text: ['#075985', '#0ea5e9'], bg: 'linear-gradient(#082f49,#0c4a6e 60%,#e0f2fe)' },
  hutan: { name: 'Hutan', frame: '#3f2a14', grid: '#14532d', center: 'radial-gradient(circle,#ecfccb,#a3e635 60%,#4d7c0f)', text: ['#14532d', '#78350f'], bg: 'linear-gradient(#052e16,#14532d 55%,#3f2a14)' },
  kota: { name: 'Pemandangan Kota', frame: '#1e293b', grid: '#0f172a', center: 'radial-gradient(circle,#fef9c3,#fde68a 35%,#475569)', text: ['#1e1b4b', '#b45309'], bg: 'linear-gradient(#020617,#1e1b4b 55%,#7c2d12)' },
  hujan: { name: 'Hujan', frame: '#334155', grid: '#1e293b', center: 'radial-gradient(circle,#f1f5f9,#cbd5e1 60%,#64748b)', text: ['#0f172a', '#0369a1'], bg: 'linear-gradient(#0f172a,#1e293b 60%,#334155)' },
};
export const SKINS: { id: string; name: string; desc: string; face: string; pip: string; one: string; exclusive?: boolean }[] = [
  { id: 'klasik', name: 'Klasik', desc: 'Dadu putih standar', face: 'radial-gradient(circle at 30% 25%,#fff,#f5f5f4 55%,#d6d3d1)', pip: '#111827', one: '#dc2626' },
  { id: 'sakura', name: 'Sakura', desc: 'Pusaran kelopak & pilar cahaya pink', face: 'radial-gradient(circle at 30% 25%,#fff,#fbcfe8 50%,#f472b6)', pip: '#9d174d', one: '#be185d' },
  { id: 'berlian', name: 'Berlian', desc: 'Percikan berlian saat mendarat', face: 'linear-gradient(135deg,#ecfeff,#67e8f9 35%,#f0f9ff 52%,#22d3ee 75%,#cffafe)', pip: '#0e7490', one: '#0369a1' },
  { id: 'kupu', name: 'Kupu Sakura', desc: 'Eksklusif: sakura + pilar cahaya + kupu-kupu mengelilingi papan', face: 'linear-gradient(135deg,#fdf2f8,#f9a8d4 35%,#f0abfc 60%,#c084fc)', pip: '#fff', one: '#fde047', exclusive: true },
];
export const skinOf = (id?: string) => SKINS.find((x) => x.id === id) ?? SKINS[0];

// ── suara ──
let ac: AudioContext | null = null;
let noise: AudioBuffer | null = null;
function audio() {
  try {
    ac ??= new AudioContext();
    if (!noise) {
      noise = ac.createBuffer(1, ac.sampleRate * 0.25, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.03));
    }
    return ac;
  } catch {
    return null;
  }
}
/** Ketukan dadu di meja: derau pendek tersaring + nada kayu. */
export function clack(vol = 0.5, at = 0) {
  const a = audio();
  if (!a || !noise) return;
  const t = a.currentTime + at;
  const src = a.createBufferSource();
  src.buffer = noise;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1800 + Math.random() * 1600;
  bp.Q.value = 3;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  src.connect(bp).connect(g).connect(a.destination);
  src.start(t);
  const o = a.createOscillator();
  const og = a.createGain();
  o.frequency.setValueAtTime(420 + Math.random() * 200, t);
  o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
  og.gain.setValueAtTime(vol * 0.25, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  o.connect(og).connect(a.destination);
  o.start(t);
  o.stop(t + 0.1);
}
/** Dadu dikocok di tangan sebelum dilempar. */
const shakeSound = () => {
  for (let i = 0; i < 7; i++) clack(0.18, i * 0.045 + Math.random() * 0.02);
};
/** Pantulan yang makin pelan (dadu CSS cadangan). */
function tossSound(land: number[]) {
  land.forEach((ms, i) => {
    clack(0.6 / (i + 1), ms / 1000);
    clack(0.4 / (i + 1), ms / 1000 + 0.03);
  });
}
/** Denting ajaib (efek skin). */
function chime(notes: number[], gap = 0.08, vol = 0.06) {
  const a = audio();
  if (!a) return;
  notes.forEach((f, i) => {
    const t = a.currentTime + i * gap;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 0.62);
  });
}

/** Deru angin pusaran: derau tersaring yang frekuensinya naik-turun, membesar lalu mereda. */
function whoosh(dur: number, vol = 0.09) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const buf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(300, t);
  for (let k = 1; k <= Math.ceil(dur * 2); k++) bp.frequency.linearRampToValueAtTime(k % 2 ? 1100 + Math.random() * 500 : 500 + Math.random() * 200, t + k / 2);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.7);
  g.gain.setValueAtTime(vol, t + dur - 0.8);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp).connect(g).connect(a.destination);
  src.start(t);
  src.stop(t + dur + 0.05);
}
/** Lama lapisan lemparan per skin (ms): efek sakura / kupu lebih panjang. */
export const tossMs = (skin: string) => ({ sakura: 5600, kupu: 7600, berlian: 5200 })[skin] ?? 4200;

const WORDS = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas', 'dua belas'];
export const diceWords = (a: number, b: number) => (a === b ? `Double ${WORDS[a + b]}!!` : `${WORDS[a + b][0].toUpperCase()}${WORDS[a + b].slice(1)}!`);
/** Ucapkan hasil dadu — suara dibuat browser (id-ID bila tersedia), jadi tanpa file audio. */
export function speak(text: string) {
  try {
    const sy = window.speechSynthesis;
    if (!sy) return;
    sy.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'id-ID';
    u.voice = sy.getVoices().find((v) => v.lang.toLowerCase().startsWith('id')) ?? null;
    u.rate = 1.08;
    u.pitch = text.startsWith('Double') ? 1.35 : 1.15;
    sy.speak(u);
  } catch {
    /* tidak didukung */
  }
}

// ── dadu yang dilempar ──
const LAND = [640, 1080, 1420, 1680]; // ms: pantulan menyentuh papan (sesuai keyframe dice-toss)
const TOSS_MS = 1900;

function Cube({ value, size, skin, k }: { value: number; size: number; skin: (typeof SKINS)[number]; k: number }) {
  const [x, y] = FACE_ROT[value] ?? [0, 0];
  // mulai dari putaran acak besar, lalu (frame berikutnya) berputar ke muka hasil
  const [rot, setRot] = useState(() => [x + 1080 + Math.random() * 360, y - 1440 - Math.random() * 360]);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setRot([x + 720, y - 1080])));
    return () => cancelAnimationFrame(id);
  }, [x, y]);
  return (
    <div className="dice-toss relative" style={{ width: size, height: size, perspective: size * 6, '--fx': `${k ? 140 : -140}%`, animationDelay: `${k * 60}ms` } as React.CSSProperties}>
      <div aria-hidden className="dice-shadow absolute inset-x-[5%] -bottom-[22%] h-[20%] rounded-full bg-black/45 blur-[4px]" style={{ animationDelay: `${k * 60}ms` }} />
      <div className="relative size-full [transform-style:preserve-3d]" style={{ transform: `rotateX(${rot[0]}deg) rotateY(${rot[1]}deg)`, transition: `transform ${TOSS_MS - 150}ms cubic-bezier(.12,.55,.25,1)`, ['--h' as string]: `${size / 2}px` }}>
        {FACES.map(([n, t]) => (
          <div key={n} className="absolute inset-0 grid grid-cols-3 grid-rows-3 rounded-[18%] p-[14%] shadow-[inset_0_0_10px_rgba(0,0,0,.25)]" style={{ transform: t, background: skin.face, backfaceVisibility: 'hidden' }}>
            {Array.from({ length: 9 }, (_, i) => (
              <span
                key={i}
                className={cx('m-auto block size-[70%]', skin.id === 'berlian' ? 'rotate-45 rounded-[2px]' : 'rounded-full', skin.id === 'kupu' && 'shadow-[0_0_6px_2px_rgba(255,255,255,.9)]')}
                style={{ background: PIPS[n].includes(i) ? (n === 1 ? skin.one : skin.pip) : 'transparent', boxShadow: PIPS[n].includes(i) && skin.id !== 'kupu' ? 'inset 0 1px 2px rgba(0,0,0,.5)' : undefined }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Dua dadu 3D dilempar ke papan dengan fisika (dice3d.ts), lalu angka + "DOUBLE!" muncul. Pasang dengan key = rollSeq.
 *  Tanpa WebGL → dadu CSS lama yang memantul 4 kali. */
export function DiceToss({ dice, skin, view, cam, onLand, onFallback }: { dice: [number, number]; skin: string; view: DiceView; cam?: () => Camera | undefined; onLand: () => void; onFallback?: (phase: 'roll' | 'land') => void }) {
  const sk = skinOf(skin);
  const [landed, setLanded] = useState(false);
  const [css, setCss] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const land = useRef(onLand);
  const camRef = useRef(cam);
  const fb = useRef(onFallback);
  useEffect(() => {
    land.current = onLand;
    camRef.current = cam;
    fb.current = onFallback;
  });
  useEffect(() => {
    let dead = false;
    let stage: { dispose: () => void } | null = null;
    let t = 0;
    let fallback = false;
    const timers: number[] = [];
    const done = () => {
      if (dead) return;
      setLanded(true);
      land.current();
      if (fallback) fb.current?.('land');
      else if (sk.id === 'berlian') chime([1568, 2093, 2637, 3136, 3520], 0.05, 0.05);
      else if (sk.id === 'kupu') chime([1319, 1568, 2093, 2637], 0.07, 0.05);
    };
    shakeSound();
    import('./dice3d')
      .then(({ playDice }) => {
        if (dead || !cv.current) return;
        stage = playDice(cv.current, dice, sk.id, view, view === '3d' ? () => camRef.current?.() : null, (v) => clack(0.1 + v * 0.6), done);
        // efek 3D: deru pusaran + denting saat pilar cahaya menyentuh papan
        if (sk.id === 'sakura' || sk.id === 'kupu') {
          whoosh(sk.id === 'kupu' ? 4.9 : 3.5);
          timers.push(window.setTimeout(() => chime([784, 988, 1175, 1568, 1976], 0.16, 0.06), 950));
        }
      })
      .catch(() => {
        if (dead) return;
        // tanpa WebGL: dadu CSS + efek kanvas 2D lama
        fallback = true;
        setCss(true);
        fb.current?.('roll');
        tossSound(LAND);
        t = window.setTimeout(done, TOSS_MS);
      });
    return () => {
      dead = true;
      stage?.dispose();
      clearTimeout(t);
      timers.forEach(clearTimeout);
    };
  }, [dice, sk.id, view]);
  const double = dice[0] === dice[1];
  return (
    <div className="dice-toss-wrap pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-6" style={{ animationDuration: `${tossMs(sk.id)}ms` }} aria-live="polite">
      {!css && sk.id === 'kupu' && <div className="fx-flash absolute inset-0" />}
      {css ? (
        <div className="flex gap-6 sm:gap-10">
          {dice.map((v, k) => (
            <Cube key={k} k={k} value={v} size={72} skin={sk} />
          ))}
        </div>
      ) : (
        <canvas ref={cv} aria-hidden className="absolute inset-0 size-full" />
      )}
      {landed && (
        <div className={cx('animate-pop flex flex-col items-center font-black leading-none', !css && 'absolute inset-x-0 top-[8%]')}>
          {double && (
            <div className="relative z-10 -mb-3 -skew-x-6 rounded-md border-2 border-amber-200 bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-600 px-4 py-1 text-xl tracking-wide text-amber-950 shadow-[0_4px_10px_rgba(0,0,0,.45)] sm:text-2xl">
              DOUBLE!
            </div>
          )}
          {/* koin logam: angka timbul */}
          <div className="grid size-24 place-items-center rounded-full border-4 border-white/80 shadow-[0_8px_18px_rgba(0,0,0,.5),inset_0_-6px_10px_rgba(0,0,0,.35),inset_0_4px_8px_#fff] sm:size-28" style={{ background: 'radial-gradient(circle at 35% 28%,#ffffff,#eef0f3 35%,#b9bec7 70%,#6b7280)' }}>
            <span className="text-5xl tracking-tighter text-slate-700 [text-shadow:0_2px_0_#fff,0_-1px_0_rgba(0,0,0,.45)] sm:text-6xl">{dice[0] + dice[1]}</span>
          </div>
          <span className="sr-only">{diceWords(dice[0], dice[1])}</span>
        </div>
      )}
    </div>
  );
}

// ── kanvas partikel ──
interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number; // sudut / fase
  va: number;
  life: number; // detik tersisa (Infinity = ambient)
  kind: 'snow' | 'leaf' | 'rain' | 'bokeh' | 'petal' | 'shard' | 'star' | 'fly' | 'pillar' | 'flash';
  c: string;
  h?: number; // tornado: tinggi 0..1
  t0?: number;
}
const PINKS = ['#fbcfe8', '#f9a8d4', '#f472b6', '#fce7f3', '#ec4899'];
const LEAVES = ['#65a30d', '#4d7c0f', '#ca8a04', '#ea580c', '#a3e635'];
const GEMS = ['#ecfeff', '#a5f3fc', '#67e8f9', '#ffffff', '#c4b5fd'];
const FLIES = ['#f472b6', '#e879f9', '#fde047', '#a78bfa', '#fb7185'];
const MAX = 420;

/** Lapisan efek di atas papan (tidak menangkap klik). `burst` berubah → efek skin dadu dimainkan. */
export function FxCanvas({ theme, burst }: { theme: string; burst: { seq: number; skin: string; phase: 'roll' | 'land' } | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ add: (skin: string, phase: 'roll' | 'land') => void } | null>(null);

  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext('2d');
    if (!cv || !g) return;
    let W = 0;
    let H = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth;
      H = cv.clientHeight;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ps: P[] = [];
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
    // ambient
    const amb = (k: P['kind']) => {
      if (k === 'snow') return { x: rnd(0, W), y: rnd(-H, 0), vx: rnd(-8, 8), vy: rnd(18, 45), r: rnd(1, 3.4), a: rnd(0, 6), va: rnd(0.5, 1.5), life: Infinity, kind: k, c: '#fff' };
      if (k === 'leaf') return { x: rnd(0, W), y: rnd(-H, 0), vx: rnd(-15, 15), vy: rnd(22, 48), r: rnd(4, 8), a: rnd(0, 6), va: rnd(-3, 3), life: Infinity, kind: k, c: pick(LEAVES) };
      if (k === 'rain') return { x: rnd(0, W * 1.2), y: rnd(-H, 0), vx: -120, vy: rnd(650, 900), r: rnd(10, 22), a: 0, va: 0, life: Infinity, kind: k, c: 'rgba(191,219,254,.55)' };
      return { x: rnd(0, W), y: rnd(H * 0.3, H), vx: rnd(-4, 4), vy: rnd(-14, -5), r: rnd(1.5, 4), a: rnd(0, 6), va: rnd(1, 3), life: Infinity, kind: k, c: pick(['#fde68a', '#fca5a5', '#fff7ed', '#93c5fd']) };
    };
    const ambientKind = ({ es: 'snow', hutan: 'leaf', hujan: 'rain', kota: 'bokeh' } as Record<string, P['kind']>)[theme];
    const ambientN = reduce ? 0 : ({ snow: 70, leaf: 22, rain: 110, bokeh: 40 } as Record<string, number>)[ambientKind ?? ''] ?? 0;
    for (let i = 0; i < ambientN; i++) ps.push(amb(ambientKind!));
    let flash = 0;
    let nextBolt = rnd(5, 10);

    const add = (skin: string, phase: 'roll' | 'land') => {
      if (reduce) return;
      const room = () => ps.length < MAX;
      const cx0 = W / 2;
      const cy0 = H / 2;
      const tornado = (n: number, life: number) => {
        for (let i = 0; i < n && room(); i++) ps.push({ x: cx0, y: cy0, vx: 0, vy: 0, r: rnd(4, 8), a: rnd(0, Math.PI * 2), va: rnd(3, 5.5), life: life + rnd(-0.4, 0.4), kind: 'petal', c: pick(PINKS), h: -rnd(0, 0.9), t0: rnd(0, 6) });
      };
      const pillars = (life: number) => {
        const m = Math.min(W, H) * 0.42;
        for (const [px, py] of [[cx0 - m, cy0], [cx0 + m, cy0], [cx0, cy0 - m], [cx0, cy0 + m]]) ps.push({ x: px, y: py, vx: 0, vy: 0, r: Math.min(W, H) * 0.07, a: 0, va: 0, life, kind: 'pillar', c: '#f9a8d4', t0: life });
      };
      const shards = (n: number, colors: string[], speed: number) => {
        for (let i = 0; i < n && room(); i++) {
          const ang = rnd(0, Math.PI * 2);
          const v = rnd(0.3, 1) * speed;
          ps.push({ x: cx0 + rnd(-30, 30), y: cy0 + rnd(-10, 10), vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - speed * 0.5, r: rnd(3, 7), a: rnd(0, 6), va: rnd(-8, 8), life: rnd(1, 1.8), kind: 'shard', c: pick(colors) });
        }
        for (let i = 0; i < n / 2 && room(); i++) ps.push({ x: cx0 + rnd(-W * 0.3, W * 0.3), y: cy0 + rnd(-H * 0.3, H * 0.3), vx: 0, vy: 0, r: rnd(4, 10), a: rnd(0, 6), va: 0, life: rnd(0.6, 1.4), kind: 'star', c: '#fff', t0: rnd(0, 0.5) });
      };
      if (skin === 'sakura' && phase === 'roll') {
        tornado(140, 3.4);
        pillars(3.4);
        chime([784, 988, 1175, 1568], 0.12);
      }
      if (skin === 'berlian' && phase === 'land') {
        shards(70, GEMS, Math.min(W, H) * 0.9);
        chime([1568, 2093, 2637, 3136], 0.05, 0.05);
      }
      if (skin === 'kupu' && phase === 'roll') {
        ps.push({ x: 0, y: 0, vx: 0, vy: 0, r: 0, a: 0, va: 0, life: 0.6, kind: 'flash', c: '#f9a8d4', t0: 0.6 });
        tornado(200, 5);
        pillars(5);
        for (let i = 0; i < 12; i++) ps.push({ x: cx0, y: cy0, vx: 0, vy: 0, r: rnd(9, 15), a: (i / 12) * Math.PI * 2, va: rnd(0.9, 1.4) * (i % 2 ? 1 : -1), life: 5.5, kind: 'fly', c: FLIES[i % FLIES.length], h: rnd(0.32, 0.46), t0: rnd(0, 6) });
        chime([659, 784, 988, 1319, 1568, 1976], 0.1, 0.07);
      }
      if (skin === 'kupu' && phase === 'land') {
        shards(60, [...PINKS, '#fde047', '#fff'], Math.min(W, H) * 0.8);
        chime([1319, 1568, 2093], 0.07, 0.05);
      }
      start();
    };
    api.current = { add };

    let raf = 0;
    let last = 0;
    const draw = (now: number) => {
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      g.clearRect(0, 0, W, H);
      if (theme === 'hujan' && !reduce) {
        nextBolt -= dt;
        if (nextBolt < 0) {
          flash = 1;
          nextBolt = rnd(6, 13);
        }
        if (flash > 0) {
          g.fillStyle = `rgba(226,232,240,${flash * 0.45})`;
          g.fillRect(0, 0, W, H);
          flash -= dt * 2.5;
        }
      }
      const cx0 = W / 2;
      const cy0 = H / 2;
      const S = Math.min(W, H);
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.life -= dt;
        if (p.life <= 0) {
          ps.splice(i, 1);
          continue;
        }
        const fade = p.life === Infinity ? 1 : Math.min(1, p.life / 0.6);
        g.save();
        g.globalAlpha = fade;
        switch (p.kind) {
          case 'snow':
          case 'leaf':
          case 'rain':
          case 'bokeh': {
            p.a += p.va * dt;
            p.x += (p.vx + (p.kind === 'rain' ? 0 : Math.sin(p.a) * 18)) * dt;
            p.y += p.vy * dt;
            if (p.y > H + 20 || p.y < -H - 20 || p.x < -40 || p.x > W * 1.25) Object.assign(p, amb(p.kind), p.kind === 'bokeh' ? { y: H + 10 } : { y: -10 });
            if (p.kind === 'snow') {
              g.fillStyle = 'rgba(255,255,255,.9)';
              g.beginPath();
              g.arc(p.x, p.y, p.r, 0, 7);
              g.fill();
            } else if (p.kind === 'rain') {
              g.strokeStyle = p.c;
              g.lineWidth = 1.2;
              g.beginPath();
              g.moveTo(p.x, p.y);
              g.lineTo(p.x + p.vx * 0.02, p.y + p.r);
              g.stroke();
            } else if (p.kind === 'leaf') {
              g.translate(p.x, p.y);
              g.rotate(p.a);
              g.scale(1, Math.abs(Math.sin(p.a * 1.3)) * 0.7 + 0.3);
              g.fillStyle = p.c;
              g.beginPath();
              g.ellipse(0, 0, p.r, p.r * 0.45, 0, 0, 7);
              g.fill();
              g.strokeStyle = 'rgba(0,0,0,.25)';
              g.beginPath();
              g.moveTo(-p.r, 0);
              g.lineTo(p.r, 0);
              g.stroke();
            } else {
              g.globalAlpha = 0.35 + Math.sin(p.a) * 0.25;
              g.fillStyle = p.c;
              g.shadowColor = p.c;
              g.shadowBlur = 10;
              g.beginPath();
              g.arc(p.x, p.y, p.r, 0, 7);
              g.fill();
            }
            break;
          }
          case 'petal': {
            // pusaran: naik dari bawah papan, melebar, berputar cepat
            p.h! += dt * 0.38;
            if (p.h! > 1.05) p.h = -0.05;
            const h = Math.max(0, p.h!);
            p.a += p.va * dt * (1.4 - h * 0.6);
            const rad = S * (0.06 + h * 0.36);
            p.x = cx0 + Math.cos(p.a) * rad;
            p.y = cy0 + S * 0.38 - h * S * 0.8 + Math.sin(p.a) * rad * 0.28;
            if (p.h! < 0) break;
            g.translate(p.x, p.y);
            p.t0! += dt * 6;
            g.rotate(p.t0!);
            g.scale(1, Math.abs(Math.sin(p.t0!)) * 0.8 + 0.2);
            g.fillStyle = p.c;
            g.shadowColor = '#f472b6';
            g.shadowBlur = 6;
            g.beginPath();
            g.moveTo(0, -p.r);
            g.bezierCurveTo(p.r, -p.r, p.r, p.r * 0.6, 0, p.r);
            g.bezierCurveTo(-p.r, p.r * 0.6, -p.r, -p.r, 0, -p.r);
            g.fill();
            break;
          }
          case 'pillar': {
            // cahaya turun dari langit: tumbuh dari atas ke tanah lalu berdenyut
            const age = p.t0! - p.life;
            const grow = Math.min(1, age / 0.5);
            const w = p.r * (0.8 + Math.sin(age * 8) * 0.15);
            const top = -20;
            const bottom = top + (p.y - top) * grow;
            const gr = g.createLinearGradient(0, top, 0, bottom);
            gr.addColorStop(0, 'rgba(253,242,248,0)');
            gr.addColorStop(0.5, 'rgba(249,168,212,.45)');
            gr.addColorStop(1, 'rgba(255,255,255,.9)');
            g.globalCompositeOperation = 'lighter';
            g.fillStyle = gr;
            g.fillRect(p.x - w / 2, top, w, bottom - top);
            g.fillStyle = 'rgba(255,255,255,.55)';
            g.fillRect(p.x - w / 8, top, w / 4, bottom - top);
            if (grow >= 1) {
              const rg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, w * 1.6);
              rg.addColorStop(0, 'rgba(255,255,255,.9)');
              rg.addColorStop(1, 'rgba(244,114,182,0)');
              g.fillStyle = rg;
              g.beginPath();
              g.ellipse(p.x, p.y, w * 1.6, w * 0.6, 0, 0, 7);
              g.fill();
            }
            break;
          }
          case 'shard': {
            p.vy += S * 1.4 * dt;
            p.vx *= 0.985;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.a += p.va * dt;
            g.translate(p.x, p.y);
            g.rotate(p.a);
            g.fillStyle = p.c;
            g.shadowColor = '#fff';
            g.shadowBlur = 8;
            g.beginPath();
            g.moveTo(0, -p.r * 1.3);
            g.lineTo(p.r * 0.75, 0);
            g.lineTo(0, p.r * 1.3);
            g.lineTo(-p.r * 0.75, 0);
            g.closePath();
            g.fill();
            g.fillStyle = 'rgba(255,255,255,.8)';
            g.beginPath();
            g.moveTo(0, -p.r * 1.3);
            g.lineTo(p.r * 0.3, 0);
            g.lineTo(0, 0);
            g.fill();
            break;
          }
          case 'star': {
            if (p.t0! > 0) {
              p.t0! -= dt;
              break;
            }
            const k = Math.sin(Math.min(1, p.life) * Math.PI);
            g.translate(p.x, p.y);
            g.fillStyle = p.c;
            g.shadowColor = '#e0f2fe';
            g.shadowBlur = 12;
            g.beginPath();
            for (let j = 0; j < 8; j++) {
              const rr = j % 2 ? p.r * 0.18 * k : p.r * k;
              g.lineTo(Math.cos((j * Math.PI) / 4) * rr, Math.sin((j * Math.PI) / 4) * rr);
            }
            g.fill();
            break;
          }
          case 'fly': {
            // kupu-kupu mengelilingi papan (elips), naik-turun pelan, sayap mengepak
            p.a += p.va * dt;
            p.t0! += dt * 14;
            p.x = cx0 + Math.cos(p.a) * W * p.h!;
            p.y = cy0 + Math.sin(p.a) * H * p.h! + Math.sin(p.t0! * 0.2) * 12;
            const flap = Math.abs(Math.sin(p.t0!)) * 0.85 + 0.15;
            g.translate(p.x, p.y);
            g.rotate(Math.atan2(Math.cos(p.a) * p.va, -Math.sin(p.a) * p.va) + Math.PI / 2);
            g.shadowColor = p.c;
            g.shadowBlur = 14;
            for (const sgn of [-1, 1]) {
              g.save();
              g.scale(sgn * flap, 1);
              g.fillStyle = p.c;
              g.beginPath();
              g.ellipse(p.r * 0.55, -p.r * 0.35, p.r * 0.6, p.r * 0.45, -0.5, 0, 7);
              g.fill();
              g.fillStyle = 'rgba(255,255,255,.75)';
              g.beginPath();
              g.ellipse(p.r * 0.45, p.r * 0.35, p.r * 0.38, p.r * 0.3, 0.4, 0, 7);
              g.fill();
              g.restore();
            }
            g.fillStyle = '#3b0764';
            g.fillRect(-1, -p.r * 0.6, 2, p.r * 1.1);
            if (Math.random() < 0.35 && ps.length < MAX) ps.push({ x: p.x, y: p.y, vx: rnd(-10, 10), vy: rnd(5, 25), r: rnd(2, 4), a: 0, va: 0, life: 0.7, kind: 'star', c: '#fdf4ff', t0: 0 });
            break;
          }
          case 'flash': {
            g.fillStyle = `rgba(249,168,212,${(p.life / p.t0!) * 0.5})`;
            g.fillRect(0, 0, W, H);
            break;
          }
        }
        g.restore();
      }
      if (ps.length || theme === 'hujan') raf = requestAnimationFrame(draw);
      else raf = 0;
    };
    const start = () => {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(draw);
      }
    };
    start();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      api.current = null;
    };
  }, [theme]);

  useEffect(() => {
    if (burst) api.current?.add(burst.skin, burst.phase);
  }, [burst]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-20 size-full" />;
}

/** Siluet kota di belakang papan (tema kota): gedung dengan jendela menyala. */
export function Skyline() {
  const b = [[0, 22, 38], [7, 14, 55], [12, 9, 30], [19, 12, 68], [26, 8, 44], [33, 15, 58], [44, 10, 36], [52, 13, 72], [60, 9, 48], [67, 14, 60], [77, 8, 40], [83, 11, 66], [91, 9, 50]];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[45%] overflow-hidden">
      {b.map(([l, w, h], i) => (
        <div
          key={i}
          className="absolute bottom-0 bg-slate-950"
          style={{
            left: `${l}%`,
            width: `${w}%`,
            height: `${h}%`,
            backgroundImage: 'repeating-linear-gradient(0deg,transparent 0 10px,rgba(253,224,71,.55) 10px 14px),repeating-linear-gradient(90deg,#020617 0 6px,transparent 6px 12px)',
            backgroundBlendMode: 'multiply',
            opacity: 0.9,
          }}
        />
      ))}
    </div>
  );
}
