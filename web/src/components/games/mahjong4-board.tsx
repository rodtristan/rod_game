'use client';
// ================================================================
// mahjong4-board.tsx — Meja Mahjong 4 pemain: tembok 68 tumpukan (titik bongkar), buangan tiap pemain, upacara dadu
// (angin → bongkar tembok → bagi 4-4-4 + 1/2), rak tanganmu (klik pilih, klik lagi buang), panel klaim berbatas waktu.
// Posisi duduk relatif: kamu di bawah, pemain berikutnya (searah jarum jam) di kiri, lalu atas, lalu kanan.
// ================================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, cx, Icon, useToast } from '@/components/ui';
import type { BoardProps } from './board-props';
import { beep, Board3D, Dice, Log, useNow } from './common';
import { MjTile, tileName } from './pieces';

interface Meld {
  kind: 'chow' | 'pong' | 'kong' | 'ckong';
  tiles: string[];
}
interface MPlayer {
  name: string;
  color: string;
  wind: number | null;
  hand: string[];
  handCount: number;
  melds: Meld[];
  discards: string[];
  flowers: string[];
  score: number;
  seatRoll: [number, number] | null;
}
type Opt = 'win' | 'kong' | 'pong' | 'chow';
interface MView {
  phase: 'seat' | 'break' | 'turn' | 'claim' | 'handEnd' | 'over';
  players: MPlayer[];
  order: number[];
  hand: number;
  hands: number;
  dealer: number;
  round: number;
  streak: number;
  robbing: boolean;
  nextDraw: number | null;
  liveLeft: number;
  front: number;
  back: number;
  breakRoll: [number, number] | null;
  breakAt: { side: number; stack: number } | null;
  deal: { seat: number; n: number }[];
  dealSeq: number;
  turn: number;
  drawn: string | null;
  last: { seat: number; tile: string } | null;
  claims: Record<string, { decided: boolean }>;
  until: number;
  result: { winner: number | null; from: number | null; self: boolean; fan: { name: string; n: number }[]; points: number; hand: string[]; melds: Meld[]; flowers: string[] } | null;
  dice: [number, number];
  rollSeq: number;
  log: { seq: number; t: string }[];
  mine: { claim: { opts: Opt[]; chows: string[][] } | null; canWin: boolean; kongs: string[] } | null;
}

const WIND = ['東', '南', '西', '北'];
const WIND_NAME = ['Timur', 'Selatan', 'Barat', 'Utara'];
const OPT_LABEL: Record<Opt, string> = { win: '🀄 MENANG', kong: 'KONG 杠', pong: 'PONG 碰', chow: 'CHI 吃' };
const OPT_HELP: Record<Opt, string> = {
  win: 'ubin ini melengkapi tanganmu!',
  kong: 'kamu punya 3 ubin sama → jadi 4 (ambil ubin pengganti)',
  pong: 'kamu punya 2 ubin sama → jadi set 3',
  chow: 'lengkapi urutan 3 angka (hanya dari buangan pemain sebelummu)',
};
// sudut papan nama per posisi relatif (bawah, kiri, atas, kanan)
const CORNER = ['bottom-[1%] left-[1%]', 'top-[1%] left-[1%]', 'top-[1%] right-[1%]', 'bottom-[1%] right-[1%]'];

// Ubin meld dipipihkan ke baris flex induk supaya lebar % dihitung dari baris itu.
function MeldTiles({ melds, tile }: { melds: Meld[]; tile: string }) {
  return melds.flatMap((m, k) =>
    m.tiles.map((t, j) => (
      <MjTile key={`${k}-${j}`} t={m.kind === 'ckong' && (j === 0 || j === 3) ? '??' : t} className={cx(tile, 'shrink-0', j === 0 && 'ms-[1.5%]')} />
    )),
  );
}

