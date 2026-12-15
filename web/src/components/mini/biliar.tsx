'use client';
// ================================================================
// biliar.tsx — Biliar 8: lawan komputer 5 tingkat atau 2 pemain satu perangkat. Bidik dengan mouse / geser jari,
// atur tenaga (tarik mouse ke belakang atau geser slider), lepas / tombol Pukul. Logika & aturan: logic/biliar.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { AutoBanner, canvasPoint, LEVEL_NAMES, MiniPage, Overlay, Segmented, sfx, submitScore, useCanvas, useIdle, useLoop, useSaved, type Level } from './kit';
import { aimHit, botPlace, botShot, breakDecision, canPlace, CONFIG, groupOf, HEAD_X, judge, moving, newEvents, newPool, onEight, ownLeft, physics, POCKET_NAMES, POCKETS, strike, type Ball, type Events, type Pool } from './logic/biliar';

const { L, W, r: BR } = CONFIG;
const M = 30; // bingkai
const CW = L + M * 2;
const CH = W + M * 2;
const BALL_COLORS = ['#f8fafc', '#facc15', '#2563eb', '#dc2626', '#7c3aed', '#f97316', '#16a34a', '#7f1d1d', '#111827'];
const colorOf = (id: number) => BALL_COLORS[id > 8 ? id - 8 : id];

interface Shooting {
  balls: Ball[];
  ev: Events;
  pre: Pool;
  called: number | null;
}

