'use client';
// ================================================================
// catur-board.tsx — Papan catur 3D: klik bidak → petak tujuan sah menyala → klik tujuan (promosi: pilih bidak).
// Hitam melihat papan dari sisinya (dibalik). Skak = raja merah, langkah terakhir disorot, riwayat notasi, tawaran remis.
// Bidak meluncur melengkung (kuda melompat, benteng ikut saat rokade); makan = animasi acak (tendang, tebas pedang,
// timpa tembus papan, dilahap, disambar petir, diluncurkan) — pilihannya dari nomor langkah, jadi sama di semua layar.
// Jam catur & seri turnamen: warna bergantian tiap game (state.white = kursi pemegang Putih; turn/winner = warna).
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx, useToast } from '@/components/ui';
import type { BoardProps } from './board-props';
import { beep, Board3D, Log, Players, TurnBanner, useNow } from './common';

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
  players: { name: string }[];
  white: number;
  clock: [number, number] | null;
  clockAt: number;
  now: number;
  match: { games: number; score: [number, number]; results: string[] };
  matchOver: boolean;
  forfeit: number | null;
}

/** Animasi makan: [nama, kata, bunyi]. */
const KILLS = [
  ['kick', 'DUAK!', [[180, 0.08, 'square'], [120, 0.15, 'sawtooth']]],
  ['slash', 'SRING!', [[1800, 0.05, 'sawtooth'], [900, 0.12, 'triangle']]],
  ['crush', 'BRAK!', [[90, 0.25, 'square'], [60, 0.3, 'sawtooth']]],
  ['eat', 'NYAM!', [[300, 0.07, 'sine'], [420, 0.07, 'sine'], [300, 0.1, 'sine']]],
  ['zap', 'DZZT!', [[1200, 0.05, 'square'], [80, 0.35, 'sawtooth']]],
  ['launch', 'WUSSS!', [[200, 0.1, 'triangle'], [700, 0.25, 'triangle'], [1400, 0.2, 'sine']]],
] as const;
type Kill = { kind: (typeof KILLS)[number][0]; word: string; at: number; p: string; dir: number; id: number };
const fmtClock = (ms: number) => {
  const t = Math.max(0, ms);
  const m = Math.floor(t / 60_000);
  const sec = Math.floor(t / 1000) % 60;
  return t < 10_000 ? `${sec}.${Math.floor(t / 100) % 10}` : `${m}:${String(sec).padStart(2, '0')}`;
};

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

/** Korban yang dimakan langkah terakhir: petak tujuan, atau petak di belakangnya (en passant). */
function victim(before: string[], m: Move): { at: number; p: string } | null {
  if (before[m.to]) return { at: m.to, p: before[m.to] };
  const pc = before[m.from];
  if (pc?.toLowerCase() === 'p' && m.from % 8 !== m.to % 8) {
    const at = Math.floor(m.from / 8) * 8 + (m.to % 8);
    return before[at] ? { at, p: before[at] } : null;
  }
  return null;
}

