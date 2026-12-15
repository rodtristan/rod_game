'use client';
// ================================================================
// poker-board.tsx — Meja Texas Hold'em: kursi melingkar (kamu di bawah), kartu bersama, pot, chip taruhan,
// bilah aksi kontekstual (hanya pilihan yang sah) + penjelasan tahap & kekuatan tanganmu.
// ================================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, cx, Icon, useToast } from '@/components/ui';
import { fmtNumber } from '@/lib/format';
import type { BoardProps } from './board-props';
import { beep, Board3D, Log, useNow } from './common';
import { PlayingCard } from './pieces';

interface PPlayer {
  name: string;
  color: string;
  chips: number;
  bet: number;
  folded: boolean;
  allIn: boolean;
  out: boolean;
  cards: string[];
  last: string | null;
}
interface PView {
  players: PPlayer[];
  board: string[];
  pot: number;
  sb: number;
  bb: number;
  dealer: number;
  street: 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
  phase: 'bet' | 'result' | 'over';
  turn: number;
  currentBet: number;
  toCall: number;
  minRaiseTo: number;
  myHand: string | null;
  hand: number;
  maxHands: number;
  turnUntil: number;
  resultUntil: number;
  results: { seat: number; won: number; hand: string | null; best: string[] }[] | null;
  shown: number[];
  log: { seq: number; t: string }[];
}

const STREET: Record<PView['street'], [string, string]> = {
  preflop: ['Pre-flop', 'Kamu memegang 2 kartu tertutup. Samakan big blind (call) untuk ikut, naikkan (raise) bila kartumu bagus, atau fold.'],
  flop: ['Flop', '3 kartu bersama dibuka. Gabungkan dengan 2 kartumu — 5 kartu terbaik yang dihitung.'],
  turn: ['Turn', 'Kartu bersama ke-4 dibuka. Satu ronde taruhan lagi.'],
  river: ['River', 'Kartu terakhir dibuka. Setelah ronde taruhan ini: showdown!'],
  showdown: ['Showdown', 'Kartu dibuka — tangan terkuat mengambil pot.'],
};
const RANKING = [
  ['Royal Flush', 'A K Q J 10 satu warna'],
  ['Straight Flush', '5 berurutan satu warna'],
  ['Kuartet', '4 kartu sama'],
  ['Full House', 'Tris + sepasang'],
  ['Warna (Flush)', '5 kartu satu warna'],
  ['Lurus (Straight)', '5 angka berurutan'],
  ['Tris', '3 kartu sama'],
  ['Dua Pasang', '2 pasang berbeda'],
  ['Sepasang', '2 kartu sama'],
  ['Kartu Tinggi', 'tanpa kombinasi'],
];

/** Tumpukan chip kecil + angka. */
function Chips({ n, className, style }: { n: number; className?: string; style?: React.CSSProperties }) {
  if (n <= 0) return null;
  const stack = Math.min(5, Math.ceil(Math.log10(n + 1)));
  return (
    <div className={cx('flex items-center gap-1 rounded-full bg-black/45 py-0.5 pe-2 ps-1 text-xs font-bold text-white shadow', className)} style={style}>
      <span className="relative flex h-4 w-4">
        {Array.from({ length: stack }, (_, k) => (
          <span key={k} className="absolute size-4 rounded-full border-2 border-dashed border-white bg-amber-500 shadow" style={{ top: -k * 2.5 }} />
        ))}
      </span>
      {fmtNumber(n)}
    </div>
  );
}

