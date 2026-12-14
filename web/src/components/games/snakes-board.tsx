'use client';
// ================================================================
// snakes-board.tsx — Ular Tangga: papan 10×10 zig-zag, ular & tangga digambar SVG, pion melangkah petak demi petak
// ================================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, cx, useToast } from '@/components/ui';
import { useMeta } from '@/lib/use-meta';
import type { BoardProps } from './board-props';
import { beep, Board3D, Dice, Log, Players, TurnBanner } from './common';

interface SState {
  players: { name: string; color: string; pos: number; out: boolean }[];
  turn: number;
  die: number;
  rollSeq: number;
  last: { seat: number; from: number; step: number; to: number; via: 'ladder' | 'snake' | null } | null;
  winner: number | null;
  log: { seq: number; t: string }[];
}

/** Petak n (1–100) → kolom/baris dari kiri-atas (0–9), zig-zag dari kiri bawah. */
function cell(n: number) {
  const r = Math.floor((n - 1) / 10);
  const c = r % 2 === 0 ? (n - 1) % 10 : 9 - ((n - 1) % 10);
  return { x: c, y: 9 - r };
}
const center = (n: number) => {
  const { x, y } = cell(n);
  return { x: x * 10 + 5, y: y * 10 + 5 };
};
const TILE_COLORS = ['#fef3c7', '#dcfce7', '#e0f2fe', '#fce7f3', '#ede9fe'];

/** Posisi tampilan tiap pemain: mengejar posisi server petak demi petak (tangga / ular = meluncur). */
function useAnimatedPositions(s: SState) {
  const [shown, setShown] = useState(() => s.players.map((p) => p.pos));
  const target = useRef(s.players.map((p) => p.pos));
  useEffect(() => {
    target.current = s.players.map((p) => p.pos);
  }, [s.players]);
  useEffect(() => {
    const t = setInterval(() => {
      setShown((cur) => {
        let changed = false;
        const next = cur.map((pos, i) => {
          const goal = target.current[i] ?? pos;
          if (pos === goal) return pos;
          changed = true;
          const l = s.last;
          // langkah dadu dulu (termasuk memantul dari 100), lalu meluncur ke ujung tangga / ekor ular
          if (l && l.seat === i && l.via && pos !== l.step && goal === l.to) return pos < l.step ? pos + 1 : pos - 1;
          if (l && l.seat === i && l.via && pos === l.step) {
            beep(l.via === 'ladder' ? 880 : 180, 0.25, l.via === 'ladder' ? 'triangle' : 'sawtooth', 0.03);
            return goal;
          }
          beep(600, 0.03, 'square', 0.015);
          return pos < goal ? pos + 1 : pos - 1;
        });
        return changed ? next : cur;
      });
    }, 170);
    return () => clearInterval(t);
  }, [s.last]);
  return shown;
}