export default function Mahjong4Board({ view, act }: BoardProps<MView>) {
  const s = view.state;
  const toast = useToast();
  const meSeat = view.me;
  const me = s.players[meSeat];
  const now = useNow(s.phase !== 'over');
  const [sel, setSel] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const left = Math.max(0, Math.ceil((s.until - now) / 1000));

  // animasi pembagian: jalan bila dealSeq baru (atau tangan baru saja dibagi saat halaman dibuka)
  const fresh = s.phase === 'turn' && s.players.every((p) => p.discards.length === 0 && p.melds.length === 0) && s.turn === s.dealer;
  const [seenDeal, setSeenDeal] = useState(fresh ? s.dealSeq - 1 : s.dealSeq);
  const [dealStep, setDealStep] = useState<number | null>(null);
  if (s.dealSeq !== seenDeal && s.deal.length) {
    setSeenDeal(s.dealSeq);
    setDealStep(0);
  }
  useEffect(() => {
    if (dealStep === null) return;
    if (dealStep >= s.deal.length) {
      const t = setTimeout(() => setDealStep(null), 500);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      beep(500 + dealStep * 20, 0.03, 'triangle', 0.02);
      setDealStep(dealStep + 1);
    }, 260);
    return () => clearTimeout(t);
  }, [dealStep, s.deal.length]);
  const dealing = dealStep !== null;
  const dealtTo = (seat: number) => (dealing ? s.deal.slice(0, dealStep!).reduce((n, d) => n + (d.seat === seat ? d.n : 0), 0) : null);

  const myTurn = s.phase === 'turn' && s.turn === meSeat && !dealing;
  const claim = s.phase === 'claim' ? s.mine?.claim : null;
  const prevAlert = useRef(false);
  useEffect(() => {
    const alert = myTurn || !!claim;
    if (alert && !prevAlert.current) beep(claim ? 990 : 780, 0.1, 'triangle', 0.05);
    prevAlert.current = alert;
  }, [myTurn, claim]);
  // pilihan ubin direset saat giliran berganti
  const [selKey, setSelKey] = useState(`${s.turn}-${s.phase}`);
  if (selKey !== `${s.turn}-${s.phase}`) {
    setSelKey(`${s.turn}-${s.phase}`);
    setSel(null);
  }

  const send = async (type: string, payload?: Record<string, unknown>) => {
    setBusy(true);
    await act(type, payload).catch((e: Error) => toast(e.message, 'error'));
    setBusy(false);
    setSel(null);
  };

  const ordered = s.order.length === 4;
  const rel = (i: number) => (ordered && meSeat >= 0 ? (s.order.indexOf(i) - s.order.indexOf(meSeat) + 4) % 4 : (i - Math.max(0, meSeat) + 4) % 4);
  const windOf = (p: MPlayer) => (p.wind === null ? null : p.wind);

  // tembok: cincin 68 tumpukan; sisi k = di depan order[k]
  const ring = new Array<number>(72).fill(2); // 144 ubin = 72 tumpukan, 18 per sisi
  if (s.breakAt) {
    const b = s.breakAt.side * 18 + (18 - s.breakAt.stack);
    const front = dealing ? s.deal.slice(0, dealStep!).reduce((n, d) => n + d.n, 0) : s.front;
    for (let k = 0; k < front; k++) ring[(b + Math.floor(k / 2)) % 72]--;
    for (let k = 0; k < s.back; k++) ring[(b - 1 - Math.floor(k / 2) + 72) % 72]--;
  }
  const breakIdx = s.breakAt ? s.breakAt.side * 18 + (18 - s.breakAt.stack) : -1;

  // susunan pribadi rak: ubin yang masih ada tetap di posisinya, ubin baru masuk di kanan (hanya di browser ini)
  const [arr, setArr] = useState<string[]>([]);
  const myHand = useMemo(() => me?.hand ?? [], [me?.hand]);
  const arranged = useMemo(() => {
    const left = [...myHand];
    const out: string[] = [];
    for (const t of arr) {
      const i = left.indexOf(t);
      if (i >= 0) out.push(...left.splice(i, 1));
    }
    return [...out, ...left];
  }, [arr, myHand]);
  const shownHand = dealing ? myHand.slice(0, dealtTo(meSeat) ?? myHand.length) : arranged;
  const drawnIdx = myTurn && s.drawn ? arranged.lastIndexOf(s.drawn) : -1;
  // seret ubin di rak untuk menyusun (mouse & sentuh); klik biasa tetap memilih / membuang
  const drag = useRef<{ k: number; x: number; y: number; moved: boolean } | null>(null);
  const [dragK, setDragK] = useState<number | null>(null);
  const onRackMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || dealing) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-k]');
    const to = el ? Number(el.dataset.k) : -1;
    if (to >= 0 && to !== d.k) {
      const next = [...arranged];
      next.splice(to, 0, ...next.splice(d.k, 1));
      setArr(next);
      setSel(null);
      d.k = to;
    }
    setDragK(d.k);
  };
  const onRackUp = () => {
    setDragK(null);
    setTimeout(() => (drag.current = null)); // klik (sesudah pointerup) perlu tahu apakah tadi menyeret
  };
  const sortHand = () => setArr([...arranged].sort((a, b) => 'mpsz'.indexOf(a[0]) * 10 + Number(a[1]) - ('mpsz'.indexOf(b[0]) * 10 + Number(b[1]))));

  // ── teks penjelas di atas rak ──
  let hint: React.ReactNode;
  if (s.phase === 'seat')
    hint = me?.seatRoll ? 'Menunggu pemain lain melempar dadu…' : '🎲 Lempar 2 dadu: angka tertinggi menjadi Timur (bandar). Nilai sama dilempar ulang.';
  else if (s.phase === 'break')
    hint = s.dealer === meSeat ? '🎲 Kamu bandar! Lempar dadu: jumlahnya menentukan tembok mana & tumpukan ke berapa yang dibongkar.' : `Menunggu bandar ${s.players[s.dealer].name} melempar dadu untuk membongkar tembok…`;
  else if (dealing) hint = `🀫 Membagi ubin: ${s.deal[Math.min(dealStep!, s.deal.length - 1)] ? `${s.players[s.deal[Math.min(dealStep!, s.deal.length - 1)].seat].name} mengambil ${s.deal[Math.min(dealStep!, s.deal.length - 1)].n} ubin` : ''} (4-4-4 searah jarum jam, lalu 1 untuk 3 pemain & 2 untuk bandar)`;
  else if (claim)
    hint = s.robbing
      ? `📣 ${s.players[s.last!.seat].name} menambah kong ${tileName(s.last!.tile)} — ubin itu melengkapi tanganmu, RAMPOK untuk menang! (${left} dtk)`
      : `📣 ${s.players[s.last!.seat].name} membuang ${tileName(s.last!.tile)} — kamu bisa mengklaimnya! (${left} dtk)`;
  else if (myTurn)
    hint = s.mine?.canWin ? '🀄 Tanganmu LENGKAP — tekan MENANG!' : `⏰ Giliranmu (${left} dtk): klik satu ubin untuk memilih, klik lagi (atau tombol Buang) untuk membuangnya.${s.drawn ? ' Ubin baru ada di paling kanan.' : ''} Seret ubin untuk menyusun.`;
  else if (s.phase === 'claim' && s.nextDraw !== null)
    hint = s.nextDraw === meSeat ? `🀫 ${s.players[s.last!.seat].name} membuang ${tileName(s.last!.tile)} — kamu mengambil ubin dalam ${left} dtk (atau tekan Ambil ubin).` : `${s.players[s.last!.seat].name} membuang ${tileName(s.last!.tile)} — ${s.players[s.nextDraw].name} mengambil ubin sebentar lagi…`;
  else if (s.phase === 'claim') hint = `Menunggu pemain lain memutuskan klaim atas ${tileName(s.last!.tile)}…`;
  else if (s.phase === 'turn') hint = `Giliran ${s.players[s.turn].name} (${WIND_NAME[s.players[s.turn].wind ?? 0]})…`;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-3 sm:p-5 xl:flex-row">
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          {s.hand > 0 && (
            <span className="rounded-full bg-elevated px-3 py-1">
              🀄 Tangan {s.hand}/{s.hands}
            </span>
          )}
          {s.breakAt && <span className="rounded-full bg-elevated px-3 py-1">🧱 Sisa tembok {s.liveLeft}</span>}
          {ordered && (
            <span className="rounded-full bg-elevated px-3 py-1">
              👑 Bandar: {s.players[s.dealer].name} ({WIND[s.players[s.dealer].wind ?? 0]})
            </span>
          )}
          <span className="rounded-full bg-elevated px-3 py-1">
            Angin putaran: {WIND[s.round ?? 0]} {WIND_NAME[s.round ?? 0]}
            {s.streak > 0 && ` · bandar bertahan ×${s.streak}`}
          </span>
        </div>

        {/* ── meja ── */}
        <Board3D tilt={30} className="relative mx-auto aspect-square w-full max-w-[min(92vw,720px)] rounded-3xl bg-[radial-gradient(circle_at_50%_45%,#15803d,#14532d_65%,#052e16)] shadow-[inset_0_0_50px_rgba(0,0,0,.55)] ring-[12px] ring-amber-900">
          {s.players.map((p, i) => {
            const r = rel(i);
            const sideK = ordered ? s.order.indexOf(i) : -1;
            const handN = dealtTo(i) ?? p.handCount;
            return (
              <div key={i} className="pointer-events-none absolute inset-0" style={{ transform: `rotate(${r * 90}deg)` }}>
                {/* tangan lawan (punggung ubin) + meld */}
                {r !== 0 && (
                  <div className="absolute bottom-[1%] left-[14%] flex w-[72%] items-end justify-center">
                    {Array.from({ length: Math.min(14, handN) }, (_, k) => (
                      <MjTile key={k} t="??" className="w-[4.6%] shrink-0" />
                    ))}
                    <MeldTiles melds={p.melds} tile="w-[4.6%]" />
                  </div>
                )}
                {r === 0 && p.melds.length > 0 && (
                  <div className="absolute bottom-[1%] left-[22%] flex w-[56%] justify-center">
                    <MeldTiles melds={p.melds} tile="w-[5.5%]" />
                  </div>
                )}
                {/* tembok di depan pemain ini */}
                {sideK >= 0 && s.breakAt && (
                  <div className="absolute bottom-[10.5%] left-[21%] flex w-[58%]">
                    {Array.from({ length: 18 }, (_, j) => {
                      const idx = sideK * 18 + j;
                      const h = ring[idx];
                      return (
                        <div key={j} className="relative w-[5.55%] px-[0.3%]">
                          {idx === breakIdx && <span className="absolute -top-[120%] left-0 text-[9px] text-yellow-300">▼</span>}
                          <div className={cx('aspect-[3/4] rounded-[2px] transition-opacity duration-300', h === 0 ? 'opacity-0' : 'bg-emerald-700 ring-1 ring-emerald-950/60', h === 2 && 'shadow-[0_3px_0_#d6cdb6,0_4px_0_#166534]')} />
                        </div>
                      );
                    })}
                  </div>
                )}
                {/* buangan */}
                <div className="absolute left-[33%] top-[64%] flex w-[34%] flex-wrap content-start">
                  {p.discards.map((t, k) => (
                    <div key={k} className="w-[12.5%] p-[0.4%]">
                      <MjTile t={t} glow={!s.robbing && s.last?.seat === i && k === p.discards.length - 1 && (s.phase === 'claim' || s.phase === 'turn')} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {/* papan nama di sudut */}
          {s.players.map((p, i) => {
            const r = rel(i);
            const turn = (s.phase === 'turn' && s.turn === i) || (s.phase === 'claim' && s.claims[i] && !s.claims[i].decided);
            const w = windOf(p);
            return (
              <div key={`n${i}`} className={cx('absolute z-20 flex max-w-[30%] items-center gap-1.5 rounded-xl bg-zinc-900/85 px-2 py-1 text-white shadow-lg ring-2', CORNER[r], turn ? 'ring-yellow-400' : 'ring-white/10')}>
                {w !== null && (
                  <span className={cx('flex size-7 shrink-0 items-center justify-center rounded-md font-serif text-lg font-black', w === 0 ? 'bg-red-600' : 'bg-zinc-700')} title={`Angin ${WIND_NAME[w]}`}>
                    {WIND[w]}
                  </span>
                )}
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-xs font-semibold">
                    {s.dealer === i && ordered && '👑 '}
                    {p.name}
                    {i === meSeat && ' (kamu)'}
                  </div>
                  <div className="text-[11px] text-amber-300">
                    {w !== null ? WIND_NAME[w] : 'angin ?'} · {p.score} poin
                  </div>
                  {p.flowers?.length > 0 && (
                    <div className="mt-0.5 flex gap-px" title={`${p.flowers.length} bunga dibuka`}>
                      {p.flowers.map((f) => (
                        <MjTile key={f} t={f} className="w-3.5" />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* tengah: dadu / upacara */}
          <div className="absolute inset-[34%] flex flex-col items-center justify-center gap-1 text-center text-white">
            {s.phase !== 'seat' && s.breakRoll && (
              <>
                <div className="flex gap-2">
                  <Dice value={s.dice[0]} seq={s.rollSeq} size={30} />
                  <Dice value={s.dice[1]} seq={s.rollSeq} size={30} />
                </div>
                <div className="text-[11px] text-white/80">
                  Bongkar: tembok {WIND_NAME[s.players[s.order[s.breakAt!.side]].wind ?? 0]}, tumpukan ke-{s.breakAt!.stack}
                </div>
              </>
            )}
            {s.phase === 'break' && <div className="text-xs font-semibold text-yellow-300">Bandar {s.players[s.dealer].name} melempar dadu…</div>}
          </div>

          {/* upacara penentuan angin */}
          {s.phase === 'seat' && (
            <div className="absolute inset-[12%] z-30 flex flex-col items-center justify-center gap-3 rounded-2xl bg-black/55 p-3 text-white backdrop-blur-sm">
              <div className="text-center text-sm font-bold">🎲 Penentuan angin & bandar</div>
              <div className="grid w-full grid-cols-2 gap-2">
                {s.players.map((p, i) => (
                  <div key={i} className={cx('flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-white/10 p-1.5 sm:flex-nowrap sm:p-2', !p.seatRoll && 'animate-pulse')}>
                    <span className="size-3 rounded-full" style={{ background: p.color }} />
                    <span className="min-w-0 flex-1 basis-[calc(100%-1.25rem)] truncate text-xs sm:basis-auto">{p.name}</span>
                    {p.seatRoll ? (
                      <span className="flex items-center gap-1">
                        <Dice value={p.seatRoll[0]} seq={s.rollSeq} size={20} />
                        <Dice value={p.seatRoll[1]} seq={s.rollSeq} size={20} />
                        <b className="w-5 text-right">{p.seatRoll[0] + p.seatRoll[1]}</b>
                      </span>
                    ) : (
                      <span className="text-[11px] text-white/60">belum</span>
                    )}
                  </div>
                ))}
              </div>
              <div className="text-center text-[11px] text-white/75">Tertinggi = 東 Timur (bandar) → 南 Selatan → 西 Barat → 北 Utara, searah jarum jam.</div>
            </div>
          )}

          {/* hasil tangan */}
          {(s.phase === 'handEnd' || s.phase === 'over') && s.result && (
            <div className="absolute inset-[8%] z-30 flex animate-pop flex-col items-center justify-center gap-2 overflow-y-auto rounded-2xl bg-zinc-950/85 p-4 text-center text-white shadow-2xl backdrop-blur">
              {s.result.winner === null ? (
                <div className="text-lg font-bold">🀫 Tembok habis — seri</div>
              ) : (
                <>
                  <div className="text-lg font-bold">
                    🀄 {s.players[s.result.winner].name} MENANG {s.result.self ? '(ambil sendiri)' : `dari ${s.result.fan.some((f) => f.name === 'Rampok kong') ? 'kong' : 'buangan'} ${s.players[s.result.from!].name}`}
                  </div>
                  <div className="flex flex-wrap justify-center gap-1">
                    {s.result.melds.map((m, k) => (
                      <div key={`m${k}`} className="flex rounded ring-2 ring-amber-400/60">
                        {m.tiles.map((t, j) => (
                          <MjTile key={j} t={t} className="w-7" />
                        ))}
                      </div>
                    ))}
                    <div className="flex">
                      {s.result.hand.map((t, j) => (
                        <MjTile key={j} t={t} className="w-7" />
                      ))}
                    </div>
                    {s.result.flowers.length > 0 && (
                      <div className="flex rounded ring-2 ring-pink-400/60" title="Bunga">
                        {s.result.flowers.map((f) => (
                          <MjTile key={f} t={f} className="w-6" />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-center gap-1 text-xs">
                    {s.result.fan.map((f, k) => (
                      <span key={k} className="rounded-full bg-amber-500/20 px-2 py-0.5 text-amber-200">
                        {f.name} +{f.n}
                      </span>
                    ))}
                  </div>
                  <div className="text-sm">
                    {Math.min(13, s.result.fan.reduce((n, f) => n + f.n, 0))} fan{s.result.fan.reduce((n, f) => n + f.n, 0) > 13 && ' (batas)'} × 8 = <b>{s.result.points} poin</b> {s.result.self ? 'dari tiap lawan' : `× 3 dibayar ${s.players[s.result.from!].name}`}
                  </div>
                </>
              )}
              {s.phase === 'handEnd' && (
                <Button size="sm" icon="play" loading={busy} onClick={() => send('next')}>
                  Tangan berikutnya ({left})
                </Button>
              )}
            </div>
          )}
        </Board3D>

        {/* ── rak tanganmu ── */}
        <div className="mx-auto mt-4 max-w-4xl rounded-2xl bg-elevated/50 p-3 ring-1 ring-default">
          {hint && <div className={cx('mb-2 rounded-lg px-3 py-2 text-sm font-medium', myTurn || claim || (s.phase === 'seat' && !me?.seatRoll) || (s.phase === 'break' && s.dealer === meSeat) ? 'bg-success/15 text-success' : 'bg-elevated text-muted')}>{hint}</div>}

          {claim && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-warning/10 p-2 ring-1 ring-warning/30">
              <MjTile t={s.last!.tile} className="w-10" glow />
              {claim.opts.map((o) =>
                o === 'chow' ? (
                  claim.chows.map((use) => (
                    <Button key={use.join()} size="sm" variant="soft" loading={busy} onClick={() => send('chow', { use })} title={OPT_HELP.chow}>
                      CHI 吃 {[...use, s.last!.tile].sort().map((t) => t[1]).join('-')}
                    </Button>
                  ))
                ) : (
                  <Button key={o} size="sm" color={o === 'win' ? 'primary' : 'neutral'} variant={o === 'win' ? 'solid' : 'soft'} loading={busy} onClick={() => send(o)} title={OPT_HELP[o]}>
                    {OPT_LABEL[o]}
                  </Button>
                ),
              )}
              <Button size="sm" variant="ghost" color="neutral" loading={busy} onClick={() => send('pass')}>
                Lewati
              </Button>
              <span className="ms-auto h-1.5 w-24 overflow-hidden rounded bg-black/10">
                <span className="block h-full bg-warning transition-[width] duration-300" style={{ width: `${Math.min(100, (left / 12) * 100)}%` }} />
              </span>
              <p className="w-full text-xs text-muted">{claim.opts.map((o) => `${OPT_LABEL[o]}: ${OPT_HELP[o]}`).join(' · ')}</p>
            </div>
          )}

          {(s.phase === 'seat' && me && !me.seatRoll) || (s.phase === 'break' && s.dealer === meSeat) ? (
            <Button size="md" icon="dices" loading={busy} className="mb-3 animate-bounce" onClick={() => send('roll')}>
              Lempar dadu
            </Button>
          ) : null}

          {me && (
            <div className="flex flex-wrap items-end gap-3">
              {me.melds.length > 0 && (
                <div className="flex gap-1">
                  {me.melds.map((m, k) => (
                    <div key={k} className="flex rounded ring-2 ring-amber-500/50" title={m.kind.toUpperCase()}>
                      {m.tiles.map((t, j) => (
                        <MjTile key={j} t={t} className="w-7 sm:w-8" />
                      ))}
                    </div>
                  ))}
                </div>
              )}
              {/* HP: rak 2 baris (ubin besar, mudah disentuh); layar lebih lebar: 1 baris */}
              <div className="flex min-w-0 flex-1 flex-wrap items-end gap-y-4 pb-1 pt-4 sm:flex-nowrap sm:overflow-x-auto" onPointerMove={onRackMove} onPointerUp={onRackUp} onPointerCancel={onRackUp}>
                {shownHand.map((t, k) => (
                  <div
                    key={`${k}-${t}`}
                    data-k={k}
                    onPointerDown={(e) => !dealing && (drag.current = { k, x: e.clientX, y: e.clientY, moved: false })}
                    className={cx(k === drawnIdx && 'ms-3', 'relative cursor-grab touch-none transition-opacity', dragK === k && 'opacity-50')}
                  >
                    {k === drawnIdx && <span className="absolute -top-4 left-0 text-[10px] font-bold text-success">baru</span>}
                    <MjTile
                      t={t}
                      className="w-11"
                      selected={sel === k}
                      onClick={
                        myTurn
                          ? () => {
                              if (drag.current?.moved) return;
                              if (sel === k) void send('discard', { tile: t });
                              else setSel(k);
                            }
                          : undefined
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {me && !dealing && myHand.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
              <Button size="xs" variant="soft" color="neutral" icon="arrow-up-down" onClick={sortHand}>
                Urutkan
              </Button>
              <span>Seret ubin di rak untuk menyusun set sesukamu.</span>
              {s.nextDraw === meSeat && (
                <Button size="sm" icon="hand" className="ms-auto" loading={busy} onClick={() => send('draw')}>
                  Ambil ubin ({left})
                </Button>
              )}
            </div>
          )}

          {myTurn && (
            <div className="mt-2 flex flex-wrap gap-2">
              {s.mine?.canWin && (
                <Button icon="trophy" loading={busy} onClick={() => send('win')}>
                  MENANG
                </Button>
              )}
              {s.mine?.kongs.map((t) => (
                <Button key={t} variant="soft" loading={busy} onClick={() => send('kong', { tile: t })}>
                  KONG {tileName(t)}
                </Button>
              ))}
              <Button variant={sel === null ? 'ghost' : 'solid'} color={sel === null ? 'neutral' : 'primary'} icon="arrow-down" disabled={sel === null} loading={busy} onClick={() => sel !== null && send('discard', { tile: arranged[sel] })}>
                {sel === null ? 'Pilih ubin untuk dibuang' : `Buang ${tileName(arranged[sel])}`}
              </Button>
            </div>
          )}
        </div>
      </div>

      <aside className="flex w-full flex-col gap-3 xl:w-72">
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-highlighted">
            <Icon name="trophy" className="size-4 text-warning" /> Skor
          </div>
          <ul className="flex flex-col gap-1 text-sm">
            {(ordered ? s.order : s.players.map((_, i) => i)).map((i) => (
              <li key={i} className={cx('flex items-center gap-2 rounded px-1', i === meSeat && 'bg-primary/10')}>
                <span className="w-5 text-center font-serif font-black">{s.players[i].wind !== null ? WIND[s.players[i].wind!] : '?'}</span>
                <span className="flex-1 truncate">{s.players[i].name}</span>
                <b>{s.players[i].score}</b>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl bg-elevated/40 p-3 text-xs text-muted ring-1 ring-default">
          <b className="text-highlighted">Tangan menang</b> = 4 set + 1 pasang (atau 7 pasang).
          <div className="mt-1.5 flex items-center gap-1">
            <MjTile t="s3" className="w-5" />
            <MjTile t="s4" className="w-5" />
            <MjTile t="s5" className="w-5" />
            <span className="ms-1">urut</span>
            <MjTile t="z7" className="ms-2 w-5" />
            <MjTile t="z7" className="w-5" />
            <MjTile t="z7" className="w-5" />
            <span className="ms-1">pung</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1">
            <MjTile t="p9" className="w-5" />
            <MjTile t="p9" className="w-5" />
            <span className="ms-1">pasang</span>
          </div>
        </div>
        <Log items={s.log} className="max-h-72 rounded-xl bg-elevated/20 p-2 ring-1 ring-default xl:max-h-none xl:flex-1" />
      </aside>
    </div>
  );
}
