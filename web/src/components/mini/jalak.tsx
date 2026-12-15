'use client';
// ================================================================
// jalak.tsx — Kepak Jalak: ketuk / klik / spasi untuk mengepak, lewati celah pipa. Logika: logic/jalak.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { MiniPage, Overlay, reducedMotion, sfx, submitScore, useCanvas, useLoop, useNoScrollKeys, usePauseOnHide, useSaved, type Status } from './kit';
import { CONFIG, flap, FLOOR, medal, newJalak, step, type Jalak } from './logic/jalak';

const { w: W, h: H } = CONFIG;

export default function KepakJalak() {
  const [best, setBest] = useSaved('jalak.best', 0);
  const [status, setStatus] = useState<Status>('menu');
  const [score, setScore] = useState(0);
  const [record, setRecord] = useState(false);
  const [canRestart, setCanRestart] = useState(false);
  const s = useRef<Jalak>(newJalak());
  const t = useRef(0);
  const { ref, ctx } = useCanvas(W, H);
  useNoScrollKeys(status !== 'menu');
  usePauseOnHide(() => status === 'bermain' && s.current.started && setStatus('jeda'));

  const start = () => {
    s.current = newJalak();
    setScore(0);
    setRecord(false);
    setCanRestart(false);
    setStatus('bermain');
  };
  const press = () => {
    if (status === 'menu') return start();
    if (status === 'jeda') return setStatus('bermain');
    if (status === 'selesai') return canRestart && start();
    s.current = flap(s.current);
    sfx(620, 0.05, 'triangle', 0.03);
  };

  useLoop(
    status === 'bermain' || status === 'selesai',
    (dt) => {
      t.current += dt;
      const before = s.current;
      s.current = step(before, dt);
      if (s.current.score !== before.score) {
        setScore(s.current.score);
        sfx(880, 0.06, 'square', 0.03);
      }
      if (s.current.dead && !before.dead) {
        sfx(150, 0.35, 'sawtooth', 0.05);
        setStatus('selesai');
        setTimeout(() => setCanRestart(true), 500); // mulai ulang aktif setelah 500 ms
        if (s.current.score > best) {
          setBest(s.current.score);
          setRecord(true);
        }
        void submitScore('jalak', s.current.score);
      }
    },
    () => draw(ctx.current, s.current, t.current),
  );

  // spasi / panah atas; menahan tombol (auto-repeat) tidak mengepak terus
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
      if ((e.target as HTMLElement).closest('button, input, textarea')) return;
      e.preventDefault();
      if (!e.repeat) press();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const md = medal(score);
  return (
    <MiniPage
      code="jalak"
      title="Kepak Jalak"
      stats={[
        { label: 'Skor', value: score },
        { label: 'Terbaik', value: best, icon: 'trophy' },
      ]}
      tools={
        status === 'bermain' || status === 'jeda' ? (
          <Button size="xs" variant="soft" icon={status === 'jeda' ? 'play' : 'pause'} onClick={() => setStatus(status === 'jeda' ? 'bermain' : 'jeda')}>
            {status === 'jeda' ? 'Lanjut' : 'Jeda'}
          </Button>
        ) : null
      }
    >
      <div className="relative mx-auto w-full max-w-[380px]">
        <canvas
          ref={ref}
          onPointerDown={(e) => (e.preventDefault(), status === 'bermain' && press())}
          className="block aspect-[9/16] w-full touch-none select-none rounded-xl ring-1 ring-default"
          role="img"
          aria-label={`Kepak Jalak, skor ${score}`}
        />
        {status === 'menu' && (
          <Overlay title="Kepak Jalak" emoji="🐦" actions={<Button icon="play" onClick={start}>Mulai</Button>}>
            Ketuk layar, klik, atau tekan spasi untuk mengepak. Terbang melewati celah pipa — jangan sentuh pipa atau tanah.
          </Overlay>
        )}
        {status === 'jeda' && <Overlay title="Jeda" emoji="⏸️" actions={<Button icon="play" onClick={() => setStatus('bermain')}>Lanjut</Button>} />}
        {status === 'selesai' && (
          <Overlay title="Jalak jatuh!" emoji={md?.[2] ?? '💥'} actions={<Button icon="refresh-cw" disabled={!canRestart} onClick={start}>Main lagi</Button>}>
            Skor <b>{score}</b> · Terbaik <b>{best}</b>
            {record && ' · 🎉 Rekor baru!'}
            <div className="mt-1">{md ? `Medali ${md[1]}!` : 'Medali: perunggu 10 · perak 20 · emas 30 · platinum 40'}</div>
          </Overlay>
        )}
      </div>
    </MiniPage>
  );
}

