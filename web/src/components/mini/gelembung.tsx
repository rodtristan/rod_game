'use client';
// ================================================================
// gelembung.tsx — Tembak Gelembung: bidik (garis bidik + satu pantulan = lintasan sebenarnya), klik / lepas untuk
// menembak, tukar gelembung sekarang & berikutnya. Logika: logic/gelembung.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { AutoBanner, canvasPoint, MiniPage, Overlay, sfx, submitScore, useCanvas, useIdle, useLoop, usePauseOnHide, useSaved, type Status } from './kit';
import { botAngle, clampAngle, colorsLeft, CONFIG, H, newGrid, PALETTE, place, pos, R, ROW_H, SHOOTER, trace, W, type Cell, type Grid } from './logic/gelembung';

const MARKS = ['●', '■', '▲', '◆', '★']; // bentuk berbeda per warna
interface Flying {
  path: { x: number; y: number }[];
  seg: number;
  x: number;
  y: number;
  color: number;
  cell: Cell;
}
interface Fx {
  x: number;
  y: number;
  color: number;
  t: number;
  fall: boolean;
}
const pick = (g: Grid) => {
  const c = colorsLeft(g);
  return c.length ? c[Math.floor(Math.random() * c.length)] : 0;
};

export default function TembakGelembung() {
  const [best, setBest] = useSaved('gelembung.best', 0);
  const [status, setStatus] = useState<Status>('menu');
  const [score, setScore] = useState(0);
  const [misses, setMisses] = useState(0);
  const [won, setWon] = useState(false);
  const [record, setRecord] = useState(false);
  const [assisted, setAssisted] = useState(false);
  const [queue, setQueue] = useState<[number, number]>([0, 1]);
  const grid = useRef<Grid>(newGrid());
  const angle = useRef(Math.PI / 2);
  const flying = useRef<Flying | null>(null);
  const fx = useRef<Fx[]>([]);
  const missRef = useRef(0);
  const scoreRef = useRef(0);
  const [aiming, setAiming] = useState(false);
  const { ref, ctx } = useCanvas(W, H);
  const auto = useIdle(status === 'bermain' && !aiming);
  usePauseOnHide(() => status === 'bermain' && setStatus('jeda'));

  const start = () => {
    grid.current = newGrid();
    flying.current = null;
    fx.current = [];
    missRef.current = 0;
    scoreRef.current = 0;
    setScore(0);
    setMisses(0);
    setRecord(false);
    setAssisted(false);
    setQueue([pick(grid.current), pick(grid.current)]);
    setStatus('bermain');
  };
  const shoot = (byBot = false) => {
    if (status !== 'bermain' || flying.current) return;
    if (byBot) {
      setAssisted(true);
      angle.current = botAngle(grid.current, queue[0]);
    }
    const t = trace(grid.current, angle.current);
    flying.current = { path: t.path, seg: 1, x: t.path[0].x, y: t.path[0].y, color: queue[0], cell: t.cell };
    sfx(520, 0.05, 'triangle', 0.03);
  };
  const land = (f: Flying) => {
    const res = place(grid.current, f.cell, f.color, missRef.current);
    const now = performance.now();
    for (const c of res.popped) fx.current.push({ ...pos(grid.current, c.r, c.c), color: grid.current[c.r]?.cells[c.c] ?? f.color, t: now, fall: false });
    for (const c of res.dropped) fx.current.push({ ...pos(grid.current, c.r, c.c), color: grid.current[c.r]?.cells[c.c] ?? 0, t: now, fall: true });
    grid.current = res.grid;
    missRef.current = res.misses;
    scoreRef.current += res.points;
    setMisses(res.misses);
    setScore(scoreRef.current);
    if (res.popped.length) sfx(700 + res.popped.length * 30, 0.12, 'triangle', 0.04);
    if (res.rowAdded) sfx(220, 0.2, 'square', 0.03);
    // gelembung baru hanya dari warna yang masih ada
    setQueue((q) => {
      const left = colorsLeft(res.grid);
      const nx = left.includes(q[1]) ? q[1] : pick(res.grid);
      return [nx, pick(res.grid)];
    });
    if (res.won || res.lost) {
      setWon(res.won);
      setStatus('selesai');
      sfx(res.won ? 990 : 160, 0.4, res.won ? 'triangle' : 'sawtooth', 0.05);
      if (!assisted) {
        if (scoreRef.current > best) {
          setBest(scoreRef.current);
          setRecord(true);
        }
        void submitScore('gelembung', scoreRef.current, { menang: res.won });
      }
    }
  };

  useLoop(
    status === 'bermain',
    (dt) => {
      const f = flying.current;
      if (!f) return;
      let move = CONFIG.speed * dt;
      while (move > 0 && f.seg < f.path.length) {
        const p = f.path[f.seg];
        const d = Math.hypot(p.x - f.x, p.y - f.y);
        if (d <= move) {
          [f.x, f.y] = [p.x, p.y];
          f.seg++;
          move -= d;
        } else {
          f.x += ((p.x - f.x) / d) * move;
          f.y += ((p.y - f.y) / d) * move;
          move = 0;
        }
      }
      if (f.seg >= f.path.length) {
        flying.current = null;
        land(f);
      }
    },
    () => draw(ctx.current, grid.current, angle.current, flying.current, fx.current, queue, status === 'bermain' && !flying.current, missRef.current),
  );

  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => shoot(true), 1200);
    return () => clearTimeout(t);
  });  

  const aim = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = canvasPoint(e.currentTarget, e, W, H);
    angle.current = clampAngle(Math.atan2(SHOOTER.y - p.y, p.x - SHOOTER.x)); // minimal 10° dari mendatar
  };

  return (
    <MiniPage
      code="gelembung"
      title="Tembak Gelembung"
      stats={[
        { label: 'Skor', value: score },
        { label: 'Meleset', value: `${misses}/${CONFIG.missesForRow}` },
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
      <AutoBanner on={auto} />
      <div className="relative mx-auto w-full max-w-[440px]">
        <canvas
          ref={ref}
          onPointerMove={aim}
          onPointerDown={(e) => (aim(e), setAiming(true))}
          onPointerUp={(e) => {
            aim(e);
            setAiming(false);
            shoot();
          }}
          className="block w-full touch-none select-none rounded-xl ring-1 ring-default"
          style={{ aspectRatio: `${W} / ${H}` }}
          role="img"
          aria-label={`Papan gelembung. Skor ${score}. Gelembung sekarang ${MARKS[queue[0]]}, berikutnya ${MARKS[queue[1]]}`}
        />
        {status === 'menu' && (
          <Overlay title="Tembak Gelembung" emoji="🫧" actions={<Button icon="play" onClick={start}>Mulai</Button>}>
            Arahkan lalu klik (atau geser lalu lepas) untuk menembak. 3+ gelembung sewarna yang bersentuhan pecah; yang tak lagi tergantung ikut jatuh. Tiap 5 tembakan meleset, baris baru turun. Jangan sampai melewati garis merah!
          </Overlay>
        )}
        {status === 'jeda' && <Overlay title="Jeda" emoji="⏸️" actions={<Button icon="play" onClick={() => setStatus('bermain')}>Lanjut</Button>} />}
        {status === 'selesai' && (
          <Overlay title={won ? 'Papan bersih!' : 'Gelembung melewati garis!'} emoji={won ? '🏆' : '💥'} actions={<Button icon="refresh-cw" onClick={start}>Main lagi</Button>}>
            Skor <b>{score}</b>
            {won && ' (termasuk bonus 1.000)'} · Terbaik <b>{best}</b>
            {record && ' · 🎉 Rekor baru!'}
            {assisted && <div>Bot sempat menembak — tidak dicatat.</div>}
          </Overlay>
        )}
      </div>
      <div className="flex items-center justify-center gap-3 text-sm">
        <Button size="sm" variant="soft" icon="repeat" disabled={status !== 'bermain'} onClick={() => setQueue(([a, b]) => [b, a])}>
          Tukar gelembung
        </Button>
        <span className="text-xs text-muted">Pecah = 10 · jatuh = 20 · papan bersih = +1.000</span>
      </div>
    </MiniPage>
  );
}

function bubble(g: CanvasRenderingContext2D, x: number, y: number, color: number, r = R - 1) {
  g.fillStyle = PALETTE[color];
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)';
  g.beginPath();
  g.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,.45)';
  g.font = `bold ${Math.round(r * 0.9)}px system-ui`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(MARKS[color], x, y + 1);
}

