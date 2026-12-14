'use client';
// ================================================================
// catur-board.tsx — Papan catur 3D: klik bidak → petak tujuan sah menyala → klik tujuan (promosi: pilih bidak).
// Hitam melihat papan dari sisinya (dibalik). Skak = raja merah, langkah terakhir disorot, riwayat notasi, tawaran remis.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx, useToast } from '@/components/ui';
import type { BoardProps } from './board-props';
import { beep, Board3D, Log, Players, TurnBanner } from './common';

interface Move {
  from: number;
  to: number;
  promo?: string;
}
interface CView {
  b: string[];
  turn: number;
  last: Move | null;
  check: boolean;
  history: string[];
  captured: [string[], string[]];
  offer: number | null;
  winner: number | null;
  draw: string | null;
  reason: string | null;
  level: number;
  moves: Move[];
  log: { seq: number; t: string }[];
}

// glyph padat + U+FE0E (paksa teks, bukan emoji di iPhone); warna dari CSS
const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const NAME: Record<string, string> = { k: 'Raja', q: 'Ratu', r: 'Benteng', b: 'Gajah', n: 'Kuda', p: 'Pion' };
const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const sq = (i: number) => `${'abcdefgh'[i % 8]}${8 - Math.floor(i / 8)}`;

function Piece({ p, className }: { p: string; className?: string }) {
  const white = p === p.toUpperCase();
  return (
    <span
      className={cx('select-none leading-none', className)}
      style={{
        color: white ? '#fafaf9' : '#1c1917',
        WebkitTextStroke: white ? '1.2px #292524' : '0.6px #57534e',
        textShadow: '0 3px 2px rgba(0,0,0,.35), 0 6px 10px rgba(0,0,0,.25)',
      }}
    >
      {GLYPH[p.toLowerCase()]}
      {'︎'}
    </span>
  );
}

