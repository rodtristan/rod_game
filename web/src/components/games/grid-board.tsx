'use client';
// Empat Sejajar (7×6, koin jatuh) & XOX (3×3) — satu papan, beda ukuran / gravitasi
import { useEffect, useRef, useState } from 'react';
import { cx, useToast } from '@/components/ui';
import type { BoardProps } from './board-props';
import { beep, Board3D, Players, TurnBanner } from './common';

interface GState {
  cols: number;
  rows: number;
  gravity: boolean;
  cells: number[];
  turn: number;
  winner: number | null;
  draw: boolean;
  line: number[] | null;
  lastMove: number | null;
  moves: number;
}

export default function GridBoard({ view, act }: BoardProps<GState>) {
  const s = view.state;
  const toast = useToast();
  const [hover, setHover] = useState<number | null>(null);
  const over = s.winner !== null || s.draw;
  const mine = !over && s.turn === view.me;
  const seats = view.room.Seats;
  const prevMoves = useRef(s.moves);
  useEffect(() => {
    if (s.moves !== prevMoves.current) beep(s.turn === 0 ? 520 : 390, 0.07, 'triangle');
    prevMoves.current = s.moves;
  }, [s.moves, s.turn]);

  const pick = (p: number) => mine && act('place', { pick: p }).catch((e: Error) => toast(e.message, 'error'));
  const c4 = s.gravity;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-4 p-3 sm:p-6 lg:flex-row lg:items-start">
      <div className="w-full flex-1">
        <Board3D
          tilt={c4 ? 22 : 45}
          className={cx('mx-auto grid gap-1.5 rounded-2xl p-2 shadow-xl sm:gap-2 sm:p-3', c4 ? 'max-w-xl bg-gradient-to-b from-blue-600 to-blue-800' : 'max-w-sm bg-gradient-to-b from-violet-600 to-violet-800')}
          style={{ gridTemplateColumns: `repeat(${s.cols}, minmax(0, 1fr))` }}
          onMouseLeave={() => setHover(null)}
        >
          {s.cells.map((v, i) => {
            const col = i % s.cols;
            const win = s.line?.includes(i);
            const last = s.lastMove === i;
            const ghost = mine && v === -1 && (c4 ? hover === col : hover === i);
            return (
              <button
                key={i}
                onMouseEnter={() => setHover(c4 ? col : i)}
                onClick={() => pick(c4 ? col : i)}
                disabled={!mine}
                aria-label={c4 ? `Kolom ${col + 1}` : `Kotak ${i + 1}`}
                className={cx('relative aspect-square rounded-full transition', c4 ? 'bg-slate-900/70 shadow-[inset_0_4px_8px_rgba(0,0,0,.6)]' : 'rounded-xl bg-white/10', mine && 'cursor-pointer', ghost && 'bg-white/25')}
              >
                {v !== -1 && (
                  <span
                    key={`${i}-${v}`}
                    className={cx('absolute inset-[8%] flex items-center justify-center rounded-full text-4xl font-black sm:text-6xl', c4 && 'shadow-[inset_0_-6px_0_rgba(0,0,0,.25)]', win && 'animate-pulse ring-4 ring-white', last && 'animate-[drop_.35s_ease-in]')}
                    style={c4 ? { background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,.55), transparent 42%), ${seats[v]?.color}`, ['--drop' as string]: `-${Math.floor(i / s.cols) * 110 + 110}%` } : { color: seats[v]?.color, textShadow: '0 3px 0 rgba(0,0,0,.25), 0 6px 10px rgba(0,0,0,.3)' }}
                  >
                    {!c4 && (v === 0 ? '✕' : '◯')}
                  </span>
                )}
              </button>
            );
          })}
        </Board3D>
      </div>
      <aside className="flex w-full flex-col gap-3 lg:w-72">
        <TurnBanner mine={mine} name={seats[s.turn]?.name ?? ''} text={c4 ? 'Giliranmu — pilih kolom' : 'Giliranmu — pilih kotak'} />
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <Players seats={seats} turn={over ? null : s.turn} me={view.me} extra={(i) => <span className="text-lg font-black" style={{ color: seats[i].color }}>{c4 ? '●' : i === 0 ? '✕' : '◯'}</span>} />
        </div>
        {over && <div className="rounded-xl bg-elevated p-3 text-center font-semibold text-highlighted">{s.draw ? 'Seri — papan penuh!' : `${seats[s.winner!]?.name} menang!`}</div>}
      </aside>
    </div>
  );
}
