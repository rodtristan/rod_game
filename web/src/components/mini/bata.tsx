'use client';
// ================================================================
// bata.tsx — Pecah Bata: papan digerakkan mouse / geser jari / panah, spasi / ketuk meluncurkan bola,
// bata biasa / kuat / baja, 4 bonus jatuh. Logika: logic/bata.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { canvasPoint, MiniPage, Overlay, sfx, submitScore, useCanvas, useLoop, useNoScrollKeys, usePauseOnHide, useSaved, type Status } from './kit';
import { BRICK_W, CONFIG, launch, movePaddle, newBata, paddleW, step, type Bata, type Power } from './logic/bata';

const { w: W, h: H } = CONFIG;
const POWER: Record<Power, { label: string; color: string; name: string }> = {
  lebar: { label: '↔', color: '#3b82f6', name: 'Papan lebar 10 dtk' },
  tiga: { label: '×3', color: '#a855f7', name: 'Tiga bola' },
  lambat: { label: '🐢', color: '#22c55e', name: 'Bola lambat 8 dtk' },
  nyawa: { label: '♥', color: '#ef4444', name: 'Nyawa +1 (maks 5)' },
};

export default function PecahBata() {
  const [best, setBest] = useSaved('bata.best', 0);
  const [status, setStatus] = useState<Status>('menu');
  const [hud, setHud] = useState({ score: 0, lives: CONFIG.lives, level: 1 });
  const [record, setRecord] = useState(false);
  const [between, setBetween] = useState(false);
  const s = useRef<Bata>(newBata());
  const keys = useRef({ l: false, r: false });
  const { ref, ctx } = useCanvas(W, H);
  useNoScrollKeys(status !== 'menu');
  usePauseOnHide(() => status === 'bermain' && setStatus('jeda'));

  const sync = (b: Bata) => setHud({ score: b.score, lives: b.lives, level: b.level + 1 });
  const start = () => {
    s.current = newBata();
    sync(s.current);
    setRecord(false);
    setBetween(false);
    setStatus('bermain');
  };
  const fire = () => {
    if (status !== 'bermain') return;
    if (between) {
      s.current = newBata(s.current.level + 1, s.current);
      setBetween(false);
      return;
    }
    if (s.current.stuck) sfx(520, 0.05);
    s.current = launch(s.current);
  };

  useLoop(
    status === 'bermain' && !between,
    (dt) => {
      const k = keys.current;
      if (k.l !== k.r) s.current = movePaddle(s.current, s.current.px + (k.r ? 1 : -1) * CONFIG.paddle.keySpeed * dt);
      const before = s.current;
      s.current = step(before, dt);
      const n = s.current;
      if (n.score !== before.score || n.lives !== before.lives) {
        sync(n);
        if (n.lives < before.lives) sfx(180, 0.3, 'sawtooth', 0.04);
        else if (n.lives > before.lives) sfx(990, 0.15, 'triangle');
        else sfx(700 + (n.broken % 5) * 60, 0.05, 'square', 0.025);
      }
      if (n.over) {
        setStatus('selesai');
        if (n.score > best) {
          setBest(n.score);
          setRecord(true);
        }
        void submitScore('bata', n.score, { level: n.level + 1 });
      } else if (n.cleared) {
        sfx(880, 0.4, 'triangle', 0.05);
        setBetween(true);
      }
    },
    () => draw(ctx.current, s.current, between),
  );

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('button, input')) return;
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.current.l = true;
      else if (e.key === 'ArrowRight' || e.key === 'd') keys.current.r = true;
      else if (e.key === ' ') {
        e.preventDefault();
        if (status === 'menu' || status === 'selesai') start();
        else if (status === 'jeda') setStatus('bermain');
        else fire();
      } else if (e.key === 'p' || e.key === 'Escape') status === 'bermain' && setStatus('jeda');
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.current.l = false;
      if (e.key === 'ArrowRight' || e.key === 'd') keys.current.r = false;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => (window.removeEventListener('keydown', kd), window.removeEventListener('keyup', ku));
  });

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (status === 'bermain') s.current = movePaddle(s.current, canvasPoint(e.currentTarget, e, W, H).x);
  };

  return (
    <MiniPage
      code="bata"
      title="Pecah Bata"
      stats={[
        { label: 'Skor', value: hud.score },
        { label: 'Nyawa', value: '♥'.repeat(hud.lives) || '0' },
        { label: 'Level', value: hud.level },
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
      <div className="relative mx-auto w-full max-w-[440px]">
        <canvas
          ref={ref}
          onPointerMove={point}
          onPointerDown={(e) => (point(e), fire())}
          className="block aspect-[3/4] w-full touch-none select-none rounded-xl ring-1 ring-default"
          role="img"
          aria-label={`Pecah Bata level ${hud.level}, skor ${hud.score}, nyawa ${hud.lives}`}
        />
        {status === 'menu' && (
          <Overlay title="Pecah Bata" emoji="🧱" actions={<Button icon="play" onClick={start}>Mulai</Button>}>
            Gerakkan papan dengan mouse, geser jari, atau panah ←→. Ketuk / spasi untuk meluncurkan bola. Pecahkan semua bata (bata baja abu-abu tak bisa pecah). 3 nyawa.
          </Overlay>
        )}
        {status === 'jeda' && <Overlay title="Jeda" emoji="⏸️" actions={<Button icon="play" onClick={() => setStatus('bermain')}>Lanjut</Button>} />}
        {status === 'selesai' && (
          <Overlay title="Bola habis!" emoji="💥" actions={<Button icon="refresh-cw" onClick={start}>Main lagi</Button>}>
            Skor <b>{hud.score}</b> · sampai level {hud.level} · Terbaik <b>{best}</b>
            {record && ' · 🎉 Rekor baru!'}
          </Overlay>
        )}
        {status === 'bermain' && between && (
          <Overlay title={`Level ${hud.level} selesai!`} emoji="🎉" actions={<Button icon="arrow-right" onClick={fire}>Level {hud.level + 1}</Button>}>
            Skor {hud.score}. Nyawa dan skor dibawa ke level berikutnya.
          </Overlay>
        )}
      </div>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
        <li>▭ Biasa: 1 pukulan, 10</li>
        <li>▭▭ Kuat: 2 pukulan (retak), 25</li>
        <li>▩ Baja: tak bisa pecah</li>
        {(Object.keys(POWER) as Power[]).map((p) => (
          <li key={p}>
            <b style={{ color: POWER[p].color }}>{POWER[p].label}</b> {POWER[p].name}
          </li>
        ))}
      </ul>
    </MiniPage>
  );
}

function draw(g: CanvasRenderingContext2D | null, s: Bata, between: boolean) {
  if (!g) return;
  g.fillStyle = '#0f172a';
  g.fillRect(0, 0, W, H);
  const rowColor = ['#f43f5e', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#8b5cf6'];
  for (const b of s.bricks) {
    if (b.hp <= 0) continue;
    const row = Math.round((b.y - CONFIG.brickTop) / (CONFIG.brickH + CONFIG.gapPx));
    if (b.kind === '#') {
      g.fillStyle = '#64748b';
      g.fillRect(b.x, b.y, BRICK_W, CONFIG.brickH);
      g.strokeStyle = '#94a3b8';
      g.beginPath(); // pola silang = baja
      for (let x = 0; x < BRICK_W; x += 8) {
        g.moveTo(b.x + x, b.y);
        g.lineTo(b.x + x + CONFIG.brickH, b.y + CONFIG.brickH);
      }
      g.stroke();
      g.strokeRect(b.x + 0.5, b.y + 0.5, BRICK_W - 1, CONFIG.brickH - 1);
      continue;
    }
    g.fillStyle = rowColor[row % rowColor.length];
    g.fillRect(b.x, b.y, BRICK_W, CONFIG.brickH);
    g.fillStyle = 'rgba(255,255,255,.25)';
    g.fillRect(b.x, b.y, BRICK_W, 4);
    if (b.kind === '2') {
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.strokeRect(b.x + 2, b.y + 2, BRICK_W - 4, CONFIG.brickH - 4); // bingkai = bata kuat
      g.lineWidth = 1;
      if (b.hp === 1) {
        g.strokeStyle = '#111827'; // retak
        g.beginPath();
        g.moveTo(b.x + BRICK_W * 0.3, b.y);
        g.lineTo(b.x + BRICK_W * 0.45, b.y + 10);
        g.lineTo(b.x + BRICK_W * 0.38, b.y + 14);
        g.lineTo(b.x + BRICK_W * 0.55, b.y + CONFIG.brickH);
        g.stroke();
      }
    }
  }
  for (const d of s.drops) {
    const p = POWER[d.p];
    g.fillStyle = p.color;
    g.beginPath();
    g.roundRect(d.x - 18, d.y - 10, 36, 20, 10);
    g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 13px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(p.label, d.x, d.y + 1);
  }
  const pw = paddleW(s);
  g.fillStyle = s.wide > 0 ? '#60a5fa' : '#e2e8f0';
  g.beginPath();
  g.roundRect(s.px - pw / 2, CONFIG.paddle.y, pw, CONFIG.paddle.h, 6);
  g.fill();
  g.fillStyle = s.slow > 0 ? '#86efac' : '#fff';
  for (const b of s.balls) {
    g.beginPath();
    g.arc(b.x, b.y, CONFIG.r, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#cbd5e1';
  g.font = '13px system-ui';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const tags = [s.wide > 0 && `↔ ${Math.ceil(s.wide)}s`, s.slow > 0 && `🐢 ${Math.ceil(s.slow)}s`].filter(Boolean).join('   ');
  g.fillText(`Level ${s.level + 1}   ${'♥'.repeat(s.lives)}   ${tags}`, 10, 30);
  g.textAlign = 'right';
  g.fillText(`Skor ${s.score}`, W - 10, 30);
  if (s.stuck && !between) {
    g.textAlign = 'center';
    g.fillStyle = '#fde68a';
    g.font = 'bold 16px system-ui';
    g.fillText('Ketuk / spasi untuk meluncurkan bola', W / 2, CONFIG.paddle.y - 60);
  }
}