function draw(g: CanvasRenderingContext2D | null, grid: Grid, angle: number, f: Flying | null, fx: Fx[], queue: [number, number], showAim: boolean, misses: number) {
  if (!g) return;
  g.fillStyle = '#0f172a';
  g.fillRect(0, 0, W, H);
  // garis batas (baris ke-13)
  const ly = R + CONFIG.limitRow * ROW_H - R;
  g.strokeStyle = '#ef4444';
  g.setLineDash([6, 6]);
  g.beginPath();
  g.moveTo(0, ly);
  g.lineTo(W, ly);
  g.stroke();
  g.setLineDash([]);
  grid.forEach((row, r) =>
    row.cells.forEach((c, k) => {
      if (c === null) return;
      const p = pos(grid, r, k);
      bubble(g, p.x, p.y, c);
    }),
  );
  // efek pecah / jatuh
  const now = performance.now();
  for (let i = fx.length - 1; i >= 0; i--) {
    const e = fx[i];
    const t = (now - e.t) / 1000;
    if (t > 0.6) {
      fx.splice(i, 1);
      continue;
    }
    g.globalAlpha = 1 - t / 0.6;
    if (e.fall) bubble(g, e.x, e.y + 900 * t * t, e.color);
    else bubble(g, e.x, e.y, e.color, (R - 1) * (1 + t));
    g.globalAlpha = 1;
  }
  // garis bidik: lintasan sebenarnya sampai pantulan pertama + sedikit setelahnya
  if (showAim) {
    const { path } = trace(grid, angle);
    g.strokeStyle = 'rgba(255,255,255,.7)';
    g.setLineDash([4, 8]);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(path[0].x, path[0].y);
    const lim = Math.min(path.length, 3);
    for (let i = 1; i < lim; i++) g.lineTo(path[i].x, path[i].y);
    g.stroke();
    g.setLineDash([]);
    g.lineWidth = 1;
    const end = path[lim - 1];
    g.strokeStyle = PALETTE[queue[0]];
    g.beginPath();
    g.arc(end.x, end.y, R - 2, 0, Math.PI * 2);
    g.stroke();
  }
  if (f) bubble(g, f.x, f.y, f.color);
  // penembak
  g.fillStyle = '#334155';
  g.beginPath();
  g.arc(SHOOTER.x, SHOOTER.y + 10, 30, Math.PI, 0);
  g.fill();
  if (!f) bubble(g, SHOOTER.x, SHOOTER.y, queue[0]);
  g.fillStyle = '#cbd5e1';
  g.font = '11px system-ui';
  g.textAlign = 'left';
  g.fillText('Berikutnya', 14, H - 44);
  bubble(g, 40, H - 22, queue[1], R - 4);
  g.textAlign = 'right';
  g.fillText(`Meleset ${misses}/${CONFIG.missesForRow}`, W - 12, H - 22);
}