export default function CaturBoard({ view, act }: BoardProps<CView>) {
  const s = view.state;
  const toast = useToast();
  const seats = view.room.Seats;
  const me = view.me;
  const over = s.winner !== null || !!s.draw;
  const mine = !over && s.turn === me;
  const flip = me === 1;
  const [sel, setSel] = useState<number | null>(null);
  const [promo, setPromo] = useState<{ from: number; to: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const n = s.history.length;
  const prev = useRef(n);
  useEffect(() => {
    if (n !== prev.current) beep(s.check ? 880 : n % 2 ? 520 : 440, 0.07, 'triangle');
    prev.current = n;
  }, [n, s.check]);
  // pilihan direset setiap ada langkah baru
  const [seenN, setSeenN] = useState(n);
  if (seenN !== n) {
    setSeenN(n);
    setSel(null);
    setPromo(null);
  }

  const send = async (type: string, payload?: Record<string, unknown>) => {
    setBusy(true);
    await act(type, payload).catch((e: Error) => toast(e.message, 'error'));
    setBusy(false);
  };
  const targets = sel === null ? [] : s.moves.filter((m) => m.from === sel).map((m) => m.to);
  const click = (i: number) => {
    if (!mine || busy) return;
    const own = s.b[i] && (s.b[i] === s.b[i].toUpperCase() ? 0 : 1) === me;
    if (sel !== null && targets.includes(i)) {
      if (s.moves.some((m) => m.from === sel && m.to === i && m.promo)) return setPromo({ from: sel, to: i });
      setSel(null);
      return void send('move', { from: sel, to: i });
    }
    setSel(own && s.moves.some((m) => m.from === i) ? i : null);
  };
  const kingInCheck = s.check ? s.b.indexOf(s.turn === 0 ? 'K' : 'k') : -1;
  const cells = flip ? [...Array(64).keys()].reverse() : [...Array(64).keys()];
  const material = (k: 0 | 1) => s.captured[k].reduce((a, p) => a + VAL[p.toLowerCase()], 0);
  const lead = material(0) - material(1);

  let text = mine ? (s.check ? 'Rajamu diskak! Selamatkan raja.' : 'Giliranmu — klik bidak, lalu petak tujuan yang menyala') : undefined;
  if (over) text = undefined;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center gap-4 p-3 sm:p-6 lg:flex-row lg:items-start">
      <div className="w-full flex-1">
        <Board3D tilt={28} className="relative mx-auto w-full max-w-[min(92vw,620px)] rounded-2xl bg-gradient-to-b from-amber-900 to-stone-900 p-2 shadow-2xl sm:p-3">
          <div className="grid grid-cols-8 overflow-hidden rounded-md ring-2 ring-black/40">
            {cells.map((i) => {
              const r = Math.floor(i / 8);
              const c = i % 8;
              const dark = (r + c) % 2 === 1;
              const p = s.b[i];
              const target = targets.includes(i);
              const last = s.last && (s.last.from === i || s.last.to === i);
              const edgeRow = flip ? r === 0 : r === 7;
              const edgeCol = flip ? c === 7 : c === 0;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => click(i)}
                  aria-label={`${sq(i)}${p ? ` ${NAME[p.toLowerCase()]} ${p === p.toUpperCase() ? 'putih' : 'hitam'}` : ''}`}
                  className={cx('relative flex aspect-square items-center justify-center', dark ? 'bg-[#b58863]' : 'bg-[#f0d9b5]', mine && 'cursor-pointer')}
                >
                  {last && <span className="absolute inset-0 bg-yellow-300/45" />}
                  {sel === i && <span className="absolute inset-0 bg-sky-400/50" />}
                  {kingInCheck === i && <span className="absolute inset-0 animate-pulse bg-[radial-gradient(circle,rgba(239,68,68,.95),rgba(239,68,68,.2)_70%)]" />}
                  {edgeCol && <span className={cx('absolute left-0.5 top-0 text-[9px] font-bold sm:text-[11px]', dark ? 'text-[#f0d9b5]' : 'text-[#b58863]')}>{8 - r}</span>}
                  {edgeRow && <span className={cx('absolute bottom-0 right-0.5 text-[9px] font-bold sm:text-[11px]', dark ? 'text-[#f0d9b5]' : 'text-[#b58863]')}>{'abcdefgh'[c]}</span>}
                  {p && <Piece key={`${i}-${p}-${n}`} p={p} className={cx('relative text-[8.5vw] sm:text-5xl', s.last?.to === i && 'animate-pop')} />}
                  {target && <span className={cx('absolute rounded-full', p ? 'inset-[6%] ring-4 ring-black/30' : 'size-[30%] bg-black/25')} />}
                </button>
              );
            })}
          </div>
          {promo && (
            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-black/55 backdrop-blur-sm">
              <div className="animate-pop rounded-2xl bg-default p-4 text-center shadow-2xl">
                <div className="mb-2 font-semibold text-highlighted">Promosi pion menjadi…</div>
                <div className="flex gap-2">
                  {['q', 'r', 'b', 'n'].map((q) => (
                    <button key={q} type="button" onClick={() => {
                        setPromo(null);
                        setSel(null);
                        void send('move', { ...promo, promo: q });
                      }} className="flex flex-col items-center rounded-xl bg-[#f0d9b5] px-3 py-2 ring-1 ring-black/20 hover:scale-105" aria-label={NAME[q]}>
                      <Piece p={me === 0 ? q.toUpperCase() : q} className="text-4xl" />
                      <span className="mt-1 text-xs text-stone-700">{NAME[q]}</span>
                    </button>
                  ))}
                </div>
                <Button size="xs" variant="ghost" color="neutral" className="mt-2" onClick={() => setPromo(null)}>
                  Batal
                </Button>
              </div>
            </div>
          )}
        </Board3D>
      </div>

      <aside className="flex w-full flex-col gap-3 lg:w-72">
        {!over && <TurnBanner mine={mine} name={seats[s.turn]?.name ?? ''} text={text} />}
        {over && (
          <div className="rounded-xl bg-elevated p-3 text-center">
            <div className="text-lg font-bold text-highlighted">{s.winner !== null ? `♚ ${seats[s.winner]?.name} menang` : '🤝 Remis'}</div>
            <div className="text-sm text-muted">{s.reason}</div>
          </div>
        )}
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <Players
            seats={seats}
            turn={over ? null : s.turn}
            me={me}
            extra={(i) => (
              <span className="flex items-center gap-1 text-xs text-muted">
                <Piece p={i === 0 ? 'K' : 'k'} className="text-xl" />
                {i === 0 ? 'Putih' : 'Hitam'}
                {(i === 0 ? lead : -lead) > 0 && <b className="text-success">+{Math.abs(lead)}</b>}
              </span>
            )}
          />
          {([0, 1] as const).map((k) =>
            s.captured[k].length ? (
              <div key={k} className="mt-1 flex flex-wrap items-center gap-0.5 text-xs text-muted">
                <span className="me-1">{seats[k]?.name} memakan:</span>
                {s.captured[k].map((p, j) => (
                  <Piece key={j} p={p} className="text-lg" />
                ))}
              </div>
            ) : null,
          )}
        </div>
        {!over && me >= 0 && (
          <div className="flex flex-wrap gap-2">
            {s.offer !== null && s.offer !== me ? (
              <>
                <span className="w-full text-sm font-medium text-warning">{seats[s.offer]?.name} menawarkan remis.</span>
                <Button size="sm" loading={busy} onClick={() => send('accept')}>
                  Terima remis
                </Button>
                <Button size="sm" variant="soft" color="neutral" loading={busy} onClick={() => send('decline')}>
                  Tolak
                </Button>
              </>
            ) : (
              <Button size="sm" variant="soft" color="neutral" icon="hand" disabled={s.offer !== null} loading={busy} onClick={() => send('offer')}>
                {s.offer === me ? 'Menunggu jawaban remis…' : 'Tawarkan remis'}
              </Button>
            )}
          </div>
        )}
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <div className="mb-1 text-sm font-semibold text-highlighted">Notasi langkah</div>
          <ol className="grid max-h-48 grid-cols-[2rem_1fr_1fr] gap-x-2 overflow-y-auto font-mono text-xs">
            {Array.from({ length: Math.ceil(n / 2) }, (_, k) => (
              <li key={k} className="contents">
                <span className="text-muted">{k + 1}.</span>
                <span>{s.history[k * 2]}</span>
                <span>{s.history[k * 2 + 1] ?? ''}</span>
              </li>
            ))}
            {!n && <li className="col-span-3 text-muted">Belum ada langkah. Putih jalan duluan.</li>}
          </ol>
        </div>
        <Log items={s.log} className="max-h-56 rounded-xl bg-elevated/20 p-2 ring-1 ring-default" />
      </aside>
    </div>
  );
}
