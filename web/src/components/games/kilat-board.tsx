'use client';
// ================================================================
// kilat-board.tsx — Meja Kartu Kilat: lawan di busur atas (jumlah kartu, skor, tombol Tangkap!), dek & tumpukan buangan
// di tengah (warna aktif + arah putaran), kartumu di bawah (yang bisa dimainkan terangkat), seruan "Kilat!", pemilih warna,
// panel tantangan +4, hasil babak. Aturan di api/src/modules/games/engines/kilat.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx, Icon, useToast } from '@/components/ui';
import { fmtNumber } from '@/lib/format';
import type { BoardProps } from './board-props';
import { beep, Board3D, Log, useNow } from './common';

type KColor = 'r' | 'y' | 'g' | 'b';
interface KPlayer {
  name: string;
  color: string;
  hand?: string[];
  handCount: number;
  score: number;
  called: boolean;
  drawCard: string | null;
}
interface KView {
  players: KPlayer[];
  pile: string[];
  pileCount: number;
  deckCount: number;
  color: KColor;
  dir: 1 | -1;
  turn: number;
  dealer: number;
  phase: 'play' | 'color' | 'challenge' | 'handEnd' | 'over';
  drawn: string | null;
  pendingCall: number | null;
  challenge: { from: number; to: number; prev: KColor } | null;
  until: number;
  hand: number;
  target: number;
  result: { winner: number; points: number; hands: string[][] } | null;
  lastPlay: { seat: number; card: string; seq: number } | null;
  winner: number | null;
  mine: { playable: string[] } | null;
  log: { seq: number; t: string }[];
}

const HEX: Record<string, string> = { r: '#dc2626', y: '#eab308', g: '#16a34a', b: '#2563eb', x: '#18181b' };
const CNAME: Record<string, string> = { r: 'Merah', y: 'Kuning', g: 'Hijau', b: 'Biru' };
const COLORS: KColor[] = ['r', 'y', 'g', 'b'];
const val = (c: string) => c.slice(1);
const points = (c: string) => (c[0] === 'x' ? 50 : /[SRD]/.test(val(c)) ? 20 : Number(val(c)));
function cardName(c: string) {
  if (c === 'xW') return 'Pilih Warna';
  if (c === 'xF') return '+4 Pilih Warna';
  const v = val(c);
  return `${v === 'S' ? 'Lewati' : v === 'R' ? 'Balik' : v === 'D' ? '+2' : v} ${CNAME[c[0]].toLowerCase()}`;
}

/** Lingkaran 4 warna (kartu bebas). */
function Wheel({ cx: x, cy: y, r }: { cx: number; cy: number; r: number }) {
  const q = (k: number) => {
    const a0 = (k * Math.PI) / 2 - Math.PI / 2;
    const a1 = a0 + Math.PI / 2;
    return `M${x},${y} L${x + r * Math.cos(a0)},${y + r * Math.sin(a0)} A${r},${r} 0 0 1 ${x + r * Math.cos(a1)},${y + r * Math.sin(a1)} Z`;
  };
  return <g>{COLORS.map((c, k) => <path key={c} d={q(k)} fill={HEX[c]} />)}</g>;
}

/** Simbol nilai kartu (pusat / sudut). */
function Sym({ v, x, y, size, fill }: { v: string; x: number; y: number; size: number; fill: string }) {
  if (v === 'S')
    return (
      <g stroke={fill} strokeWidth={size * 0.14} fill="none">
        <circle cx={x} cy={y} r={size * 0.36} />
        <line x1={x - size * 0.25} y1={y + size * 0.25} x2={x + size * 0.25} y2={y - size * 0.25} />
      </g>
    );
  if (v === 'R')
    return (
      <g fill={fill}>
        <path d={`M${x - size * 0.42},${y - size * 0.1} h${size * 0.6} v-${size * 0.16} l${size * 0.26},${size * 0.26} l-${size * 0.26},${size * 0.26} v-${size * 0.16} h-${size * 0.6}z`} />
        <path d={`M${x + size * 0.42},${y + size * 0.3} h-${size * 0.6} v${size * 0.16} l-${size * 0.26},-${size * 0.26} l${size * 0.26},-${size * 0.26} v${size * 0.16} h${size * 0.6}z`} transform={`translate(0 ${-size * 0.1})`} />
      </g>
    );
  return (
    <text x={x} y={y} dy="0.35em" textAnchor="middle" fontSize={v.length > 1 ? size * 0.62 : size * 0.8} fontWeight={900} fontFamily="system-ui" fill={fill}>
      {v}
    </text>
  );
}

