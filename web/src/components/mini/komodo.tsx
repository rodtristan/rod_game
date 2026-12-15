'use client';
// ================================================================
// komodo.tsx — Komodo Lari: lompat (spasi / panah atas / ketuk), tunduk (tahan panah bawah / tombol Tunduk),
// siang-malam tiap 700 poin, kedip tiap 100 poin. Logika: logic/komodo.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { MiniPage, Overlay, sfx, submitScore, useCanvas, useLoop, useNoScrollKeys, usePauseOnHide, useSaved, type Status } from './kit';
import { CONFIG, duck, jump, newKomodo, score, size, step, type Komodo, type Obstacle } from './logic/komodo';

const { w: W, h: H, groundY: G } = CONFIG;

export default function KomodoLari() {
  const [best, setBest] = useSaved('komodo.best', 0);
  const [status, setStatus] = useState<Status>('menu');
  const [pts, setPts] = useState(0);
  const [record, setRecord] = useState(false);
  const [canRestart, setCanRestart] = useState(false);
  const s = useRef<Komodo>(newKomodo());
  const flash = useRef(0);
  const { ref, ctx } = useCanvas(W, H);
  useNoScrollKeys(status !== 'menu');
  usePauseOnHide(() => status === 'bermain' && setStatus('jeda'));

  const start = () => {
    s.current = newKomodo();
    setPts(0);
    setRecord(false);
    setCanRestart(false);
    setStatus('bermain');
  };
  const up = () => {
    if (status === 'menu') return start();
    if (status === 'jeda') return setStatus('bermain');
    if (status === 'selesai') return canRestart && start();
    if (s.current.y === 0) sfx(560, 0.06, 'triangle', 0.03);
    s.current = jump(s.current);
  };
  const down = (v: boolean) => (s.current = duck(s.current, v));

  useLoop(
    status === 'bermain',
    (dt) => {
      const before = score(s.current);
      s.current = step(s.current, dt);
      const now = score(s.current);
      if (now !== before) {
        setPts(now);
        if (now % 100 === 0) {
          flash.current = 0.8;
          sfx(1046, 0.12, 'square', 0.03);
        }
      }
      flash.current = Math.max(0, flash.current - dt);
      if (s.current.dead) {
        sfx(140, 0.35, 'sawtooth', 0.05);
        setStatus('selesai');
        setTimeout(() => setCanRestart(true), 500);
        if (now > best) {
          setBest(now);
          setRecord(true);
        }
        void submitScore('komodo', now);
      }
    },
    () => draw(ctx.current, s.current, flash.current, best),
  );

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('button, input, textarea')) return;
      if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!e.repeat) up();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        down(true);
      } else if (e.key === 'p' || e.key === 'Escape') status === 'bermain' && setStatus('jeda');
    };
    const ku = (e: KeyboardEvent) => e.key === 'ArrowDown' && down(false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => (window.removeEventListener('keydown', kd), window.removeEventListener('keyup', ku));
  });

  return (
    <MiniPage
      code="komodo"
      title="Komodo Lari"
      wide
      stats={[
        { label: 'Skor', value: String(pts).padStart(5, '0') },
        { label: 'Terbaik', value: String(best).padStart(5, '0'), icon: 'trophy' },
      ]}
      tools={
        status === 'bermain' || status === 'jeda' ? (
          <Button size="xs" variant="soft" icon={status === 'jeda' ? 'play' : 'pause'} onClick={() => setStatus(status === 'jeda' ? 'bermain' : 'jeda')}>
            {status === 'jeda' ? 'Lanjut' : 'Jeda'}
          </Button>
        ) : null
      }
    >
      <div className="relative w-full">
        <canvas ref={ref} onPointerDown={(e) => (e.preventDefault(), status === 'bermain' && up())} className="block aspect-[16/5] w-full touch-none select-none rounded-xl ring-1 ring-default" role="img" aria-label={`Komodo Lari, skor ${pts}`} />
        {status === 'menu' && (
          <Overlay title="Komodo Lari" emoji="🦎" actions={<Button icon="play" onClick={start}>Mulai</Button>}>
            Spasi / panah atas / ketuk = lompat (lompati kaktus & burung rendah). Tahan panah bawah atau tombol Tunduk = merunduk (hindari burung tengah). Burung tinggi: terus lari saja.
          </Overlay>
        )}
        {status === 'jeda' && <Overlay title="Jeda" emoji="⏸️" actions={<Button icon="play" onClick={() => setStatus('bermain')}>Lanjut</Button>} />}
        {status === 'selesai' && (
          <Overlay title="Komodo menabrak!" emoji="💥" actions={<Button icon="refresh-cw" disabled={!canRestart} onClick={start}>Main lagi</Button>}>
            Skor <b>{pts}</b> · Terbaik <b>{best}</b>
            {record && ' · 🎉 Rekor baru!'}
          </Overlay>
        )}
      </div>
      <div className="flex justify-center gap-3 sm:hidden">
        <Button size="md" icon="arrow-up" className="flex-1" onPointerDown={(e: React.PointerEvent) => (e.preventDefault(), up())}>
          Lompat
        </Button>
        <Button size="md" icon="arrow-down" variant="soft" className="flex-1 touch-none" onPointerDown={(e: React.PointerEvent) => (e.preventDefault(), down(true))} onPointerUp={() => down(false)} onPointerLeave={() => down(false)}>
          Tunduk (tahan)
        </Button>
      </div>
      <p className="text-center text-xs text-muted">🌵 kecil & besar → lompat · 🐦 rendah → lompat · 🐦 tengah → tunduk · 🐦 tinggi → terus lari. Burung muncul setelah skor 300.</p>
    </MiniPage>
  );
}