export default function Biliar() {
  const [mode, setMode] = useSaved<'cpu' | 'duo'>('biliar.mode', 'cpu');
  const [level, setLevel] = useSaved<Level>('biliar.level', 2);
  const [stats, setStats] = useSaved('biliar.stats', { menang: 0, kalah: 0 });
  const [pool, setPool] = useState<Pool>(() => newPool());
  const [started, setStarted] = useState(false);
  const [power, setPower] = useState(0.6);
  const [called, setCalled] = useState<number | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const [assisted, setAssisted] = useState(false);
  const [shooting, setShooting] = useState(false);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const shot = useRef<Shooting | null>(null);
  const angle = useRef(0);
  const pull = useRef<{ x: number; y: number } | null>(null);
  const { ref, ctx } = useCanvas(CW, CH);
  const cpuTurn = mode === 'cpu' && pool.turn === 1;
  const idle = started && !shooting && pool.winner === null && !pool.breakChoice;
  const humanTurn = idle && !cpuTurn;
  const auto = useIdle(humanTurn);
  const names = mode === 'cpu' ? ['Kamu', `Komputer (${LEVEL_NAMES[level - 1][1]})`] : ['Pemain 1', 'Pemain 2'];
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));

  const start = () => {
    setPool(newPool(0));
    setStarted(true);
    setLog(['Break: letakkan bola putih di belakang garis kepala (garis putus-putus), lalu pukul ke susunan bola.']);
    setCalled(null);
    setAssisted(false);
    setDeadline(Date.now() + CONFIG.aimSecs * 1000);
  };
  const after = (next: Pool) => {
    setPool(next);
    setCalled(null);
    setLog((l) => [...next.msg, ...l].slice(0, 8));
    setDeadline(Date.now() + CONFIG.aimSecs * 1000);
    if (next.winner !== null) {
      const w = next.winner;
      sfx(w === 0 || mode === 'duo' ? 990 : 180, 0.5, 'triangle', 0.05);
      if (mode === 'cpu' && !assisted) {
        setStats((s) => (w === 0 ? { ...s, menang: s.menang + 1 } : { ...s, kalah: s.kalah + 1 }));
        if (w === 0) void submitScore('biliar', level * 1000 + ownLeft(next, 1) * 50, { level });
      }
    }
  };
  const shoot = (a: number, pw: number, call: number | null) => {
    if (shooting || pool.inHand) return;
    if (onEight(pool) && call === null) return setLog((l) => ['Pilih dulu lubang tujuan bola 8 (klik salah satu lubang).', ...l]);
    const balls = pool.balls.map((b) => ({ ...b }));
    strike(balls, a, pw);
    shot.current = { balls, ev: newEvents(), pre: pool, called: call };
    setShooting(true);
    sfx(300 + pw * 400, 0.06, 'square', 0.04);
  };

  useLoop(
    shooting,
    (dt) => {
      const s = shot.current;
      if (!s) return;
      const before = s.ev.pocketed.length;
      physics(s.balls, dt, s.ev);
      if (s.ev.pocketed.length > before) sfx(220, 0.1, 'triangle', 0.04);
      if (!moving(s.balls)) {
        // giliran dievaluasi setelah semua bola berhenti
        shot.current = null;
        setShooting(false);
        after(judge(s.pre, s.balls, s.ev, s.called));
      }
    },
    () => draw(ctx.current, shot.current?.balls ?? pool.balls, pool, humanTurn && !pool.inHand ? angle.current : null, ghost, called, pull.current ? power : 0),
  );

  // jam membidik 30 detik
  useEffect(() => {
    if (!idle) return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() > deadline && deadline) {
        setDeadline(0);
        after(judge(pool, pool.balls, newEvents(), null, true));
      }
    }, 250);
    return () => clearInterval(t);
  });

  // komputer (atau bot pengganti saat pemain diam 5 menit)
  useEffect(() => {
    if (!idle || !(cpuTurn || auto)) return;
    const lv = cpuTurn ? level : 3;
    const t = setTimeout(() => {
      if (auto) setAssisted(true);
      if (pool.breakChoice) return;
      if (pool.inHand) {
        const at = botPlace(pool);
        const balls = pool.balls.map((b) => (b.id === 0 ? { ...b, x: at.x, y: at.y, in: false } : b));
        setPool({ ...pool, balls, inHand: null });
        return;
      }
      const s = botShot(pool, lv);
      angle.current = s.angle;
      setCalled(s.called);
      setTimeout(() => shoot(s.angle, s.power, s.called), 700);
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idle, cpuTurn, auto, pool]);
  // komputer memilih setelah break tidak sah lawan: lanjut dari posisi meja
  useEffect(() => {
    if (pool.breakChoice && cpuTurn) {
      const t = setTimeout(() => after(breakDecision(pool, false)), 900);
      return () => clearTimeout(t);
    }
  });  

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = canvasPoint(e.currentTarget, e, CW, CH);
    return { x: p.x - M, y: p.y - M };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!humanTurn) return;
    const p = point(e);
    if (pool.inHand) return setGhost(p);
    if (pull.current) {
      setPower(Math.min(1, Math.hypot(p.x - pull.current.x, p.y - pull.current.y) / 220));
      return;
    }
    const cue = pool.balls[0];
    angle.current = Math.atan2(p.y - cue.y, p.x - cue.x);
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!humanTurn) return;
    const p = point(e);
    if (pool.inHand) {
      if (canPlace(pool, p.x, p.y)) {
        setPool({ ...pool, balls: pool.balls.map((b) => (b.id === 0 ? { ...b, x: p.x, y: p.y, in: false } : b)), inHand: null });
        setGhost(null);
      } else setLog((l) => [pool.inHand === 'kepala' ? 'Bola putih harus di belakang garis kepala dan tidak menindih bola lain.' : 'Tidak bisa diletakkan di situ (menindih bola lain).', ...l]);
      return;
    }
    const pk = POCKETS.findIndex((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 32 ** 2);
    if (onEight(pool) && pk >= 0) return setCalled(pk);
    if (e.pointerType === 'mouse') {
      pull.current = p; // tarik tongkat ke belakang
      setPower(0);
    } else onMove(e);
  };
  const onUp = () => {
    if (!pull.current) return;
    pull.current = null;
    if (power >= 0.03) shoot(angle.current, power, called);
  };

  const me = pool.turn;
  const ballsOf = (w: 0 | 1) => {
    const g = pool.groups[w];
    return g ? pool.balls.filter((b) => b.id !== 0 && b.id !== 8 && groupOf(b.id) === g) : [];
  };

  return (
    <MiniPage
      code="biliar"
      title="Biliar 8"
      wide
      stats={[
        { label: 'Giliran', value: started ? names[me] : '—' },
        { label: 'Waktu bidik', value: idle ? `${left} dtk` : '—', icon: 'timer' },
        ...(mode === 'cpu' ? [{ label: 'Menang/Kalah', value: `${stats.menang}/${stats.kalah}` }] : []),
      ]}
    >
      <AutoBanner on={auto} />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Mode" value={mode} disabled={started && pool.winner === null} onChange={setMode} options={[['cpu', 'Lawan komputer'], ['duo', '2 pemain']]} />
        {mode === 'cpu' && <Segmented label="Tingkat komputer" value={level} disabled={started && pool.winner === null} onChange={setLevel} options={LEVEL_NAMES} />}
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="relative">
          <canvas ref={ref} onPointerMove={onMove} onPointerDown={onDown} onPointerUp={onUp} onPointerLeave={() => (pull.current = null)} className="block w-full touch-none select-none rounded-2xl shadow-xl" style={{ aspectRatio: `${CW} / ${CH}` }} role="img" aria-label="Meja biliar" />
          {!started && (
            <Overlay title="Biliar 8" emoji="🎱" actions={<Button icon="play" onClick={start}>Mulai</Button>}>
              Masukkan ketujuh bola kelompokmu (solid 1–7 atau belang 9–15), lalu bola 8 ke lubang yang kamu pilih. Kelompok ditentukan oleh bola pertama yang masuk setelah break.
            </Overlay>
          )}
          {pool.breakChoice && !cpuTurn && (
            <Overlay title="Break tidak sah" emoji="⚠️" actions={<><Button onClick={() => after(breakDecision(pool, false))}>Lanjut dari posisi ini</Button><Button variant="soft" onClick={() => after(breakDecision(pool, true))}>Susun ulang, saya break</Button></>}>
              {names[me]} memilih.
            </Overlay>
          )}
          {pool.winner !== null && (
            <Overlay title={`${names[pool.winner]} menang!`} emoji={mode === 'cpu' && pool.winner === 1 ? '🤖' : '🏆'} actions={<Button icon="refresh-cw" onClick={start}>Main lagi</Button>}>
              {log[0]}
              {assisted && <div>Bot sempat menggantikanmu — hasil tidak dicatat.</div>}
            </Overlay>
          )}
        </div>

        <aside className="flex flex-col gap-2 text-sm">
          {([0, 1] as const).map((w) => (
            <div key={w} className={cx('rounded-xl p-2.5 ring-1', w === me && started ? 'bg-primary/10 ring-primary' : 'bg-elevated ring-default')}>
              <div className="flex items-center gap-2 font-semibold">
                {w === me && started && <span aria-label="giliran">▶</span>}
                {names[w]}
                <span className="ms-auto text-xs font-normal text-muted">{pool.groups[w] ? `${pool.groups[w]} · sisa ${ownLeft(pool, w)}` : 'meja terbuka'}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {ballsOf(w).map((b) => (
                  <span key={b.id} title={`Bola ${b.id}`} className={cx('flex size-5 items-center justify-center rounded-full text-[0.6rem] font-bold ring-1 ring-black/20', b.in && 'opacity-25 line-through')} style={{ background: b.id > 8 ? `linear-gradient(#fff 28%, ${colorOf(b.id)} 28% 72%, #fff 72%)` : colorOf(b.id), color: b.id > 8 ? '#111' : '#fff' }}>
                    {b.id}
                  </span>
                ))}
                {onEight(pool, w) && <span className="rounded bg-black px-1.5 text-[0.65rem] font-bold text-white">incar bola 8</span>}
              </div>
            </div>
          ))}
          {humanTurn && (
            <div className="rounded-xl bg-elevated p-2.5 ring-1 ring-default">
              {pool.inHand ? (
                <p className="font-semibold text-primary">✋ Klik di meja untuk meletakkan bola putih {pool.inHand === 'kepala' ? '(di belakang garis kepala)' : '(di mana saja)'}.</p>
              ) : (
                <>
                  {onEight(pool) && <p className={cx('mb-1 font-semibold', called === null ? 'text-error' : 'text-success')}>{called === null ? '🎯 Pilih lubang untuk bola 8 (klik lubang).' : `Lubang dipilih: ${POCKET_NAMES[called]}`}</p>}
                  <label className="flex items-center gap-2 text-xs">
                    Tenaga
                    <input type="range" min={3} max={100} value={Math.round(power * 100)} onChange={(e) => setPower(Number(e.target.value) / 100)} className="flex-1" aria-label="Tenaga pukulan" />
                    <b className="w-9 text-end tabular-nums">{Math.round(power * 100)}%</b>
                  </label>
                  <Button className="mt-2 w-full" icon="zap" onClick={() => shoot(angle.current, power, called)}>
                    Pukul
                  </Button>
                  <p className="mt-1 text-[0.7rem] text-muted">Mouse: arahkan untuk membidik, tekan & tarik menjauh untuk tenaga, lepas untuk memukul. HP: geser di meja untuk membidik.</p>
                </>
              )}
            </div>
          )}
          <ol className="flex max-h-56 flex-col gap-1 overflow-auto text-xs" aria-live="polite">
            {log.map((m, i) => (
              <li key={i} className={cx('rounded-lg px-2 py-1', i === 0 ? 'bg-warning/15 font-semibold text-highlighted' : 'text-muted')}>
                {m}
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </MiniPage>
  );
}

function drawBall(g: CanvasRenderingContext2D, b: Ball) {
  const x = b.x + M;
  const y = b.y + M;
  g.save();
  g.beginPath();
  g.arc(x, y, BR, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = b.id > 8 ? '#f8fafc' : colorOf(b.id);
  g.fillRect(x - BR, y - BR, BR * 2, BR * 2);
  if (b.id > 8) {
    g.fillStyle = colorOf(b.id);
    g.fillRect(x - BR, y - BR * 0.55, BR * 2, BR * 1.1); // belang
  }
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,.35)';
  g.beginPath();
  g.arc(x, y, BR, 0, Math.PI * 2);
  g.stroke();
  if (b.id) {
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(x, y, BR * 0.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111';
    g.font = `bold ${BR * 0.75}px system-ui`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(b.id), x, y + 0.5);
  }
}

function draw(g: CanvasRenderingContext2D | null, balls: Ball[], pool: Pool, angle: number | null, ghost: { x: number; y: number } | null, called: number | null, pulling: number) {
  if (!g) return;
  g.fillStyle = '#7c2d12';
  g.beginPath();
  g.roundRect(0, 0, CW, CH, 22);
  g.fill();
  g.fillStyle = '#15803d';
  g.fillRect(M, M, L, W);
  // garis kepala & titik kaki
  g.strokeStyle = 'rgba(255,255,255,.35)';
  g.setLineDash([6, 6]);
  g.beginPath();
  g.moveTo(M + HEAD_X, M);
  g.lineTo(M + HEAD_X, M + W);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(255,255,255,.5)';
  g.beginPath();
  g.arc(M + (L * 3) / 4, M + W / 2, 3, 0, Math.PI * 2);
  g.fill();
  POCKETS.forEach((p, i) => {
    g.fillStyle = '#0a0a0a';
    g.beginPath();
    g.arc(M + p.x, M + p.y, p.cap - 4, 0, Math.PI * 2);
    g.fill();
    if (onEight(pool) && angle !== null) {
      g.strokeStyle = called === i ? '#facc15' : 'rgba(250,204,21,.45)';
      g.lineWidth = called === i ? 4 : 2;
      g.beginPath();
      g.arc(M + p.x, M + p.y, p.cap + 2, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1;
    }
  });
  for (const b of balls) if (!b.in) drawBall(g, b);
  // bola putih di tangan
  if (pool.inHand && ghost) {
    g.globalAlpha = canPlace(pool, ghost.x, ghost.y) ? 0.8 : 0.3;
    drawBall(g, { ...balls[0], x: ghost.x, y: ghost.y, in: false });
    g.globalAlpha = 1;
  }
  // garis bidik sampai bola pertama + arah pantulan pendek
  if (angle !== null && !balls[0].in) {
    const cue = balls[0];
    const hit = aimHit(balls, angle);
    g.strokeStyle = 'rgba(255,255,255,.8)';
    g.setLineDash([5, 5]);
    g.beginPath();
    g.moveTo(M + cue.x, M + cue.y);
    g.lineTo(M + hit.x, M + hit.y);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.arc(M + hit.x, M + hit.y, BR, 0, Math.PI * 2);
    g.stroke();
    if (hit.ball) {
      const nx = hit.ball.x - hit.x;
      const ny = hit.ball.y - hit.y;
      const d = Math.hypot(nx, ny) || 1;
      g.strokeStyle = '#facc15';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(M + hit.ball.x, M + hit.ball.y);
      g.lineTo(M + hit.ball.x + (nx / d) * 60, M + hit.ball.y + (ny / d) * 60);
      g.stroke();
      // bola putih membelok tegak lurus
      const tx = Math.cos(angle) - (nx / d) * ((Math.cos(angle) * nx + Math.sin(angle) * ny) / d);
      const ty = Math.sin(angle) - (ny / d) * ((Math.cos(angle) * nx + Math.sin(angle) * ny) / d);
      const tl = Math.hypot(tx, ty);
      if (tl > 0.05) {
        g.strokeStyle = 'rgba(255,255,255,.5)';
        g.beginPath();
        g.moveTo(M + hit.x, M + hit.y);
        g.lineTo(M + hit.x + (tx / tl) * 40, M + hit.y + (ty / tl) * 40);
        g.stroke();
      }
      g.lineWidth = 1;
    }
    // tongkat
    const back = 14 + pulling * 70;
    g.strokeStyle = '#d6a25b';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(M + cue.x - Math.cos(angle) * back, M + cue.y - Math.sin(angle) * back);
    g.lineTo(M + cue.x - Math.cos(angle) * (back + 260), M + cue.y - Math.sin(angle) * (back + 260));
    g.stroke();
    g.lineWidth = 1;
    g.lineCap = 'butt';
  }
}