function draw(g: CanvasRenderingContext2D | null, s: Jalak, t: number) {
  if (!g) return;
  const sky = g.createLinearGradient(0, 0, 0, FLOOR);
  sky.addColorStop(0, '#7dd3fc');
  sky.addColorStop(1, '#e0f2fe');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffffaa'; // awan
  for (const [x, y, r] of [[60, 120, 26], [250, 80, 32], [180, 200, 20]]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.arc(x + r, y + 6, r * 0.8, 0, Math.PI * 2);
    g.fill();
  }
  for (const p of s.pipes) {
    g.fillStyle = '#16a34a';
    g.strokeStyle = '#14532d';
    g.lineWidth = 3;
    g.fillRect(p.x, 0, CONFIG.pipeW, p.top);
    g.strokeRect(p.x, -3, CONFIG.pipeW, p.top + 3);
    g.fillRect(p.x, p.top + p.gap, CONFIG.pipeW, FLOOR - p.top - p.gap);
    g.strokeRect(p.x, p.top + p.gap, CONFIG.pipeW, FLOOR - p.top - p.gap + 3);
    g.fillStyle = '#22c55e';
    g.fillRect(p.x - 4, p.top - 20, CONFIG.pipeW + 8, 20);
    g.strokeRect(p.x - 4, p.top - 20, CONFIG.pipeW + 8, 20);
    g.fillRect(p.x - 4, p.top + p.gap, CONFIG.pipeW + 8, 20);
    g.strokeRect(p.x - 4, p.top + p.gap, CONFIG.pipeW + 8, 20);
  }
  // tanah bergerak
  g.fillStyle = '#d6a25b';
  g.fillRect(0, FLOOR, W, CONFIG.ground);
  g.fillStyle = '#65a30d';
  g.fillRect(0, FLOOR, W, 14);
  const off = s.dead ? 0 : (t * CONFIG.speed) % 24;
  g.fillStyle = '#4d7c0f';
  for (let x = -off; x < W; x += 24) g.fillRect(x, FLOOR + 14, 12, 4);
  // burung (rotasi hanya tampilan)
  const b = CONFIG.bird;
  const bob = !s.started && !reducedMotion() ? Math.sin(t * 6) * 6 : 0;
  g.save();
  g.translate(b.x + b.w / 2, s.y + b.h / 2 + bob);
  g.rotate(Math.max(-0.45, Math.min(1.2, s.vy / 500)));
  g.fillStyle = '#f8fafc';
  g.strokeStyle = '#0f172a';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(0, 0, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = '#1e40af'; // topeng biru khas jalak
  g.beginPath();
  g.ellipse(8, -3, 6, 5, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#0f172a';
  g.beginPath();
  g.arc(9, -3, 2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#facc15';
  g.beginPath();
  g.moveTo(15, 0);
  g.lineTo(24, 3);
  g.lineTo(15, 6);
  g.fill();
  g.fillStyle = '#cbd5e1';
  g.beginPath();
  g.ellipse(-5, 3, 9, 5, Math.sin(t * 20) * (s.started && !s.dead ? 0.5 : 0), 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.restore();
  // skor
  g.font = 'bold 48px system-ui';
  g.textAlign = 'center';
  g.lineWidth = 6;
  g.strokeStyle = '#0f172a';
  g.fillStyle = '#fff';
  g.strokeText(String(s.score), W / 2, 80);
  g.fillText(String(s.score), W / 2, 80);
  if (!s.started && !s.dead) {
    g.font = 'bold 20px system-ui';
    g.lineWidth = 4;
    g.strokeText('Ketuk untuk terbang', W / 2, FLOOR / 2 + 70);
    g.fillText('Ketuk untuk terbang', W / 2, FLOOR / 2 + 70);
  }
}
