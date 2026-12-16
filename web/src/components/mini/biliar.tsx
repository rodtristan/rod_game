'use client';
// ================================================================
// biliar.tsx — Biliar 8: lawan komputer 5 tingkat atau 2 pemain satu perangkat. Bidik dengan mouse / geser jari,
// atur tenaga (tarik mouse ke belakang atau geser slider), lepas / tombol Pukul. Logika & aturan: logic/biliar.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { AutoBanner, canvasPoint, LEVEL_NAMES, MiniPage, Overlay, Segmented, sfx, submitScore, useCanvas, useIdle, useLoop, useNoScrollKeys, useSaved, type Level } from './kit';
import { aimHit, botPlace, botShot, breakDecision, canPlace, CM, CONFIG, CUSHIONS, groupOf, HEAD_X, J, judge, moving, newEvents, newPool, onEight, ownLeft, physics, POCKET_NAMES, POCKETS, SM, strike, type Ball, type Events, type Pool, type Spin } from './logic/biliar';

const { L, W, r: BR } = CONFIG;
const M = 36; // bingkai kayu + bantalan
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
  const [spin, setSpin] = useState<Spin>({ x: 0, y: 0 });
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
  const shoot = (a: number, pw: number, call: number | null, sp: Spin = spin) => {
    if (shooting || pool.inHand) return;
    if (onEight(pool) && call === null) return setLog((l) => ['Pilih dulu lubang tujuan bola 8 (klik salah satu lubang).', ...l]);
    const balls = pool.balls.map((b) => ({ ...b }));
    strike(balls, a, pw, sp);
    setSpin({ x: 0, y: 0 });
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
    () => draw(ctx.current, shot.current?.balls ?? pool.balls, pool, humanTurn && !pool.inHand ? angle.current : null, ghost, called, pull.current ? power : 0, spin),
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
      setTimeout(() => shoot(s.angle, s.power, s.called, s.spin), 700);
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

  // keyboard: ←/→ bidik halus (Shift = kasar), ↑/↓ tenaga, Spasi pukul
  useNoScrollKeys(humanTurn);
  useEffect(() => {
    if (!humanTurn || pool.inHand) return;
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      const step = ((e.shiftKey ? 1 : 0.1) * Math.PI) / 180;
      if (e.key === 'ArrowLeft') angle.current -= step;
      else if (e.key === 'ArrowRight') angle.current += step;
      else if (e.key === 'ArrowUp') setPower((p) => Math.min(1, p + 0.05));
      else if (e.key === 'ArrowDown') setPower((p) => Math.max(0.03, p - 0.05));
      else if (e.key === ' ' && !e.repeat) shoot(angle.current, power, called);
      else if ('wasd'.includes(e.key.toLowerCase()) && e.key.length === 1) {
        const [ddx, ddy] = { w: [0, 0.1], s: [0, -0.1], a: [-0.1, 0], d: [0.1, 0] }[e.key.toLowerCase() as 'w']!;
        setSpin((p) => {
          const n = { x: p.x + ddx, y: p.y + ddy };
          const m = Math.hypot(n.x, n.y);
          return m > CONFIG.maxTip ? { x: (n.x * CONFIG.maxTip) / m, y: (n.y * CONFIG.maxTip) / m } : n;
        });
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
  const nudge = (deg: number) => (angle.current += (deg * Math.PI) / 180);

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
                  <div className="mt-2 flex items-center gap-1" role="group" aria-label="Bidik halus">
                    <span className="me-auto text-xs">Bidik halus</span>
                    {[-1, -0.1, 0.1, 1].map((d) => (
                      <Button key={d} size="xs" variant="soft" color="neutral" onClick={() => nudge(d)} aria-label={`Putar bidikan ${d > 0 ? 'kanan' : 'kiri'} ${Math.abs(d)} derajat`}>
                        {d < 0 ? (d === -1 ? '«' : '‹') : d === 1 ? '»' : '›'}
                      </Button>
                    ))}
                  </div>
                  <SpinPicker spin={spin} onChange={setSpin} />
                  <Button className="mt-2 w-full" icon="zap" onClick={() => shoot(angle.current, power, called)}>
                    Pukul
                  </Button>
                  <p className="mt-1 text-[0.7rem] text-muted">Mouse: arahkan untuk membidik, tekan & tarik menjauh untuk tenaga, lepas untuk memukul. HP: geser di meja untuk membidik. Keyboard: ←/→ bidik (Shift = cepat), ↑/↓ tenaga, Spasi pukul.</p>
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

const spinName = (s: Spin) => {
  const v = s.y > 0.05 ? 'atas (follow)' : s.y < -0.05 ? 'bawah (draw)' : '';
  const h = s.x > 0.05 ? 'kanan' : s.x < -0.05 ? 'kiri' : '';
  return [v, h].filter(Boolean).join(' + ') || 'tengah';
};

/** Pemilih titik pukul pada bola putih: tepi lingkaran = efek maksimum. */
function SpinPicker({ spin, onChange }: { spin: Spin; onChange: (s: Spin) => void }) {
  const R = 0.82;
  const set = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.type === 'pointermove' && !e.buttons) return;
    const b = e.currentTarget.getBoundingClientRect();
    let x = ((e.clientX - b.left) / b.width) * 2 - 1;
    let y = 1 - ((e.clientY - b.top) / b.height) * 2;
    const m = Math.hypot(x, y);
    if (m > R) [x, y] = [(x * R) / m, (y * R) / m];
    onChange({ x: (x / R) * CONFIG.maxTip, y: (y / R) * CONFIG.maxTip });
  };
  const px = (spin.x / CONFIG.maxTip) * R;
  const py = (spin.y / CONFIG.maxTip) * R;
  return (
    <div className="mt-2 flex items-center gap-3">
      <svg viewBox="-1 -1 2 2" className="size-16 shrink-0 cursor-crosshair touch-none drop-shadow" onPointerDown={set} onPointerMove={set} role="img" aria-label={`Titik pukul bola putih: ${spinName(spin)}`}>
        <circle r="0.97" fill="#f8fafc" stroke="#64748b" strokeWidth="0.04" />
        <circle r={R} fill="none" stroke="#cbd5e1" strokeWidth="0.03" strokeDasharray="0.08 0.06" />
        <line x1={-R} x2={R} stroke="#cbd5e1" strokeWidth="0.03" />
        <line y1={-R} y2={R} stroke="#cbd5e1" strokeWidth="0.03" />
        <circle cx={px} cy={-py} r="0.15" fill="#dc2626" stroke="#7f1d1d" strokeWidth="0.03" />
      </svg>
      <div className="min-w-0 text-xs">
        <div className="font-semibold">
          Efek: {spinName(spin)}
          {(spin.x || spin.y) !== 0 && (
            <button type="button" className="ms-2 text-primary underline" onClick={() => onChange({ x: 0, y: 0 })}>
              tengah
            </button>
          )}
        </div>
        <div className="text-muted">Atas = putih ikut maju · Bawah = putih mundur · Kiri/kanan = belok saat memantul bantalan. (W/A/S/D)</div>
      </div>
    </div>
  );
}

const pts = (g: CanvasRenderingContext2D, p: number[][]) => {
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(M + x, M + y) : g.moveTo(M + x, M + y)));
  g.closePath();
  g.fill();
};