function draw(g: CanvasRenderingContext2D | null, s: Komodo, flash: number, best: number) {
  if (!g) return;
  const pts = score(s);
  const night = Math.floor(pts / 700) % 2 === 1; // siang ↔ malam tiap 700 poin
  const fg = night ? '#e5e7eb' : '#374151';
  g.fillStyle = night ? '#0f172a' : '#f8fafc';
  g.fillRect(0, 0, W, H);
  if (night) {
    g.fillStyle = '#fef9c3';
    g.beginPath();
    g.arc(680, 50, 18, 0, Math.PI * 2);
    g.fill();
  }
  // tanah
  g.strokeStyle = fg;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, G);
  g.lineTo(W, G);
  g.stroke();
  g.fillStyle = fg;
  const off = s.dist % 60;
  for (let x = -off; x < W; x += 60) g.fillRect(x + 10, G + 8, 6, 2);
  for (let x = -((s.dist * 0.6) % 140); x < W; x += 140) g.fillRect(x + 70, G + 18, 3, 2);
  for (const o of s.obs) drawObstacle(g, o, s.t, night);
  // komodo
  const r = size(s);
  const x = CONFIG.runner.x;
  const top = G - s.y - r.h;
  g.fillStyle = s.dead ? '#b91c1c' : night ? '#86efac' : '#4d7c0f';
  const leg = s.y > 0 ? 0 : Math.floor(s.t * 12) % 2;
  if (s.ducking) {
    g.fillRect(x - 10, top + 8, 50, 14); // badan rendah
    g.fillRect(x + 36, top + 4, 18, 12); // kepala
    g.fillRect(x - 24, top + 14, 16, 5); // ekor
    g.fillRect(x + (leg ? 0 : 6), top + 22, 6, 4);
    g.fillRect(x + (leg ? 26 : 20), top + 22, 6, 4);
  } else {
    g.fillRect(x, top + 14, 34, 20); // badan
    g.fillRect(x + 22, top, 22, 16); // kepala
    g.fillRect(x - 14, top + 24, 16, 6); // ekor
    g.fillRect(x + 30, top + 18, 8, 4); // lengan
    g.fillRect(x + 4, top + 34, 7, leg ? 13 : 8);
    g.fillRect(x + 22, top + 34, 7, leg ? 8 : 13);
  }
  g.fillStyle = night ? '#0f172a' : '#fff';
  g.fillRect(x + (s.ducking ? 46 : 34), top + (s.ducking ? 6 : 4), 4, 4);
  g.fillStyle = '#ef4444'; // lidah
  if (!s.dead && Math.floor(s.t * 3) % 2) g.fillRect(x + (s.ducking ? 54 : 44), top + (s.ducking ? 12 : 10), 6, 2);
  // skor
  g.fillStyle = fg;
  g.font = 'bold 18px ui-monospace, monospace';
  g.textAlign = 'right';
  if (!(flash > 0 && Math.floor(flash * 8) % 2)) g.fillText(String(pts).padStart(5, '0'), W - 16, 30);
  g.globalAlpha = 0.6;
  g.fillText(`HI ${String(best).padStart(5, '0')}`, W - 100, 30);
  g.globalAlpha = 1;
}

function drawObstacle(g: CanvasRenderingContext2D, o: Obstacle, t: number, night: boolean) {
  const top = G - o.y - o.h;
  if (o.kind.startsWith('kaktus')) {
    g.fillStyle = night ? '#4ade80' : '#15803d';
    const n = Math.round(o.w / (o.kind === 'kaktus-kecil' ? 17 : 25));
    const cw = o.w / n;
    for (let i = 0; i < n; i++) {
      const cx = o.x + i * cw;
      g.fillRect(cx + cw * 0.3, top, cw * 0.4, o.h);
      g.fillRect(cx + cw * 0.05, top + o.h * 0.3, cw * 0.2, o.h * 0.3);
      g.fillRect(cx + cw * 0.75, top + o.h * 0.2, cw * 0.2, o.h * 0.3);
      g.fillRect(cx + cw * 0.05, top + o.h * 0.55, cw * 0.4, cw * 0.15);
      g.fillRect(cx + cw * 0.55, top + o.h * 0.45, cw * 0.4, cw * 0.15);
    }
  } else {
    g.fillStyle = night ? '#fda4af' : '#7f1d1d';
    const up = Math.floor(t * 6) % 2;
    g.fillRect(o.x + 8, top + 10, 30, 10); // badan
    g.fillRect(o.x, top + 12, 10, 6); // kepala+paruh
    g.beginPath(); // sayap
    g.moveTo(o.x + 14, top + 12);
    g.lineTo(o.x + 30, top + 12);
    g.lineTo(o.x + 22, up ? top - 2 : top + 30);
    g.fill();
    g.fillRect(o.x + 38, top + 12, 8, 4); // ekor
  }
}
