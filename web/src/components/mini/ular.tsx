'use client';
// ================================================================
// ular.tsx — Ular Rakus: kanvas 20×20, panah / WASD / usap / tombol arah, spasi = jeda, mode tembus dinding,
// makanan bonus tiap 5 makanan. Logika: logic/ular.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { AutoBanner, MiniPage, Overlay, Segmented, sfx, submitScore, useCanvas, useIdle, useLoop, useNoScrollKeys, usePauseOnHide, useSaved, type Status } from './kit';
import { botDir, CONFIG, interval, newSnake, step, tick, turn, type Dir, type Snake } from './logic/ular';

const N = CONFIG.n;
const C = 20; // piksel logis per kotak
const KEYS: Record<string, Dir> = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', w: 'U', s: 'D', a: 'L', d: 'R', W: 'U', S: 'D', A: 'L', D: 'R' };

export default function Ular() {
  const [wrap, setWrap] = useSaved('ular.wrap', false);
  const [best, setBest] = useSaved('ular.best', 0);
  const [status, setStatus] = useState<Status>('menu');
  const [score, setScore] = useState(0);
  const [record, setRecord] = useState(false);
  const [assisted, setAssisted] = useState(false);
  const [len, setLen] = useState(3);
  const [won, setWon] = useState(false);
  const s = useRef<Snake>(newSnake(wrap));
  const acc = useRef(0);
  const { ref, ctx } = useCanvas(N * C, N * C);
  const auto = useIdle(status === 'bermain');
  const autoRef = useRef(false);
  useEffect(() => {
    autoRef.current = auto;
  });
  useNoScrollKeys(status === 'bermain' || status === 'jeda');
  usePauseOnHide(() => status === 'bermain' && setStatus('jeda'));

  const start = () => {
    s.current = newSnake(wrap);
    acc.current = 0;
    setScore(0);
    setLen(3);
    setWon(false);
    setRecord(false);
    setAssisted(false);
    setStatus('bermain');
  };
  const end = (g: Snake) => {
    setStatus('selesai');
    setWon(g.won);
    sfx(g.won ? 990 : 160, 0.4, g.won ? 'triangle' : 'sawtooth', 0.05);
    if (assisted || autoRef.current) return;
    if (g.score > best) {
      setBest(g.score);
      setRecord(true);
    }
    void submitScore('ular', g.score, { wrap, length: g.body.length });
  };
  const steer = (d: Dir) => {
    if (status === 'bermain') s.current = turn(s.current, d);
  };

  useLoop(
    status === 'bermain',
    (dt) => {
      const ms = dt * 1000;
      s.current = tick(s.current, ms);
      acc.current += ms;
      while (acc.current >= interval(s.current)) {
        acc.current -= interval(s.current);
        if (autoRef.current) {
          s.current = turn({ ...s.current, queue: [] }, botDir(s.current));
          setAssisted(true);
        }
        const before = s.current;
        s.current = step(s.current);
        if (s.current.score !== before.score) {
          setScore(s.current.score);
          setLen(s.current.body.length);
          sfx(s.current.score - before.score > CONFIG.food ? 1046 : 660, 0.07, 'square', 0.03);
        }
        if (s.current.dead || s.current.won) return end(s.current);
      }
    },
    () => draw(ctx.current, s.current, status),
  );

  // keyboard: panah / WASD / spasi
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      if (e.key === ' ') {
        e.preventDefault();
        if (status === 'bermain') setStatus('jeda');
        else if (status === 'jeda') setStatus('bermain');
        else start();
        return;
      }
      const d = KEYS[e.key];
      if (d) {
        e.preventDefault();
        steer(d);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  // usap layar
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: React.PointerEvent) => (touch.current = { x: e.clientX, y: e.clientY });
  const onMove = (e: React.PointerEvent) => {
    if (!touch.current) return;
    const dx = e.clientX - touch.current.x;
    const dy = e.clientY - touch.current.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'D' : 'U');
    touch.current = { x: e.clientX, y: e.clientY };
  };

  const pad = (d: Dir, icon: string, label: string, cls: string) => (
    <Button key={d} aria-label={label} icon={icon} size="md" variant="soft" color="neutral" className={cls} onPointerDown={(e: React.PointerEvent) => (e.preventDefault(), steer(d))} />
  );

  return (
    <MiniPage
      code="ular"
      title="Ular Rakus"
      stats={[
        { label: 'Skor', value: score },
        { label: 'Terbaik', value: best, icon: 'trophy' },
        { label: 'Panjang', value: len },
      ]}
      tools={
        status === 'bermain' || status === 'jeda' ? (
          <Button size="xs" variant="soft" icon={status === 'jeda' ? 'play' : 'pause'} onClick={() => setStatus(status === 'jeda' ? 'bermain' : 'jeda')}>
            {status === 'jeda' ? 'Lanjut' : 'Jeda'}
          </Button>
        ) : null
      }
    >
      <AutoBanner on={auto} />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Dinding" value={wrap ? 1 : 0} disabled={status === 'bermain' || status === 'jeda'} onChange={(v) => setWrap(v === 1)} options={[[0, '🧱 Dinding mematikan'], [1, '🌀 Tembus dinding']]} />
        <span className="text-xs text-muted">🍎 = +10 · ⭐ bonus = +50 (muncul tiap 5 makanan, hilang 5 detik)</span>
      </div>
      <div className="relative mx-auto w-full max-w-[min(100%,520px)]">
        <canvas ref={ref} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (touch.current = null)} className="block aspect-square w-full touch-none select-none rounded-xl ring-1 ring-default" aria-label={`Papan ular. Skor ${score}`} role="img" />
        {status === 'menu' && (
          <Overlay title="Ular Rakus" emoji="🐍" actions={<Button icon="play" onClick={start}>Mulai</Button>}>
            Arahkan ular dengan panah / WASD atau usap layar. Makan 🍎 untuk tumbuh. Jangan tabrak {wrap ? 'badan sendiri' : 'dinding atau badan sendiri'}! Spasi = jeda.
          </Overlay>
        )}
        {status === 'jeda' && <Overlay title="Jeda" emoji="⏸️" actions={<Button icon="play" onClick={() => setStatus('bermain')}>Lanjut</Button>}>Tekan spasi atau tombol Lanjut.</Overlay>}
        {status === 'selesai' && (
          <Overlay title={won ? 'Papan penuh — kamu menang!' : 'Ular menabrak!'} emoji={won ? '🏆' : '💥'} actions={<Button icon="refresh-cw" onClick={start}>Main lagi</Button>}>
            Skor <b>{score}</b> · Terbaik <b>{best}</b>
            {record && ' · 🎉 Rekor baru!'}
            {assisted && <div>Bot sempat bermain — skor tidak dicatat.</div>}
          </Overlay>
        )}
      </div>
      <div className={cx('mx-auto grid w-44 grid-cols-3 gap-1 sm:hidden', status !== 'bermain' && 'opacity-50')}>
        <span />
        {pad('U', 'chevron-up', 'Atas', '')}
        <span />
        {pad('L', 'chevron-left', 'Kiri', '')}
        <span />
        {pad('R', 'chevron-right', 'Kanan', '')}
        <span />
        {pad('D', 'chevron-down', 'Bawah', '')}
        <span />
      </div>
    </MiniPage>
  );
}