function draw(g: CanvasRenderingContext2D | null, balls: Ball[], pool: Pool, angle: number | null, ghost: { x: number; y: number } | null, called: number | null, pulling: number, spin: Spin) {
  if (!g) return;
  const B = 16; // tebal bantalan di gambar
  // kayu + titik intan
  g.fillStyle = '#5b2a0e';
  g.beginPath();
  g.roundRect(0, 0, CW, CH, 24);
  g.fill();
  g.fillStyle = '#e7c58f';
  for (let k = 1; k < 8; k++) if (k !== 4) for (const y of [M - B - 9, M + W + B + 9]) g.fillRect(M + (L * k) / 8 - 2, y - 2, 4, 4);
  for (let k = 1; k < 4; k++) for (const x of [M - B - 9, M + L + B + 9]) g.fillRect(x - 2, M + (W * k) / 4 - 2, 4, 4);
  // bantalan, kain, mulut lubang
  g.fillStyle = '#0b5e33';
  g.fillRect(M - B, M - B, L + 2 * B, W + 2 * B);
  g.fillStyle = '#12874a';
  g.fillRect(M, M, L, W);
  for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [L, 0, -1, 1], [0, W, 1, -1], [L, W, -1, -1]])
    pts(g, [[cx + sx * CM, cy], [cx + sx * (CM - J), cy - sy * J], [cx - sx * J, cy + sy * (CM - J)], [cx, cy + sy * CM]]);
  for (const [y, s] of [[0, -1], [W, 1]]) pts(g, [[L / 2 - SM, y], [L / 2 - SM + 6, y + s * 14], [L / 2 + SM - 6, y + s * 14], [L / 2 + SM, y]]);
  g.strokeStyle = 'rgba(255,255,255,.18)';
  g.lineWidth = 2;
  for (const [x1, y1, x2, y2] of CUSHIONS) {
    g.beginPath();
    g.moveTo(M + x1, M + y1);
    g.lineTo(M + x2, M + y2);
    g.stroke();
  }
  g.lineWidth = 1;
  POCKETS.forEach((p, i) => {
    g.fillStyle = '#050505';
    g.beginPath();
    g.arc(M + p.x, M + p.y, p.cap + 1, 0, Math.PI * 2);
    g.fill();
    if (onEight(pool) && angle !== null) {
      g.strokeStyle = called === i ? '#facc15' : 'rgba(250,204,21,.5)';
      g.lineWidth = called === i ? 4 : 2;
      g.beginPath();
      g.arc(M + p.x, M + p.y, p.cap + 5, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1;
    }
  });
  // garis kepala & titik kaki
  g.strokeStyle = 'rgba(255,255,255,.3)';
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
  for (const b of balls) if (!b.in) drawBall(g, b);
  // bola putih di tangan
  if (pool.inHand && ghost) {
    g.globalAlpha = canPlace(pool, ghost.x, ghost.y) ? 0.8 : 0.3;
    drawBall(g, { ...balls[0], x: ghost.x, y: ghost.y, in: false });
    g.globalAlpha = 1;
  }
  if (angle === null || balls[0].in) return;
  // garis bidik sampai bola pertama, arah bola sasaran, dan perkiraan jalur putih (memperhitungkan efek atas/bawah)
  const cue = balls[0];
  const hit = aimHit(balls, angle);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  g.strokeStyle = 'rgba(255,255,255,.85)';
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
    const d = Math.hypot(hit.ball.x - hit.x, hit.ball.y - hit.y) || 1;
    const nx = (hit.ball.x - hit.x) / d;
    const ny = (hit.ball.y - hit.y) / d;
    const along = dx * nx + dy * ny;
    g.strokeStyle = '#facc15';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(M + hit.ball.x, M + hit.ball.y);
    g.lineTo(M + hit.ball.x + nx * (40 + 90 * along), M + hit.ball.y + ny * (40 + 90 * along));
    g.stroke();
    // putih: sisa tangensial + putaran saat tumbukan (menggelinding ≈ maju, draw = mundur) → (5·vt + 2·s)/7
    const s = spin.y >= 0 ? 1 + 1.5 * spin.y : 2.5 * spin.y;
    const px = 5 * (dx - nx * along) + 2 * s * dx;
    const py = 5 * (dy - ny * along) + 2 * s * dy;
    const pl = Math.hypot(px, py);
    if (pl > 0.05) {
      g.strokeStyle = 'rgba(255,255,255,.55)';
      g.beginPath();
      g.moveTo(M + hit.x, M + hit.y);
      g.lineTo(M + hit.x + (px / pl) * 55, M + hit.y + (py / pl) * 55);
      g.stroke();
    }
    g.lineWidth = 1;
  }
  // tongkat (bergeser ke samping sesuai efek kiri/kanan)
  const back = 14 + pulling * 70;
  const off = (spin.x / CONFIG.maxTip) * BR * 0.6;
  const ox = M + cue.x - dy * off;
  const oy = M + cue.y + dx * off;
  g.strokeStyle = '#d6a25b';
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(ox - dx * back, oy - dy * back);
  g.lineTo(ox - dx * (back + 260), oy - dy * (back + 260));
  g.stroke();
  g.strokeStyle = '#1e3a8a';
  g.beginPath();
  g.moveTo(ox - dx * back, oy - dy * back);
  g.lineTo(ox - dx * (back + 6), oy - dy * (back + 6));
  g.stroke();
  g.lineWidth = 1;
  g.lineCap = 'butt';
}