/** Kartu Kilat (SVG 60×90). '?' = punggung kartu. */
export function KCard({ c, className, dim, lift, onClick, title }: { c: string; className?: string; dim?: boolean; lift?: boolean; onClick?: () => void; title?: string }) {
  const back = c === '?';
  const wild = c[0] === 'x';
  const v = wild ? (c === 'xF' ? '+4' : '') : val(c) === 'D' ? '+2' : val(c);
  const sym = wild ? '' : val(c);
  const color = HEX[c[0]] ?? '#1e3a8a';
  const body = (
    <svg viewBox="0 0 60 90" className="block h-auto w-full drop-shadow-[0_3px_3px_rgba(0,0,0,.35)]" aria-hidden>
      <rect x="1" y="1" width="58" height="88" rx="7" fill="#fff" />
      {back ? (
        <>
          <rect x="4" y="4" width="52" height="82" rx="5" fill="#1e1b4b" />
          <rect x="8" y="8" width="44" height="74" rx="4" fill="none" stroke="#facc15" strokeWidth="1.5" strokeDasharray="3 2" />
          <path d="M33 18 L20 48 H29 L25 72 L41 38 H31 Z" fill="#facc15" />
        </>
      ) : (
        <>
          <rect x="4" y="4" width="52" height="82" rx="5" fill={color} />
          {wild && <Wheel cx={30} cy={45} r={21} />}
          {/* belah ketupat putih di tengah */}
          {!wild && <path d="M30 14 L53 45 L30 76 L7 45 Z" fill="#fff" />}
          {!wild && (sym === 'D' ? <Sym v="+2" x={30} y={45} size={30} fill={color} /> : <Sym v={sym} x={30} y={45} size={30} fill={color} />)}
          {wild && v && <text x="30" y="45" dy="0.35em" textAnchor="middle" fontSize="20" fontWeight={900} fontFamily="system-ui" fill="#fff" stroke="#000" strokeWidth="1.2" paintOrder="stroke">{v}</text>}
          {/* sudut */}
          {!wild && <Sym v={sym === 'D' ? '+2' : sym} x={11} y={13} size={12} fill="#fff" />}
          {!wild && <g transform="rotate(180 49 77)"><Sym v={sym === 'D' ? '+2' : sym} x={49} y={77} size={12} fill="#fff" /></g>}
          {wild && <text x="10" y="13" dy="0.35em" textAnchor="middle" fontSize="9" fontWeight={900} fill="#fff">{v || '★'}</text>}
        </>
      )}
    </svg>
  );
  const cls = cx('shrink-0 transition-transform duration-200', lift && '-translate-y-3', dim && 'opacity-45 saturate-50', onClick && 'cursor-pointer hover:-translate-y-4', className);
  return onClick ? (
    <button type="button" onClick={onClick} title={title} aria-label={title ?? cardName(c)} className={cls}>
      {body}
    </button>
  ) : (
    <div className={cls} title={title}>
      {body}
    </div>
  );
}

const LEGEND: [string, string][] = [
  ['r7', 'Cocokkan warna ATAU angka dengan kartu teratas.'],
  ['gS', 'Lewati: pemain berikutnya kehilangan giliran.'],
  ['bR', 'Balik: arah putaran berbalik (2 pemain = Lewati).'],
  ['yD', '+2: pemain berikutnya ambil 2 & dilewati (tidak bisa ditumpuk).'],
  ['xW', 'Pilih Warna: bisa kapan saja, kamu tentukan warna berikutnya.'],
  ['xF', '+4: hanya sah bila tak punya kartu sewarna. Bisa ditantang!'],
];