/** Lapisan animasi makan di atas petak korban (di luar grid ber-overflow-hidden, jadi boleh terbang keluar papan). */
function KillFx({ k, pos }: { k: Kill; pos: (i: number) => { c: number; r: number } }) {
  const { c, r } = pos(k.at);
  const pc = <Piece p={k.p} className="text-[8.5vw] sm:text-5xl" />;
  const box = 'absolute inset-0 flex items-center justify-center';
  return (
    <div className="pointer-events-none absolute z-20" style={{ left: `${c * 12.5}%`, top: `${r * 12.5}%`, width: '12.5%', height: '12.5%' }} aria-hidden>
      <div className="cap-anim absolute inset-0" style={{ '--dir': k.dir } as React.CSSProperties}>
        {k.kind === 'kick' && (
          <>
            <div className={box} style={{ animationName: 'cap-kick' }}>{pc}</div>
            <div className={cx(box, 'text-[6vw] sm:text-4xl')} style={{ animationName: 'cap-foot' }}>🦶</div>
          </>
        )}
        {k.kind === 'slash' && (
          <>
            <div className={box} style={{ animationName: 'cap-half-a', clipPath: 'polygon(0 0,100% 0,0 100%)' }}>{pc}</div>
            <div className={box} style={{ animationName: 'cap-half-b', clipPath: 'polygon(100% 0,100% 100%,0 100%)' }}>{pc}</div>
            <div className="absolute left-[-20%] top-1/2 h-[6%] w-[140%] origin-left rotate-45 rounded-full bg-gradient-to-r from-transparent via-white to-sky-200 shadow-[0_0_12px_4px_rgba(186,230,253,.9)]" style={{ animationName: 'cap-slash' }} />
            <div className={cx(box, 'text-[5vw] sm:text-3xl')} style={{ animationName: 'cap-crack' }}>⚔️</div>
          </>
        )}
        {k.kind === 'crush' && (
          <>
            <div className={box} style={{ animationName: 'cap-crush', transformOrigin: '50% 100%' }}>{pc}</div>
            <div className="absolute inset-[-25%] rounded-full border-4 border-dashed border-stone-900/70" style={{ animationName: 'cap-crack' }} />
            <div className={cx(box, 'text-[6vw] sm:text-4xl')} style={{ animationName: 'cap-crack' }}>💥</div>
          </>
        )}
        {k.kind === 'eat' && (
          <>
            <div className={box} style={{ animationName: 'cap-eat' }}>{pc}</div>
            <div className={cx(box, 'text-[7vw] sm:text-5xl')} style={{ animationName: 'cap-crack' }}>😋</div>
          </>
        )}
        {k.kind === 'zap' && (
          <>
            <div className={box} style={{ animationName: 'cap-zap' }}>{pc}</div>
            <div className={cx(box, 'text-[8vw] sm:text-5xl')} style={{ animationName: 'cap-bolt' }}>⚡</div>
            {[-60, -20, 20, 60].map((ax) => (
              <span key={ax} className="absolute left-1/2 top-1/2 size-[10%] rounded-full bg-stone-700" style={{ animationName: 'cap-ash', '--ax': `${ax}%` } as React.CSSProperties} />
            ))}
          </>
        )}
        {k.kind === 'launch' && (
          <>
            <div className={box} style={{ animationName: 'cap-launch' }}>{pc}</div>
            <div className={cx(box, 'text-[5vw] sm:text-3xl')} style={{ animationName: 'cap-crack' }}>✨</div>
          </>
        )}
        <div className="absolute left-1/2 top-0 whitespace-nowrap text-sm font-black text-yellow-300 [-webkit-text-stroke:1px_#7c2d12] sm:text-2xl" style={{ animationName: 'cap-word' }}>
          {k.word}
        </div>
      </div>
    </div>
  );
}

function Clock({ ms, active, name, white }: { ms: number; active: boolean; name: string; white: boolean }) {
  const low = ms < 10_000;
  return (
    <div className={cx('flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 ring-1 transition', active ? (low ? 'bg-error/20 ring-error' : 'bg-primary/15 ring-primary') : 'bg-elevated/40 ring-default')}>
      <span className="flex min-w-0 items-center gap-1 truncate text-sm">
        <Piece p={white ? 'K' : 'k'} className="text-lg" />
        {name}
      </span>
      <span className={cx('font-mono text-lg font-bold tabular-nums', low && active ? 'animate-pulse text-error' : 'text-highlighted')}>{fmtClock(ms)}</span>
    </div>
  );
}

