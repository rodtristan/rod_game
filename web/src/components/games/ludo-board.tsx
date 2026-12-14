'use client';
// ================================================================
// ludo-board.tsx — Ludo: papan 15×15 (SVG), 4 warna searah jarum jam (merah → hijau → kuning → biru),
// pion berjalan petak demi petak, petak aman ★, klik pion yang menyala untuk jalan.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx, useToast } from '@/components/ui';
import type { BoardProps } from './board-props';
import { beep, Board3D, Dice, Log, Players, TurnBanner } from './common';

interface LState {
  players: { name: string; color: string; slot: number; tokens: number[]; out: boolean }[];
  turn: number;
  phase: 'roll' | 'move' | 'over';
  die: number;
  rollSeq: number;
  movable: number[];
  winner: number | null;
  log: { seq: number; t: string }[];
}

const SLOT_COLOR = ['#ef4444', '#22c55e', '#eab308', '#3b82f6'];
const SLOT_LIGHT = ['#fee2e2', '#dcfce7', '#fef9c3', '#dbeafe'];
const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];

// lintasan utama 52 petak (kolom, baris), indeks 0 = petak start merah
const TRACK: [number, number][] = [
  ...[1, 2, 3, 4, 5].map((c) => [c, 6] as [number, number]),
  ...[5, 4, 3, 2, 1, 0].map((r) => [6, r] as [number, number]),
  [7, 0],
  [8, 0],
  ...[1, 2, 3, 4, 5].map((r) => [8, r] as [number, number]),
  ...[9, 10, 11, 12, 13, 14].map((c) => [c, 6] as [number, number]),
  [14, 7],
  [14, 8],
  ...[13, 12, 11, 10, 9].map((c) => [c, 8] as [number, number]),
  ...[9, 10, 11, 12, 13, 14].map((r) => [8, r] as [number, number]),
  [7, 14],
  [6, 14],
  ...[13, 12, 11, 10, 9].map((r) => [6, r] as [number, number]),
  ...[5, 4, 3, 2, 1, 0].map((c) => [c, 8] as [number, number]),
  [0, 7],
  [0, 6],
];
const HOME_COL: [number, number][][] = [
  [1, 2, 3, 4, 5].map((c) => [c, 7]),
  [1, 2, 3, 4, 5].map((r) => [7, r]),
  [13, 12, 11, 10, 9].map((c) => [c, 7]),
  [13, 12, 11, 10, 9].map((r) => [7, r]),
];
const BASE_ORIGIN: [number, number][] = [
  [0, 0],
  [9, 0],
  [9, 9],
  [0, 9],
];
const FINISH: [number, number][] = [
  [6.35, 7],
  [7, 6.35],
  [7.65, 7],
  [7, 7.65],
];

/** Koordinat pusat (satuan petak) pion `token` milik slot dengan progres p. */
function coord(slot: number, p: number, token: number): [number, number] {
  if (p < 0) {
    const [ox, oy] = BASE_ORIGIN[slot];
    return [ox + 1.75 + (token % 2) * 2.5, oy + 1.75 + Math.floor(token / 2) * 2.5];
  }
  if (p >= 56) return FINISH[slot];
  if (p > 50) {
    const [x, y] = HOME_COL[slot][p - 51];
    return [x + 0.5, y + 0.5];
  }
  const [x, y] = TRACK[(slot * 13 + p) % 52];
  return [x + 0.5, y + 0.5];
}

function useShownTokens(s: LState) {
  const [shown, setShown] = useState(() => s.players.map((p) => [...p.tokens]));
  const goal = useRef(s.players.map((p) => [...p.tokens]));
  useEffect(() => {
    goal.current = s.players.map((p) => [...p.tokens]);
  }, [s.players]);
  useEffect(() => {
    const t = setInterval(() => {
      setShown((cur) => {
        let changed = false;
        const next = cur.map((toks, i) =>
          toks.map((pos, k) => {
            const g = goal.current[i]?.[k] ?? pos;
            if (pos === g) return pos;
            changed = true;
            if (g === -1) {
              beep(160, 0.2, 'sawtooth', 0.03); // dimakan → langsung pulang kandang
              return -1;
            }
            beep(640, 0.03, 'square', 0.015);
            return pos + 1;
          }),
        );
        return changed ? next : cur;
      });
    }, 160);
    return () => clearInterval(t);
  }, []);
  return shown;
}