export default function KilatBoard({ view, act }: BoardProps<KView>) {
  const s = view.state;
  const meIdx = view.me;
  const me = s.players[meIdx];
  const seats = view.room.Seats;
  const toast = useToast();
  const now = useNow(s.phase !== 'over');
  const [busy, setBusy] = useState(false);
  const [wild, setWild] = useState<string | null>(null);
  const myTurn = s.turn === meIdx && !!me;
  const playable = new Set(s.mine?.playable ?? []);
  const left = Math.max(0, Math.ceil((s.until - now) / 1000));

  const prev = useRef(myTurn);
  useEffect(() => {
    if (myTurn && !prev.current) beep(880, 0.08, 'triangle', 0.04);
    prev.current = myTurn;
  }, [myTurn]);
  const lastSeq = useRef(s.lastPlay?.seq ?? 0);
  useEffect(() => {
    if (s.lastPlay && s.lastPlay.seq !== lastSeq.current) {
      lastSeq.current = s.lastPlay.seq;
      beep(s.lastPlay.card[0] === 'x' ? 520 : 660, 0.05, 'triangle', 0.03);
    }
  }, [s.lastPlay]);

  const send = async (type: string, payload?: Record<string, unknown>) => {
    setBusy(true);
    await act(type, payload).catch((e: Error) => toast(e.message, 'error'));
    setBusy(false);
  };
  const playCard = (c: string, color?: KColor) => {
    if (c[0] === 'x' && !color) return setWild(c);
    setWild(null);
    void send('play', { card: c, color, call: me?.handCount === 2 && me.called });
  };

  // lawan di busur atas, mulai pemain sesudahmu (searah jarum jam)
  const n = s.players.length;
  const base = meIdx >= 0 ? meIdx : 0;
  const others = Array.from({ length: meIdx >= 0 ? n - 1 : n }, (_, k) => (base + (meIdx >= 0 ? k + 1 : k)) % n);
  const posOf = (k: number) => {
    const m = others.length;
    const t = m === 1 ? Math.PI / 2 : Math.PI * (0.92 - (0.84 * k) / (m - 1));
    return { left: `${50 - Math.cos(t) * 40}%`, top: `${46 - Math.sin(t) * 34}%` };
  };
  const top = s.pile[s.pile.length - 1];
  const canCall = !!me && ((myTurn && s.phase === 'play' && me.handCount === 2 && !me.called) || s.pendingCall === meIdx);

  let hint = '';
  if (s.phase === 'handEnd' || s.phase === 'over') hint = '';
  else if (!me) hint = 'Kamu menonton permainan ini.';
  else if (s.phase === 'color' && myTurn) hint = '🎨 Kartu pembuka Pilih Warna — tentukan warna pembuka, lalu kamu main duluan.';
  else if (s.phase === 'challenge' && myTurn)
    hint = `🕵️ ${s.players[s.challenge!.from].name} memainkan +4. Terima (ambil 4, dilewati) atau tantang bila curiga ia masih punya kartu ${CNAME[s.challenge!.prev].toLowerCase()} — kalau benar ia yang ambil 4, kalau salah kamu ambil 6. (${left} dtk)`;
  else if (myTurn && s.drawn) hint = `Kartu yang kamu ambil (${cardName(s.drawn)}) bisa dimainkan — klik kartunya, atau Simpan untuk mengakhiri giliran.`;
  else if (myTurn) hint = playable.size ? `⏰ Giliranmu (${left} dtk): mainkan kartu ${CNAME[s.color].toLowerCase()} / angka-simbol sama, atau kartu bebas. Tidak mau main? Ambil kartu.` : `⏰ Giliranmu (${left} dtk): tidak ada kartu yang cocok — ambil 1 kartu dari dek.`;
  else hint = `Giliran ${s.players[s.turn]?.name}…`;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-3 sm:p-6 xl:flex-row">
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-elevated px-3 py-1">🃏 Babak {s.hand}</span>
          <span className="rounded-full bg-elevated px-3 py-1">🎯 Target {fmtNumber(s.target)} poin</span>
          <span className="flex items-center gap-1.5 rounded-full bg-elevated px-3 py-1">
            Warna aktif <span className="size-3.5 rounded-full ring-2 ring-white" style={{ background: HEX[s.color] }} /> <b>{CNAME[s.color]}</b>
          </span>
          <span className="rounded-full bg-elevated px-3 py-1">{s.dir === 1 ? '↻ searah jarum jam' : '↺ berlawanan jarum jam'}</span>
        </div>

        <div className="px-4 sm:px-0">
          <Board3D tilt={20} className="relative mx-auto aspect-[16/10] w-full max-w-4xl rounded-[2.5rem] bg-[radial-gradient(ellipse_at_50%_45%,#3b0764,#1e1b4b_65%,#0f0a2a)] shadow-[inset_0_0_50px_rgba(0,0,0,.6)] ring-[12px] ring-zinc-800">
            {/* tengah: dek, buangan, warna & arah */}
            <div className="absolute left-1/2 top-[52%] flex -translate-x-1/2 -translate-y-1/2 items-center gap-4 sm:gap-8">
              <button
                type="button"
                disabled={!myTurn || s.phase !== 'play' || !!s.drawn || busy}
                onClick={() => send('draw')}
                className={cx('relative w-12 sm:w-16', myTurn && s.phase === 'play' && !s.drawn && 'animate-pulse')}
                title="Ambil 1 kartu"
              >
                <KCard c="?" className="absolute left-1 top-1 w-full opacity-60" />
                <KCard c="?" className="relative w-full" />
                <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] text-white/70">dek {s.deckCount}</span>
              </button>
              <div className="relative">
                {/* cincin warna aktif + arah putaran */}
                <div className={cx('absolute -inset-5 rounded-full border-4 border-dashed opacity-80 sm:-inset-7', s.dir === 1 ? 'animate-[spin_8s_linear_infinite]' : 'animate-[spin_8s_linear_infinite_reverse]')} style={{ borderColor: HEX[s.color] }} />
                <div className="relative w-14 sm:w-20">
                  {s.pile.slice(-3, -1).map((c, k) => (
                    <KCard key={k} c={c} className="absolute inset-0 w-full" />
                  ))}
                  {top && <KCard key={s.lastPlay?.seq} c={top} className="animate-card relative w-full" />}
                </div>
              </div>
            </div>

            {/* lawan */}
            {others.map((i, k) => {
              const p = s.players[i];
              const turn = s.turn === i && s.phase !== 'handEnd' && s.phase !== 'over';
              return (
                <div key={i} className="absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1" style={posOf(k)}>
                  <div className="flex">
                    {Array.from({ length: Math.min(p.handCount, 8) }, (_, j) => (
                      <KCard key={j} c="?" className={cx('w-5 sm:w-7', j > 0 && '-ms-3 sm:-ms-4')} />
                    ))}
                  </div>
                  <div className={cx('relative flex items-center gap-1.5 rounded-xl bg-zinc-900/85 px-2 py-1 text-white shadow-lg ring-2', turn ? 'ring-yellow-400' : 'ring-white/10')}>
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-black sm:size-7" style={{ background: p.color }}>
                      {seats[i]?.isBot || seats[i]?.auto ? <Icon name="bot" className="size-3.5" /> : p.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="max-w-16 truncate text-[11px] font-semibold sm:max-w-24 sm:text-xs">{p.name}</div>
                      <div className="text-[10px] text-amber-300 sm:text-[11px]">
                        🂠 {p.handCount} · {p.score} poin
                      </div>
                    </div>
                    {s.dealer === i && <span className="absolute -right-2 -top-2 text-sm" title="Bandar">👑</span>}
                    {p.handCount === 1 && p.called && <span className="absolute -left-2 -top-2 rounded-full bg-yellow-400 px-1 text-[10px] font-black text-zinc-900">⚡</span>}
                  </div>
                  {s.pendingCall === i && me && (
                    <Button size="xs" color="error" icon="hand" className="animate-bounce" onClick={() => send('catch', { target: i })}>
                      Tangkap!
                    </Button>
                  )}
                </div>
              );
            })}

            {/* hasil babak */}
            {s.result && (s.phase === 'handEnd' || s.phase === 'over') && (
              <div className="absolute inset-x-[8%] top-1/2 z-20 -translate-y-1/2 rounded-2xl bg-zinc-950/90 p-3 text-white shadow-2xl ring-1 ring-white/10 sm:p-4">
                <div className="text-center text-base font-bold sm:text-lg">
                  🏁 {s.players[s.result.winner].name} menghabiskan kartu! <span className="text-amber-300">+{s.result.points}</span>
                </div>
                <div className="mt-2 flex max-h-40 flex-col gap-1 overflow-y-auto text-xs">
                  {s.result.hands.map((h, i) =>
                    i === s.result!.winner || !h.length ? null : (
                      <div key={i} className="flex flex-wrap items-center gap-1">
                        <span className="w-20 truncate">{s.players[i].name}</span>
                        {h.map((c, j) => (
                          <KCard key={j} c={c} className="w-5" title={`${cardName(c)} = ${points(c)}`} />
                        ))}
                        <b className="ms-auto text-amber-300">{h.reduce((a, c) => a + points(c), 0)}</b>
                      </div>
                    ),
                  )}
                </div>
                {s.phase === 'handEnd' && (
                  <div className="mt-3 text-center">
                    <Button size="sm" icon="play" loading={busy} onClick={() => send('next')}>
                      Babak berikutnya ({left})
                    </Button>
                  </div>
                )}
                {s.phase === 'over' && s.winner !== null && <div className="mt-2 text-center text-lg font-black text-amber-300">🏆 {s.players[s.winner].name} juara!</div>}
              </div>
            )}
          </Board3D>
        </div>

        {/* rak kartumu */}
        <div className="mx-auto mt-4 max-w-4xl rounded-2xl bg-elevated/50 p-3 ring-1 ring-default sm:p-4">
          {hint && <div className={cx('mb-3 rounded-lg px-3 py-2 text-sm', myTurn ? 'bg-primary/10 font-medium text-primary' : 'bg-elevated text-muted')}>{hint}</div>}
          {me && s.phase === 'challenge' && myTurn && (
            <div className="mb-3 flex flex-wrap gap-2">
              <Button color="neutral" variant="soft" loading={busy} onClick={() => send('accept')}>Terima +4</Button>
              <Button color="error" icon="search" loading={busy} onClick={() => send('challenge')}>Tantang!</Button>
            </div>
          )}
          {me && ((s.phase === 'color' && myTurn) || wild) && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">Pilih warna:</span>
              {COLORS.map((c) => (
                <button key={c} type="button" onClick={() => (wild ? playCard(wild, c) : send('color', { color: c }))} className="rounded-full px-4 py-1.5 text-sm font-bold text-white shadow ring-2 ring-white/40 hover:scale-105" style={{ background: HEX[c] }}>
                  {CNAME[c]}
                </button>
              ))}
              {wild && <Button size="xs" variant="ghost" color="neutral" onClick={() => setWild(null)}>Batal</Button>}
            </div>
          )}
          {me && (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">Kartumu ({me.handCount})</span>
                <span className="text-xs text-muted">· {me.score} poin</span>
                <span className="ms-auto" />
                {myTurn && s.drawn && (
                  <Button size="sm" variant="soft" color="neutral" loading={busy} onClick={() => send('pass')}>
                    Simpan
                  </Button>
                )}
                {myTurn && s.phase === 'play' && !s.drawn && (
                  <Button size="sm" variant="soft" icon="plus" loading={busy} onClick={() => send('draw')}>
                    Ambil kartu
                  </Button>
                )}
                <Button size="sm" icon="zap" disabled={!canCall} className={cx(canCall && 'animate-pulse')} onClick={() => send('call')} title="Serukan saat sisa 1 kartu (atau tekan sebelum memainkan kartu kedua terakhir)">
                  Kilat!
                </Button>
              </div>
              <div className="flex flex-wrap gap-1 pt-3 sm:gap-1.5">
                {(me.hand ?? []).map((c, k) => {
                  const ok = myTurn && s.phase === 'play' && playable.has(c);
                  const isDrawn = !!s.drawn && c === s.drawn && k === (me.hand?.lastIndexOf(c) ?? -1);
                  return (
                    <KCard
                      key={`${k}-${c}`}
                      c={c}
                      className={cx('w-12 sm:w-14', isDrawn && 'ring-4 ring-sky-400 rounded-lg')}
                      lift={ok}
                      dim={myTurn && s.phase === 'play' && !ok}
                      onClick={ok && !busy ? () => playCard(c) : undefined}
                      title={`${cardName(c)}${ok ? ' — klik untuk memainkan' : ''}`}
                    />
                  );
                })}
              </div>
              {me.handCount === 1 && me.called && <p className="mt-2 text-xs font-semibold text-warning">⚡ Kamu sudah berseru — satu kartu lagi untuk menang babak!</p>}
            </>
          )}
        </div>
      </div>

      <aside className="flex w-full flex-col gap-3 xl:w-80">
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-highlighted">
            <Icon name="trophy" className="size-4 text-warning" /> Skor (target {s.target})
          </div>
          <ul className="flex flex-col gap-1 text-sm">
            {s.players.map((p, i) => (
              <li key={i} className={cx('flex items-center gap-2 rounded px-1.5', i === meIdx && 'bg-primary/10')}>
                <span className="size-2.5 rounded-full" style={{ background: p.color }} />
                <span className="flex-1 truncate">
                  {p.name}
                  {s.dealer === i && ' 👑'}
                </span>
                <span className="text-xs text-muted">🂠 {p.handCount}</span>
                <b className="w-10 text-right">{p.score}</b>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl bg-elevated/40 p-3 text-xs ring-1 ring-default">
          <b className="text-sm text-highlighted">Kartu & aturan</b>
          <ul className="mt-2 flex flex-col gap-1.5">
            {LEGEND.map(([c, t]) => (
              <li key={c} className="flex items-center gap-2">
                <KCard c={c} className="w-6" />
                <span className="text-muted">{t}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-muted">⚡ Sisa 1 kartu → tekan <b>Kilat!</b> (boleh sebelum memainkan kartu kedua terakhir). Lupa & ditangkap → ambil 2. Poin: angka = nilainya, aksi 20, kartu bebas 50.</p>
        </div>
        <Log items={s.log} className="max-h-72" />
      </aside>
    </div>
  );
}