export default function SnakesBoard({ view, act }: BoardProps<SState>) {
  const s = view.state;
  const meta = useMeta<{ ladders: Record<string, number>; snakes: Record<string, number> }>('snakes');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const shown = useAnimatedPositions(s);
  const seats = view.room.Seats;
  const over = s.winner !== null;
  const mine = !over && s.turn === view.me;
  const tiles = useMemo(() => Array.from({ length: 100 }, (_, i) => 100 - i), []);

  const rollDice = async () => {
    setBusy(true);
    await act('roll').catch((e: Error) => toast(e.message, 'error'));
    setBusy(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-3 sm:p-6 lg:flex-row">
      <Board3D className="mx-auto aspect-square w-full max-w-[min(90vw,680px)] rounded-2xl shadow-2xl ring-4 ring-amber-700/60">
        {/* petak */}
        <div className="grid size-full grid-cols-10 grid-rows-10 overflow-hidden rounded-2xl">
          {Array.from({ length: 100 }, (_, i) => {
            const y = Math.floor(i / 10);
            const x = i % 10;
            const n = tiles.find((t) => cell(t).x === x && cell(t).y === y)!;
            return (
              <div key={i} className="relative border border-black/5" style={{ background: TILE_COLORS[(x + y) % TILE_COLORS.length] }}>
                <span className="absolute left-1 top-0.5 text-[9px] font-bold text-black/40 sm:text-xs">{n}</span>
                {n === 100 && <span className="absolute inset-0 flex items-center justify-center text-xl sm:text-3xl">🏁</span>}
              </div>
            );
          })}
        </div>
        {/* tangga & ular */}
        {meta && (
          <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full">
            {Object.entries(meta.ladders).map(([a, b]) => {
              const p = center(+a);
              const q = center(b);
              const dx = q.x - p.x;
              const dy = q.y - p.y;
              const len = Math.hypot(dx, dy);
              const nx = (-dy / len) * 1.8;
              const ny = (dx / len) * 1.8;
              const rungs = Math.max(2, Math.floor(len / 4));
              return (
                <g key={`l${a}`} stroke="#92400e" strokeLinecap="round" opacity=".9">
                  <line x1={p.x + nx} y1={p.y + ny} x2={q.x + nx} y2={q.y + ny} strokeWidth="1" />
                  <line x1={p.x - nx} y1={p.y - ny} x2={q.x - nx} y2={q.y - ny} strokeWidth="1" />
                  {Array.from({ length: rungs }, (_, k) => {
                    const t = (k + 0.5) / rungs;
                    return <line key={k} x1={p.x + dx * t + nx} y1={p.y + dy * t + ny} x2={p.x + dx * t - nx} y2={p.y + dy * t - ny} strokeWidth=".7" />;
                  })}
                </g>
              );
            })}
            {Object.entries(meta.snakes).map(([a, b], k) => {
              const p = center(+a);
              const q = center(b);
              const mx = (p.x + q.x) / 2 + (k % 2 ? 8 : -8);
              const my = (p.y + q.y) / 2;
              const d = `M${p.x} ${p.y} Q ${mx} ${my - 6}, ${(p.x + q.x) / 2} ${my} T ${q.x} ${q.y}`;
              const hue = ['#16a34a', '#dc2626', '#9333ea', '#ea580c', '#0891b2'][k % 5];
              return (
                <g key={`s${a}`}>
                  <path d={d} stroke={hue} strokeWidth="2.6" fill="none" strokeLinecap="round" opacity=".85" />
                  <path d={d} stroke="#fde047" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeDasharray=".6 2.4" opacity=".9" />
                  <circle cx={p.x} cy={p.y} r="2.2" fill={hue} />
                  <circle cx={p.x - 0.8} cy={p.y - 0.6} r=".5" fill="#fff" />
                  <circle cx={p.x + 0.8} cy={p.y - 0.6} r=".5" fill="#fff" />
                </g>
              );
            })}
          </svg>
        )}
        {/* pion */}
        {s.players.map((p, i) => {
          const pos = shown[i] ?? p.pos;
          if (p.out) return null;
          const c = pos === 0 ? { x: -1.2, y: 9 } : cell(pos);
          const ox = ((i % 3) - 1) * 1.8;
          const oy = (Math.floor(i / 3) - 0.5) * 2;
          return (
            <div
              key={i}
              className="b3d-piece absolute size-[6%] transition-all duration-150 ease-out [transform-style:preserve-3d]"
              style={{ left: `${c.x * 10 + 2 + ox}%`, top: `${c.y * 10 + 2 + oy}%`, zIndex: 10 + i }}
              title={p.name}
            >
              <span key={pos} className="b3d-stand animate-hop flex size-full items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-white shadow-[inset_0_-3px_4px_rgba(0,0,0,.3)]" style={{ background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,.6), transparent 45%), ${p.color}`, opacity: pos === 0 ? 0.6 : 1 }}>
                {p.name.slice(0, 1).toUpperCase()}
              </span>
            </div>
          );
        })}
      </Board3D>
      <aside className="flex w-full flex-col gap-3 lg:w-80">
        <TurnBanner mine={mine} name={seats[s.turn]?.name ?? ''} />
        <div className="flex items-center justify-center gap-4 rounded-xl bg-elevated/40 p-4 ring-1 ring-default">
          <Dice value={s.die} seq={s.rollSeq} size={64} />
          <Button size="md" icon="dices" loading={busy} disabled={!mine} onClick={rollDice} className={cx(mine && 'animate-bounce')}>
            Lempar dadu
          </Button>
        </div>
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <Players seats={seats} turn={over ? null : s.turn} me={view.me} extra={(i) => <span className="font-mono text-sm text-muted">{s.players[i].pos}</span>} />
        </div>
        <Log items={s.log} className="max-h-56 rounded-xl bg-elevated/20 p-2 ring-1 ring-default lg:max-h-none lg:flex-1" />
      </aside>
    </div>
  );
}