export default function PokerBoard({ view, act }: BoardProps<PView>) {
  const s = view.state;
  const toast = useToast();
  const seats = view.room.Seats;
  const me = s.players[view.me];
  const myTurn = s.phase === 'bet' && s.turn === view.me && !!me && !me.folded;
  const now = useNow(s.phase !== 'over');
  const [busy, setBusy] = useState(false);
  const maxTo = me ? me.bet + me.chips : 0;
  const minTo = Math.min(s.minRaiseTo, maxTo);
  const canRaise = !!me && maxTo > s.currentBet && me.chips > s.toCall;
  const [raiseTo, setRaiseTo] = useState(minTo);
  const [showRank, setShowRank] = useState(false);
  // giliran baru → slider kembali ke raise minimum
  const turnKey = `${s.hand}-${s.street}-${s.turn}-${s.currentBet}`;
  const [seenKey, setSeenKey] = useState(turnKey);
  if (seenKey !== turnKey) {
    setSeenKey(turnKey);
    setRaiseTo(minTo);
  }
  const prevTurn = useRef(myTurn);
  useEffect(() => {
    if (myTurn && !prevTurn.current) beep(880, 0.08, 'triangle', 0.04);
    prevTurn.current = myTurn;
  }, [myTurn]);

  const send = async (type: string, payload?: Record<string, unknown>) => {
    setBusy(true);
    await act(type, payload).catch((e: Error) => toast(e.message, 'error'));
    setBusy(false);
  };

  // kursi diputar agar kamu di bawah
  const n = s.players.length;
  const base = view.me >= 0 ? view.me : 0;
  const pos = (i: number, r = 1) => {
    const a = Math.PI / 2 + (((i - base + n) % n) / n) * Math.PI * 2;
    return { left: `${50 + Math.cos(a) * 44 * r}%`, top: `${50 + Math.sin(a) * 38 * r}%` };
  };
  const winners = new Set(s.results?.map((r) => r.seat) ?? []);
  const bestCards = new Set(s.results?.flatMap((r) => r.best) ?? []);
  const left = (until: number) => Math.max(0, Math.ceil((until - now) / 1000));
  const pot = s.pot;
  const quick = useMemo(
    () =>
      [
        ['Min', minTo],
        ['½ Pot', s.currentBet + Math.round(pot / 2)],
        ['Pot', s.currentBet + pot],
      ].filter(([, v]) => (v as number) >= minTo && (v as number) < maxTo) as [string, number][],
    [minTo, maxTo, s.currentBet, pot],
  );

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-3 sm:p-6 xl:flex-row">
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-elevated px-3 py-1">
            🃏 Tangan {s.hand}/{s.maxHands}
          </span>
          <span className="rounded-full bg-elevated px-3 py-1">
            Blind {s.sb}/{s.bb}
          </span>
          <span className="rounded-full bg-primary/15 px-3 py-1 font-semibold text-primary">{STREET[s.street][0]}</span>
        </div>
        {/* px di HP: kursi di tepi meja tidak keluar layar */}
        <div className="px-6 sm:px-0">
        <Board3D tilt={24} className="relative mx-auto aspect-[16/10] w-full max-w-4xl rounded-[50%] bg-[radial-gradient(ellipse_at_50%_40%,#15803d,#14532d_60%,#052e16)] shadow-[inset_0_0_40px_rgba(0,0,0,.55)] ring-[14px] ring-amber-900">
          {/* kartu bersama + pot */}
          <div className="absolute inset-x-0 top-[34%] flex flex-col items-center gap-2">
            <div className="flex gap-1.5 sm:gap-2">
              {Array.from({ length: 5 }, (_, k) => (
                <div key={k} className="w-[9vw] max-w-16 min-w-9">
                  {s.board[k] ? (
                    <div key={s.board[k]} className="animate-card">
                      <PlayingCard c={s.board[k]} win={bestCards.has(s.board[k])} />
                    </div>
                  ) : (
                    <div className="flex aspect-[5/7] items-center justify-center rounded-md border-2 border-dashed border-white/25 text-[10px] text-white/40">{k < 3 ? 'flop' : k === 3 ? 'turn' : 'river'}</div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 rounded-full bg-black/40 px-4 py-1 text-sm font-bold text-amber-300 shadow-lg">
              <Icon name="coins" className="size-4" /> Pot {fmtNumber(pot)}
            </div>
          </div>
          {/* kursi */}
          {s.players.map((p, i) => {
            const turn = s.phase === 'bet' && s.turn === i;
            const won = winners.has(i);
            const res = s.results?.find((r) => r.seat === i);
            return (
              <div key={i}>
                <div className="absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1" style={pos(i)}>
                  <div className="flex gap-0.5">
                    {p.cards.map((c, k) => (
                      <PlayingCard key={k} c={c} win={bestCards.has(c) && won} dim={p.folded} className={cx('w-8 sm:w-10', i === view.me && 'w-11 sm:w-14', k === 1 && '-ms-3')} />
                    ))}
                  </div>
                  <div className={cx('relative flex min-w-20 items-center gap-1 rounded-xl px-1.5 py-1 shadow-lg ring-2 transition sm:min-w-28 sm:gap-2 sm:px-2', p.out ? 'bg-zinc-800/80 opacity-50 ring-transparent' : 'bg-zinc-900/85', turn ? 'ring-yellow-400' : won ? 'ring-emerald-400' : 'ring-white/10')}>
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-black text-white sm:size-8 sm:text-sm" style={{ background: p.color }}>
                      {seats[i]?.isBot || seats[i]?.auto ? <Icon name="bot" className="size-4" /> : p.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 text-white">
                      <div className="max-w-14 truncate text-[11px] font-semibold sm:max-w-24 sm:text-xs">
                        {p.name}
                        {i === view.me && ' (kamu)'}
                      </div>
                      <div className="text-xs text-amber-300">{p.out ? 'keluar' : `💰 ${fmtNumber(p.chips)}`}</div>
                    </div>
                    {s.dealer === i && <span className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-white text-xs font-black text-zinc-900 shadow ring-2 ring-zinc-300" title="Dealer">D</span>}
                    {turn && <span className="absolute inset-x-1 -bottom-1 h-1 overflow-hidden rounded bg-white/20"><span className="block h-full bg-yellow-400 transition-[width] duration-300" style={{ width: `${Math.min(100, (left(s.turnUntil) / 30) * 100)}%` }} /></span>}
                  </div>
                  {(p.last || res) && (
                    <span className={cx('rounded-full px-2 py-0.5 text-[11px] font-bold shadow', res ? 'animate-pop bg-emerald-500 text-white' : p.folded ? 'bg-zinc-700 text-zinc-300' : 'bg-white text-zinc-900')}>
                      {res ? `+${fmtNumber(res.won)}${res.hand ? ` · ${res.hand}` : ''}` : p.last}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {/* chip taruhan di depan kursi */}
          {s.players.map((p, i) => p.bet > 0 && <Chips key={`b${i}`} n={p.bet} className="absolute z-[5] -translate-x-1/2 -translate-y-1/2" style={pos(i, 0.55)} />)}
        </Board3D>
        </div>

        {/* bilah aksi */}
        <div className="mx-auto mt-4 max-w-4xl rounded-2xl bg-elevated/50 p-3 ring-1 ring-default sm:p-4">
          <div className="flex flex-wrap items-start gap-4">
            {me && me.cards.length > 0 && (
              <div className="flex items-center gap-3">
                <div className="flex">
                  {me.cards.map((c, k) => (
                    <PlayingCard key={k} c={c} className={cx('w-14 sm:w-16', k === 1 && '-ms-4 rotate-6')} />
                  ))}
                </div>
                <div>
                  <div className="text-xs text-muted">Tanganmu</div>
                  <div className="font-bold text-highlighted">{s.myHand ?? '—'}</div>
                  <div className="text-xs text-muted">Chip: {fmtNumber(me.chips)}</div>
                </div>
              </div>
            )}
            <div className="min-w-60 flex-1">
              {s.phase === 'bet' ? (
                myTurn ? (
                  <>
                    <div className="mb-2 text-sm font-semibold text-success">
                      ⏰ Giliranmu ({left(s.turnUntil)} dtk) — {s.toCall > 0 ? `taruhan saat ini ${fmtNumber(s.currentBet)}, kamu perlu ${fmtNumber(s.toCall)} untuk call.` : 'belum ada taruhan, kamu bisa check gratis.'}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {s.toCall > 0 && (
                        <Button color="error" variant="soft" icon="x" loading={busy} onClick={() => send('fold')}>
                          Fold
                        </Button>
                      )}
                      {s.toCall === 0 ? (
                        <Button variant="soft" icon="check" loading={busy} onClick={() => send('check')}>
                          Check
                        </Button>
                      ) : me!.chips > s.toCall ? (
                        <Button icon="hand-coins" loading={busy} onClick={() => send('call')}>
                          Call {fmtNumber(s.toCall)}
                        </Button>
                      ) : (
                        <Button icon="flame" loading={busy} onClick={() => send('allin')}>
                          All-in {fmtNumber(me!.chips)}
                        </Button>
                      )}
                      {canRaise && (
                        <Button variant="outline" icon="flame" loading={busy} onClick={() => send('allin')}>
                          All-in {fmtNumber(maxTo)}
                        </Button>
                      )}
                    </div>
                    {canRaise && minTo < maxTo && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input type="range" min={minTo} max={maxTo} step={s.bb} value={Math.min(maxTo, Math.max(minTo, raiseTo))} onChange={(e) => setRaiseTo(Number(e.target.value))} className="w-48 accent-primary" aria-label="Jumlah raise" />
                        {quick.map(([label, v]) => (
                          <Button key={label} size="xs" variant="ghost" color="neutral" onClick={() => setRaiseTo(v)}>
                            {label}
                          </Button>
                        ))}
                        <Button size="sm" icon="trending-up" loading={busy} onClick={() => send('raise', { to: Math.min(maxTo, Math.max(minTo, raiseTo)) })}>
                          {s.currentBet ? 'Raise' : 'Bet'} ke {fmtNumber(Math.min(maxTo, Math.max(minTo, raiseTo)))}
                        </Button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-sm text-muted">
                    {me?.folded ? 'Kamu sudah fold — tunggu tangan berikutnya.' : me?.allIn ? 'Kamu all-in — tinggal menunggu kartu dibuka.' : `Menunggu ${s.players[s.turn]?.name}… (${left(s.turnUntil)} dtk)`}
                  </div>
                )
              ) : s.phase === 'result' ? (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-sm">
                    {s.results?.map((r) => (
                      <div key={r.seat}>
                        🏆 <b>{s.players[r.seat].name}</b> +{fmtNumber(r.won)} {r.hand ? `dengan ${r.hand}` : '(semua lawan fold)'}
                      </div>
                    ))}
                  </div>
                  <Button size="sm" icon="play" loading={busy} onClick={() => send('next')}>
                    Tangan berikutnya ({left(s.resultUntil)})
                  </Button>
                </div>
              ) : (
                <div className="text-sm font-semibold">Permainan selesai.</div>
              )}
              <p className="mt-2 text-xs text-muted">
                <b>{STREET[s.street][0]}:</b> {STREET[s.street][1]}
              </p>
            </div>
          </div>
        </div>
      </div>
      <aside className="flex w-full flex-col gap-3 xl:w-72">
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <button className="flex w-full items-center justify-between text-sm font-semibold text-highlighted" onClick={() => setShowRank(!showRank)}>
            🏅 Urutan kekuatan tangan
            <Icon name="chevron-down" className={cx('size-4 transition', showRank && 'rotate-180')} />
          </button>
          {showRank && (
            <ol className="mt-2 flex flex-col gap-1 text-xs">
              {RANKING.map(([name, d], i) => (
                <li key={name} className={cx('flex justify-between gap-2 rounded px-1', s.myHand?.startsWith(name.split(' ')[0]) && 'bg-primary/15 font-semibold text-primary')}>
                  <span>
                    {i + 1}. {name}
                  </span>
                  <span className="text-muted">{d}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <Log items={s.log} className="max-h-72 rounded-xl bg-elevated/20 p-2 ring-1 ring-default xl:max-h-none xl:flex-1" />
      </aside>
    </div>
  );
}