export default function LudoBoard({ view, act }: BoardProps<LState>) {
  const s = view.state;
  const toast = useToast();
  const shown = useShownTokens(s);
  const [busy, setBusy] = useState(false);
  const seats = view.room.Seats;
  const over = s.phase === 'over';
  const mine = !over && s.turn === view.me;

  const send = async (type: string, payload?: Record<string, unknown>) => {
    setBusy(true);
    await act(type, payload).catch((e: Error) => toast(e.message, 'error'));
    setBusy(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-3 sm:p-6 lg:flex-row">
      <Board3D className="mx-auto aspect-square w-full max-w-[min(92vw,680px)] rounded-2xl bg-white shadow-2xl ring-4 ring-slate-800/70">
        <svg viewBox="0 0 15 15" className="absolute inset-0 size-full">
          {/* kandang */}
          {BASE_ORIGIN.map(([x, y], slot) => (
            <g key={slot}>
              <rect x={x} y={y} width="6" height="6" fill={SLOT_COLOR[slot]} />
              <rect x={x + 0.7} y={y + 0.7} width="4.6" height="4.6" rx=".5" fill="#fff" />
              {[0, 1, 2, 3].map((k) => (
                <circle key={k} cx={x + 1.75 + (k % 2) * 2.5} cy={y + 1.75 + Math.floor(k / 2) * 2.5} r=".7" fill={SLOT_LIGHT[slot]} stroke={SLOT_COLOR[slot]} strokeWidth=".08" />
              ))}
            </g>
          ))}
          {/* lintasan */}
          {TRACK.map(([x, y], i) => {
            const startSlot = [0, 13, 26, 39].indexOf(i);
            return (
              <g key={i}>
                <rect x={x} y={y} width="1" height="1" fill={startSlot >= 0 ? SLOT_COLOR[startSlot] : '#fff'} stroke="#cbd5e1" strokeWidth=".04" />
                {SAFE.includes(i) && (
                  <text x={x + 0.5} y={y + 0.72} textAnchor="middle" fontSize=".6" fill={startSlot >= 0 ? '#fff' : '#94a3b8'}>
                    ★
                  </text>
                )}
              </g>
            );
          })}
          {HOME_COL.map((col, slot) => col.map(([x, y], k) => <rect key={`${slot}${k}`} x={x} y={y} width="1" height="1" fill={SLOT_COLOR[slot]} stroke="#fff" strokeWidth=".04" />))}
          {/* rumah tengah */}
          <polygon points="6,6 7.5,7.5 6,9" fill={SLOT_COLOR[0]} />
          <polygon points="6,6 7.5,7.5 9,6" fill={SLOT_COLOR[1]} />
          <polygon points="9,6 7.5,7.5 9,9" fill={SLOT_COLOR[2]} />
          <polygon points="6,9 7.5,7.5 9,9" fill={SLOT_COLOR[3]} />
        </svg>
        {/* pion */}
        {s.players.map((p, i) =>
          p.tokens.map((_, k) => {
            const pos = shown[i]?.[k] ?? p.tokens[k];
            const [cx_, cy_] = coord(p.slot, pos, k);
            // pion bertumpuk di petak sama → digeser sedikit
            const stack = s.players.flatMap((q, j) => q.tokens.map((_, m) => ({ j, m, pos: shown[j]?.[m] ?? q.tokens[m], slot: q.slot }))).filter((o) => o.pos >= 0 && o.pos < 56 && pos >= 0 && pos < 56 && coord(o.slot, o.pos, o.m).join() === coord(p.slot, pos, k).join());
            const idx = stack.findIndex((o) => o.j === i && o.m === k);
            const shift = stack.length > 1 ? (idx - (stack.length - 1) / 2) * 0.22 : 0;
            const can = mine && i === view.me && s.phase === 'move' && s.movable.includes(k);
            return (
              <button
                key={`${i}-${k}`}
                disabled={!can || busy}
                onClick={() => send('move', { token: k })}
                aria-label={`Pion ${k + 1} ${p.name}`}
                className={cx('b3d-piece absolute z-10 flex -translate-x-1/2 [transform-style:preserve-3d] -translate-y-[60%] items-center justify-center transition-all duration-150', can && 'z-20 cursor-pointer')}
                style={{ left: `${((cx_ + shift) / 15) * 100}%`, top: `${((cy_ + shift * 0.3) / 15) * 100}%`, width: '5.2%', height: '6.5%' }}
              >
                <svg key={pos} viewBox="0 0 20 26" className={cx('b3d-stand size-full', can ? 'animate-float' : 'animate-hop', can && 'drop-shadow-[0_0_6px_rgba(255,255,255,1)]')}>
                  <defs>
                    <radialGradient id={`lg${i}`} cx=".35" cy=".3" r=".8">
                      <stop offset="0" stopColor="#fff" stopOpacity=".7" />
                      <stop offset=".45" stopColor="#fff" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <path d="M4 22 Q10 4 16 22 Z" fill={SLOT_COLOR[p.slot]} stroke="#fff" strokeWidth="1.4" />
                  <circle cx="10" cy="7" r="5" fill={SLOT_COLOR[p.slot]} stroke="#fff" strokeWidth="1.4" />
                  <path d="M4 22 Q10 4 16 22 Z" fill={`url(#lg${i})`} />
                  <circle cx="10" cy="7" r="5" fill={`url(#lg${i})`} />
                  {can && <circle cx="10" cy="7" r="2" fill="#fff" />}
                </svg>
              </button>
            );
          }),
        )}
      </Board3D>
      <aside className="flex w-full flex-col gap-3 lg:w-80">
        <TurnBanner mine={mine} name={seats[s.turn]?.name ?? ''} text={s.phase === 'move' ? 'Pilih pion yang menyala' : 'Giliranmu — lempar dadu'} />
        <div className="flex items-center justify-center gap-4 rounded-xl bg-elevated/40 p-4 ring-1 ring-default">
          <Dice value={s.die} seq={s.rollSeq} size={64} color={SLOT_LIGHT[s.players[s.turn]?.slot ?? 0]} />
          <Button size="md" icon="dices" loading={busy} disabled={!mine || s.phase !== 'roll'} onClick={() => send('roll')} className={cx(mine && s.phase === 'roll' && 'animate-bounce')}>
            Lempar dadu
          </Button>
        </div>
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <Players
            seats={seats.map((x, i) => ({ ...x, color: SLOT_COLOR[s.players[i]?.slot ?? 0] }))}
            turn={over ? null : s.turn}
            me={view.me}
            extra={(i) => <span className="text-xs text-muted">🏠 {s.players[i].tokens.filter((t) => t === 56).length}/4</span>}
          />
        </div>
        <Log items={s.log} className="max-h-56 rounded-xl bg-elevated/20 p-2 ring-1 ring-default lg:max-h-none lg:flex-1" />
      </aside>
    </div>
  );
}