function draw(g: CanvasRenderingContext2D | null, s: Snake, status: Status) {
  if (!g) return;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    g.fillStyle = (x + y) % 2 ? '#a7d48b' : '#b5dc97';
    g.fillRect(x * C, y * C, C, C);
  }
  const at = (c: number) => [(c % N) * C, Math.floor(c / N) * C] as const;
  if (s.food >= 0) {
    const [x, y] = at(s.food);
    g.fillStyle = '#dc2626';
    g.beginPath();
    g.arc(x + C / 2, y + C / 2 + 1, C * 0.38, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#15803d';
    g.fillRect(x + C / 2, y + 2, 4, 4);
  }
  if (s.bonus) {
    const [x, y] = at(s.bonus.cell);
    g.fillStyle = '#facc15';
    g.strokeStyle = '#a16207';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? C * 0.2 : C * 0.48;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      g.lineTo(x + C / 2 + r * Math.cos(a), y + C / 2 + r * Math.sin(a));
    }
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = '#a16207';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x + C / 2, y + C / 2, C * 0.62, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * s.bonus.ms) / CONFIG.bonusMs);
    g.stroke();
    g.lineWidth = 1;
  }
  s.body.forEach((c, i) => {
    const [x, y] = at(c);
    g.fillStyle = i === 0 ? '#1e3a8a' : i % 2 ? '#2563eb' : '#3b82f6';
    g.beginPath();
    g.roundRect(x + 1, y + 1, C - 2, C - 2, i === 0 ? 7 : 4);
    g.fill();
  });
  const [hx, hy] = at(s.body[0]);
  const [dx, dy] = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] }[s.dir];
  g.fillStyle = s.dead ? '#ef4444' : '#fff';
  for (const k of [-1, 1]) {
    g.beginPath();
    g.arc(hx + C / 2 + dx * 4 + dy * k * 4, hy + C / 2 + dy * 4 + dx * k * 4, 2.6, 0, Math.PI * 2);
    g.fill();
  }
  if (status === 'jeda') {
    g.fillStyle = 'rgba(0,0,0,.15)';
    g.fillRect(0, 0, N * C, N * C);
  }
}