export default function CaturBoard({ view, act }: BoardProps<CView>) {
  const s = view.state;
  const toast = useToast();
  const seats = view.room.Seats;
  const me = view.me;
  const myColour = me < 0 ? -1 : me === s.white ? 0 : 1;
  const seatOf = (colour: number) => (colour === 0 ? s.white : 1 - s.white);
  const over = s.winner !== null || !!s.draw;
  const mine = !over && s.turn === myColour;
  const flip = myColour === 1;
  const [sel, setSel] = useState<number | null>(null);
  const [promo, setPromo] = useState<{ from: number; to: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [kill, setKill] = useState<Kill | null>(null);
  const now = useNow(!!s.clock && !over);

  const n = s.history.length;
  const game = s.match.results.length + (over ? 0 : 1);
  // pilihan direset setiap ada langkah baru; papan sebelumnya disimpan untuk mencari bidak yang dimakan
  const [seen, setSeen] = useState({ n, game, b: s.b });
  if (seen.n !== n || seen.game !== game) {
    const m = s.last;
    const v = m && seen.game === game && n === seen.n + 1 ? victim(seen.b, m) : null;
    setSeen({ n, game, b: s.b });
    setSel(null);
    setPromo(null);
    if (v) {
      const [kind, word] = KILLS[(n * 7 + m!.to) % KILLS.length];
      setKill({ kind, word, ...v, dir: m!.to % 8 >= 4 ? 1 : -1, id: n });
    }
  }
  useEffect(() => {
    if (!kill) return;
    for (const [i, [f, d, t]] of (KILLS.find((x) => x[0] === kill.kind)![2] as readonly (readonly [number, number, OscillatorType])[]).entries())
      setTimeout(() => beep(f, d, t, 0.25), 300 + i * 110);
    const t = setTimeout(() => setKill(null), 1300);
    return () => clearTimeout(t);
  }, [kill]);
  const prev = useRef(n);
  useEffect(() => {
    if (n !== prev.current) beep(s.check ? 880 : n % 2 ? 520 : 440, 0.07, 'triangle');
    prev.current = n;
  }, [n, s.check]);
  // jam: sisa waktu dihitung dari waktu server saat view diterima + waktu lokal yang lewat sejak itu
  const [recv, setRecv] = useState({ v: s.now, at: now });
  if (recv.v !== s.now || (!recv.at && now)) setRecv({ v: s.now, at: now });
  const timeLeft = (c: number) => {
    if (!s.clock) return 0;
    if (over || c !== s.turn) return s.clock[c];
    return s.clock[c] - (s.now - s.clockAt) - (recv.at && now ? now - recv.at : 0);
  };

  const send = async (type: string, payload?: Record<string, unknown>) => {
    setBusy(true);
    await act(type, payload).catch((e: Error) => toast(e.message, 'error'));
    setBusy(false);
  };
  const targets = sel === null ? [] : s.moves.filter((m) => m.from === sel).map((m) => m.to);
  const click = (i: number) => {
    if (!mine || busy) return;
    const own = s.b[i] && (s.b[i] === s.b[i].toUpperCase() ? 0 : 1) === myColour;
    if (sel !== null && targets.includes(i)) {
      if (s.moves.some((m) => m.from === sel && m.to === i && m.promo)) return setPromo({ from: sel, to: i });
      setSel(null);
      return void send('move', { from: sel, to: i });
    }
    setSel(own && s.moves.some((m) => m.from === i) ? i : null);
  };
  const kingInCheck = s.check ? s.b.indexOf(s.turn === 0 ? 'K' : 'k') : -1;
  const cells = flip ? [...Array(64).keys()].reverse() : [...Array(64).keys()];
  const pos = (i: number) => {
    const d = flip ? 63 - i : i;
    return { c: d % 8, r: Math.floor(d / 8) };
  };
  // animasi gerak: bidak di petak tujuan meluncur dari petak asal; rokade → benteng ikut
  const slides = new Map<number, { from: number; hop: boolean }>();
  if (s.last) {
    const m = s.last;
    slides.set(m.to, { from: m.from, hop: s.b[m.to]?.toLowerCase() === 'n' });
    if (s.b[m.to]?.toLowerCase() === 'k' && Math.abs((m.to % 8) - (m.from % 8)) === 2) {
      const row = Math.floor(m.to / 8) * 8;
      const right = m.to % 8 === 6;
      slides.set(row + (right ? 5 : 3), { from: row + (right ? 7 : 0), hop: false });
    }
  }
  const material = (k: 0 | 1) => s.captured[k].reduce((a, p) => a + VAL[p.toLowerCase()], 0);
  const lead = material(0) - material(1);
  const series = s.match.games > 1;
  const name = (seat: number) => seats[seat]?.name ?? '';
  const matchWinner = s.forfeit !== null ? 1 - s.forfeit : s.match.score[0] === s.match.score[1] ? null : s.match.score[0] > s.match.score[1] ? 0 : 1;
  const top = flip ? 0 : 1; // warna yang duduk di atas papan

  let text = mine ? (s.check ? 'Rajamu diskak! Selamatkan raja.' : 'Giliranmu — klik bidak, lalu petak tujuan yang menyala') : undefined;
  if (over) text = undefined;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center gap-4 p-3 sm:p-6 lg:flex-row lg:items-start landscape:max-lg:flex-row landscape:max-lg:items-start">
      <div className="flex w-full flex-1 flex-col gap-2">
        {s.clock && <Clock ms={timeLeft(top)} active={!over && s.turn === top} name={s.players[top]?.name} white={top === 0} />}
        <Board3D tilt={28} className="relative mx-auto w-full max-w-[min(92vw,620px)] rounded-2xl bg-gradient-to-b from-amber-900 to-stone-900 p-2 shadow-2xl sm:p-3 landscape:max-lg:max-w-[min(80vh,92vw)]">
          <div className="relative">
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
                const slide = slides.get(i);
                const from = slide && pos(slide.from);
                const to = pos(i);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => click(i)}
                    aria-label={`${sq(i)}${p ? ` ${NAME[p.toLowerCase()]} ${p === p.toUpperCase() ? 'putih' : 'hitam'}` : ''}`}
                    className={cx('relative flex aspect-square items-center justify-center', dark ? 'bg-[#b58863]' : 'bg-[#f0d9b5]', mine && 'cursor-pointer', slide && 'z-10')}
                  >
                    {last && <span className="absolute inset-0 bg-yellow-300/45" />}
                    {sel === i && <span className="absolute inset-0 bg-sky-400/50" />}
                    {kingInCheck === i && <span className="absolute inset-0 animate-pulse bg-[radial-gradient(circle,rgba(239,68,68,.95),rgba(239,68,68,.2)_70%)]" />}
                    {edgeCol && <span className={cx('absolute left-0.5 top-0 text-[9px] font-bold sm:text-[11px]', dark ? 'text-[#f0d9b5]' : 'text-[#b58863]')}>{8 - r}</span>}
                    {edgeRow && <span className={cx('absolute bottom-0 right-0.5 text-[9px] font-bold sm:text-[11px]', dark ? 'text-[#f0d9b5]' : 'text-[#b58863]')}>{'abcdefgh'[c]}</span>}
                    {p && (
                      <span
                        key={`${p}-${n}-${game}`}
                        className={cx('absolute inset-0 flex items-center justify-center', from && 'chess-move', slide?.hop && 'chess-hop')}
                        style={from ? ({ '--dx': from.c - to.c, '--dy': from.r - to.r } as React.CSSProperties) : undefined}
                      >
                        <Piece p={p} className="text-[8.5vw] sm:text-5xl" />
                      </span>
                    )}
                    {target && <span className={cx('absolute rounded-full', p ? 'inset-[6%] ring-4 ring-black/30' : 'size-[30%] bg-black/25')} />}
                  </button>
                );
              })}
            </div>
            {kill && <KillFx key={kill.id} k={kill} pos={pos} />}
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
                      <Piece p={myColour === 0 ? q.toUpperCase() : q} className="text-4xl" />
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
        {s.clock && <Clock ms={timeLeft(1 - top)} active={!over && s.turn === 1 - top} name={s.players[1 - top]?.name} white={top === 1} />}
      </div>

      <aside className="flex w-full flex-col gap-3 lg:w-72 landscape:max-lg:w-72 landscape:max-lg:shrink-0">
        {series && (
          <div className="rounded-xl bg-gradient-to-r from-amber-500/20 to-primary/10 p-3 ring-1 ring-amber-500/40">
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              🏆 Turnamen · Game {Math.min(game || 1, s.match.games)} dari {s.match.games}
            </div>
            <div className="mt-1 flex items-center justify-between text-sm font-semibold text-highlighted">
              <span className="truncate">{name(0)}</span>
              <span className="font-mono text-lg">{s.match.score[0] / 2} – {s.match.score[1] / 2}</span>
              <span className="truncate text-end">{name(1)}</span>
            </div>
            {s.match.results.length > 0 && <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-muted">{s.match.results.map((r, i) => <span key={i} className="rounded bg-default/60 px-1.5">G{i + 1}: {r}</span>)}</div>}
          </div>
        )}
        {!over && <TurnBanner mine={mine} name={s.players[s.turn]?.name ?? ''} text={text} />}
        {over && (
          <div className="rounded-xl bg-elevated p-3 text-center">
            <div className="text-lg font-bold text-highlighted">{s.winner !== null ? `♚ ${s.players[s.winner]?.name} menang` : '🤝 Remis'}</div>
            <div className="text-sm text-muted">{s.reason}</div>
            {series && s.matchOver && (
              <div className="mt-2 text-base font-bold text-amber-600 dark:text-amber-400">
                {matchWinner === null ? 'Turnamen berakhir seri' : `🏆 Juara turnamen: ${name(matchWinner)}`}
              </div>
            )}
            {!s.matchOver && me >= 0 && (
              <Button size="sm" className="mt-2" icon="play" loading={busy} onClick={() => send('next')}>
                Game berikutnya (warna bertukar)
              </Button>
            )}
          </div>
        )}
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <Players
            seats={seats}
            turn={over ? null : seatOf(s.turn)}
            me={me}
            extra={(i) => {
              const c = i === s.white ? 0 : 1;
              return (
                <span className="flex items-center gap-1 text-xs text-muted">
                  <Piece p={c === 0 ? 'K' : 'k'} className="text-xl" />
                  {c === 0 ? 'Putih' : 'Hitam'}
                  {(c === 0 ? lead : -lead) > 0 && <b className="text-success">+{Math.abs(lead)}</b>}
                </span>
              );
            }}
          />
          {([0, 1] as const).map((k) =>
            s.captured[k].length ? (
              <div key={k} className="mt-1 flex flex-wrap items-center gap-0.5 text-xs text-muted">
                <span className="me-1">{s.players[k]?.name} memakan:</span>
                {s.captured[k].map((p, j) => (
                  <Piece key={j} p={p} className="text-lg" />
                ))}
              </div>
            ) : null,
          )}
        </div>
        {!over && me >= 0 && (
          <div className="flex flex-wrap gap-2">
            {s.offer !== null && s.offer !== myColour ? (
              <>
                <span className="w-full text-sm font-medium text-warning">{s.players[s.offer]?.name} menawarkan remis.</span>
                <Button size="sm" loading={busy} onClick={() => send('accept')}>
                  Terima remis
                </Button>
                <Button size="sm" variant="soft" color="neutral" loading={busy} onClick={() => send('decline')}>
                  Tolak
                </Button>
              </>
            ) : (
              <Button size="sm" variant="soft" color="neutral" icon="hand" disabled={s.offer !== null} loading={busy} onClick={() => send('offer')}>
                {s.offer === myColour ? 'Menunggu jawaban remis…' : 'Tawarkan remis'}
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
