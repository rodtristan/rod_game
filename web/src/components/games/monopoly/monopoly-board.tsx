'use client';
// ================================================================
// monopoly-board.tsx — Juragan Nusantara: papan 3D (scene.ts) / 2D / isometrik + pop-up aksi di papan + panel: pemain, aset, log
// Efek dadu, tema peta, skin dadu & suara angka: fx.tsx.
// ================================================================
// Fase server: turn (lempar / kelola / akhiri) · buy · auction · trade · debt · over. Tombol hanya aktif untuk aktor fase;
// server tetap memvalidasi semua aksi (aturan di api/src/modules/games/engines/monopoly.ts).
// ================================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Checkbox, cx, Icon, Modal, Tabs, useToast } from '@/components/ui';
import { fmtMoney, moneyRate, type Currency } from '@/lib/format';
import { useMeta } from '@/lib/use-meta';
import type { BoardProps } from '../board-props';
import { useStoredValue } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { beep, Dice, Log } from '../common';
import { Board2D } from './board-2d';
import { DiceToss, diceWords, FxCanvas, SKINS, skinOf, Skyline, speak, THEMES, tossMs } from './fx';
import { BoardScene, type SceneState, type Tile } from './scene';

interface Offer {
  cash: number;
  tiles: number[];
  cards: number;
}
interface MState extends SceneState {
  players: (SceneState['players'][number] & { cash: number; cards: string[]; jailTurns: number; isBot: boolean; dice?: string })[];
  phase: 'turn' | 'buy' | 'auction' | 'trade' | 'debt' | 'over';
  rolled: boolean;
  again: boolean;
  card: { seq: number; deck: 'chance' | 'community'; text: string; seat: number } | null;
  auction: { tile: number; high: number; bidder: number | null; active: number[]; turn: number } | null;
  trade: { from: number; to: number; give: Offer; get: Offer } | null;
  debt: { seat: number; amount: number; to: number | null; why: string } | null;
  bank: { houses: number; hotels: number };
  pot: number;
  round: number;
  settings: { maxRounds: number; jackpot: boolean; salary: number; auction: boolean; currency?: Currency; map?: string };
  log: { seq: number; t: string }[];
  winner: number | null;
  worth: number[];
}
interface Meta {
  board: Tile[];
  groups: Record<string, string>;
}

const TOKEN_NAMES = ['Bidak', 'Topi', 'Mobil', 'Berlian', 'Cincin', 'Bola'];
const VIEWS = { '3d': ['3D', 'box'], '2d': ['2D', 'square'], iso: ['Iso', 'layers'] } as const;
const NEXT_VIEW: Record<string, keyof typeof VIEWS> = { '3d': '2d', '2d': 'iso', iso: '3d' };
const PHASE_LABEL: Record<MState['phase'], string> = { turn: '', buy: 'memutuskan beli', auction: 'menawar di lelang', trade: 'menjawab tawaran tukar', debt: 'mengumpulkan uang untuk utang', over: '' };

export default function MonopolyBoard({ view, act }: BoardProps<MState>) {
  const meta = useMeta<Meta>('monopoly');
  const s = view.state;
  const cur = s.settings.currency;
  const me = view.me;
  const seats = view.room.Seats;
  const toast = useToast();
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<BoardScene | null>(null);
  const [tileInfo, setTileInfo] = useState<number | null>(null);
  const [card, setCard] = useState<MState['card']>(null);
  const [trading, setTrading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<'aset' | 'log'>('aset');
  const [follow, setFollow] = useState(false);
  const lastCard = useRef(s.card?.seq ?? 0);
  // 2D / iso = papan CSS ringan (tanpa WebGL); pilihan disimpan per perangkat
  const [mode, setMode] = useStoredValue('rodgame.monopoly.view', '3d');
  const flat = mode === '2d' || mode === 'iso';
  const theme = THEMES[s.settings.map ?? ''] ? s.settings.map! : 'klasik';
  const isSuper = !!useSession().me?.permissions.isSuperAdmin;
  const [skin, setSkin] = useStoredValue('rodgame.monopoly.dice', 'klasik');
  const [voice, setVoice] = useStoredValue('rodgame.monopoly.voice', '1');
  const [skinOpen, setSkinOpen] = useState(false);
  const [panel, setPanel] = useState(true);

  // scene 3D dibuat sekali setelah data papan ada (mode 2D: tidak ada WebGL sama sekali)
  useEffect(() => {
    if (!meta || !host.current || flat) return;
    const sc = new BoardScene(host.current, meta.board, meta.groups, setTileInfo, (v) => fmtMoney(cur, v, true));
    sceneRef.current = sc;
    return () => {
      sc.dispose();
      sceneRef.current = null;
    };
  }, [meta, cur, flat]);
  useEffect(() => {
    sceneRef.current?.update(s);
  }, [s, meta, flat]);
  useEffect(() => {
    sceneRef.current?.setFollow(follow ? s.turn : null);
  }, [follow, s.turn]);
  // kartu baru → tampilkan
  useEffect(() => {
    if (s.card && s.card.seq !== lastCard.current) {
      lastCard.current = s.card.seq;
      const c = s.card;
      queueMicrotask(() => setCard(c));
      beep(740, 0.15, 'triangle');
      // tanpa clearTimeout: s.card berganti objek tiap poll → cleanup dulu membatalkan timer dan kartu tak pernah menutup
      setTimeout(() => setCard((x) => (x?.seq === c.seq ? null : x)), 4500);
    }
  }, [s.card]);
  // giliranku → bunyi
  const actor = s.phase === 'auction' ? s.auction?.turn : s.phase === 'trade' ? s.trade?.to : s.phase === 'debt' ? s.debt?.seat : s.turn;
  const myAct = actor === me && s.phase !== 'over';
  const prevMy = useRef(false);
  useEffect(() => {
    if (myAct && !prevMy.current) beep(880, 0.12, 'sine', 0.05);
    prevMy.current = myAct;
  }, [myAct]);
  // selisih uang tiap pemain (sewa, gaji, beli…) → angka +/− melayang di kartu pemain; hilang sendiri lewat animasi CSS
  const cashKey = s.players.map((x) => x.cash).join();
  const prevCash = useRef(cashKey);
  const [delta, setDelta] = useState<{ key: string; d: number[] } | null>(null);
  useEffect(() => {
    const before = prevCash.current.split(',').map(Number);
    prevCash.current = cashKey;
    const d = cashKey.split(',').map((c, i) => Number(c) - (before[i] ?? Number(c)));
    if (d.some(Boolean)) queueMicrotask(() => setDelta({ key: cashKey, d }));
  }, [cashKey]);

  const send = async (type: string, payload?: Record<string, unknown>) => {
    setBusy(type);
    try {
      await act(type, payload);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  // lemparan dadu: setiap rollSeq baru → dadu besar memantul + efek skin pelempar + suara angka saat mendarat
  const [seenRoll, setSeenRoll] = useState(s.rollSeq);
  const [toss, setToss] = useState<{ seq: number; dice: [number, number]; skin: string } | null>(null);
  const [burst, setBurst] = useState<{ seq: number; skin: string; phase: 'roll' | 'land' } | null>(null);
  if (seenRoll !== s.rollSeq) {
    setSeenRoll(s.rollSeq);
    const sk = skinOf(s.players[s.turn]?.dice).id;
    setToss({ seq: s.rollSeq, dice: [s.dice[0], s.dice[1]], skin: sk });
  }
  useEffect(() => {
    if (!toss) return;
    const t = setTimeout(() => setToss(null), tossMs(toss.skin));
    return () => clearTimeout(t);
  }, [toss]);
  const landed = () => {
    if (toss && voice === '1') speak(diceWords(toss.dice[0], toss.dice[1]));
  };
  // efek skin 2D lama hanya bila WebGL tidak tersedia (efek 3D ada di skinfx3d.ts)
  const fallbackFx = (phase: 'roll' | 'land') => toss && setBurst({ seq: toss.seq, skin: toss.skin, phase });
  // pop-up aksi terbuka sendiri saat giliranku
  const [wasMy, setWasMy] = useState(myAct);
  if (wasMy !== myAct) {
    setWasMy(myAct);
    if (myAct) setPanel(true);
  }
  // skin dadu pilihan (disimpan per perangkat) dikirim ke server agar pemain lain melihat efeknya
  const p = s.players[me];
  const serverSkin = p?.dice ?? 'klasik';
  const skinSent = useRef<string | null>(null);
  const live = !!p && !p.out && s.phase !== 'over';
  useEffect(() => {
    if (!live || serverSkin === skin || skinSent.current === skin) return;
    skinSent.current = skin;
    act('dice', { skin }).catch(() => setSkin('klasik'));
  }, [live, serverSkin, skin, act, setSkin]);
  const board = meta?.board ?? [];
  const tileName = (i: number) => board[i]?.name ?? `Petak ${i}`;
  const who = actor != null ? s.players[actor] : undefined;
  const last = s.log.at(-1);

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row landscape:max-lg:flex-row">
      <div className="flex min-h-[62vh] flex-1 flex-col lg:min-h-0 landscape:max-lg:min-h-[calc(100dvh-3rem)]">
      {/* status: siapa yang harus bertindak sekarang + kejadian terbaru (sebelumnya hanya terlihat di log kecil) */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 bg-slate-950 px-3 py-2 text-sm text-white" aria-live="polite">
        {s.phase === 'over' || !who ? (
          <span className="rounded-full bg-amber-500 px-2.5 py-0.5 font-semibold">🏆 Permainan selesai</span>
        ) : (
          <span className={cx('flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold', myAct && 'ring-2 ring-yellow-300')} style={{ background: who.color }}>
            {myAct ? 'Giliranmu' : `Giliran ${who.name}`}
          </span>
        )}
        {s.phase !== 'over' && <span className="text-white/60">{s.phase === 'turn' ? `di ${tileName(s.players[s.turn].pos)}` : PHASE_LABEL[s.phase]}</span>}
        {last && (
          <span key={last.seq} className="animate-pop min-w-0 basis-full truncate font-medium sm:basis-0 sm:flex-1">
            {last.t}
          </span>
        )}
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden" style={{ background: THEMES[theme].bg }}>
        {theme === 'kota' && <Skyline />}
        {flat ? meta && <Board2D board={meta.board} groups={meta.groups} s={s} fmt={(v) => fmtMoney(cur, v, true)} onTile={setTileInfo} iso={mode === 'iso'} theme={theme} /> : <div ref={host} className="absolute inset-0" />}
        <FxCanvas theme={theme} burst={burst} />
        {toss && <DiceToss key={toss.seq} dice={toss.dice} skin={toss.skin} view={flat ? (mode as 'iso' | '2d') : '3d'} cam={() => sceneRef.current?.camera} onLand={landed} onFallback={fallbackFx} />}
        {!meta && <div className="absolute inset-0 flex items-center justify-center text-white/70">Menyiapkan papan…</div>}
        <div className="absolute left-2 top-2 z-40 flex flex-wrap gap-1.5">
          <Button size="xs" variant="solid" color="neutral" icon={VIEWS[NEXT_VIEW[mode] ?? '2d'][1]} onClick={() => setMode(NEXT_VIEW[mode] ?? '2d')} title="Ganti tampilan papan: 3D → 2D → Isometrik">
            {VIEWS[NEXT_VIEW[mode] ?? '2d'][0]}
          </Button>
          <div className="relative">
            <Button size="xs" variant="soft" color="neutral" icon="dices" onClick={() => setSkinOpen((o) => !o)} aria-expanded={skinOpen}>
              {skinOf(skin).name}
            </Button>
            {skinOpen && (
              <div className="absolute left-0 top-full z-50 mt-1 w-64 rounded-xl bg-default p-1.5 shadow-2xl ring-1 ring-default">
                {SKINS.filter((k) => !k.exclusive || isSuper).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      setSkin(k.id);
                      setSkinOpen(false);
                    }}
                    className={cx('flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-elevated', skin === k.id && 'bg-primary/10 ring-1 ring-primary')}
                  >
                    <span className="size-7 shrink-0 rounded-md shadow-inner ring-1 ring-black/10" style={{ background: k.face }} />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-highlighted">
                        {k.name}
                        {k.exclusive && <span className="ms-1 rounded bg-pink-500 px-1 text-[10px] text-white">EKSKLUSIF</span>}
                      </span>
                      <span className="block text-xs text-muted">{k.desc}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <Button size="xs" variant="soft" color="neutral" icon={voice === '1' ? 'volume-2' : 'volume-x'} onClick={() => setVoice(voice === '1' ? '0' : '1')} title="Suara angka dadu" aria-label={voice === '1' ? 'Matikan suara angka dadu' : 'Nyalakan suara angka dadu'} />
          {!flat && (
            <>
              <Button size="xs" variant="soft" color="neutral" icon="refresh-cw" onClick={() => sceneRef.current?.resetView()}>Kamera</Button>
              <Button size="xs" variant="soft" color="neutral" icon="eye" onClick={() => sceneRef.current?.resetView(true)}>Atas</Button>
              <Button size="xs" variant={follow ? 'solid' : 'soft'} color="neutral" icon="user-round" onClick={() => setFollow((f) => !f)}>Ikuti pion</Button>
            </>
          )}
        </div>
        <div className="absolute right-2 top-2 flex flex-col items-end gap-1 text-xs text-white/80">
          <span className="rounded bg-black/40 px-2 py-0.5">Putaran {s.round}{s.settings.maxRounds ? ` / ${s.settings.maxRounds}` : ''}</span>
          <span className="rounded bg-black/40 px-2 py-0.5">🏠 {s.bank.houses} · 🏨 {s.bank.hotels} di bank</span>
          {s.settings.jackpot && <span className="rounded bg-black/40 px-2 py-0.5">🅿️ Jackpot {fmtMoney(s.settings.currency, s.pot)}</span>}
        </div>
        <div className="absolute left-2 top-11 z-30 flex items-center gap-1.5 rounded-xl bg-black/40 p-1.5 backdrop-blur">
          <Dice value={s.dice[0]} seq={s.rollSeq} size={24} />
          <Dice value={s.dice[1]} seq={s.rollSeq} size={24} />
          <span className="px-1 text-base font-bold text-white">{s.dice[0] + s.dice[1]}</span>
        </div>
        {/* pop-up aksi di papan (beli, lelang, tukar, utang, lempar dadu, akhiri giliran) */}
        <div className="absolute inset-x-2 bottom-2 z-40 sm:inset-x-auto sm:right-2 sm:w-[25rem]">
          <div className={cx('overflow-hidden rounded-2xl bg-default/95 shadow-2xl ring-1 backdrop-blur', myAct ? 'ring-2 ring-primary' : 'ring-default')}>
            <button type="button" onClick={() => setPanel((o) => !o)} aria-expanded={panel} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-sm font-semibold text-highlighted">
              <span className="flex items-center gap-1.5">
                <Icon name="gamepad-2" className="size-4" />
                {myAct ? 'Giliranmu — pilih aksi' : 'Aksi'}
                {myAct && <span className="size-2 animate-pulse rounded-full bg-primary" />}
              </span>
              <Icon name="chevron-down" className={cx('size-4 transition', panel && 'rotate-180')} />
            </button>
            {panel && (
              <div className="max-h-[45vh] overflow-y-auto border-t border-default p-3 landscape:max-lg:max-h-[55vh]">
                <Actions s={s} me={me} board={board} groups={meta?.groups ?? {}} busy={busy} send={send} onTrade={() => setTrading(true)} onAssets={() => setTab('aset')} tileName={tileName} />
              </div>
            )}
          </div>
        </div>
        {card && (
          <button onClick={() => setCard(null)} className="absolute inset-0 flex items-center justify-center bg-black/30">
            <div className={cx('animate-card w-72 rounded-2xl p-5 text-left shadow-2xl ring-4 ring-white', card.deck === 'chance' ? 'bg-gradient-to-br from-orange-400 to-rose-500' : 'bg-gradient-to-br from-sky-400 to-indigo-600')}>
              <div className="text-xs font-bold uppercase tracking-widest text-white/80">{card.deck === 'chance' ? '❓ Kartu Peluang' : '🎁 Kartu Dana Umum'}</div>
              <div className="mt-3 rounded-xl bg-white p-4 text-base font-semibold text-zinc-800">{card.text}</div>
              <div className="mt-2 text-xs text-white/80">diambil {s.players[card.seat]?.name} · ketuk untuk menutup</div>
            </div>
          </button>
        )}
      </div>
      </div>

      {/* panel */}
      <aside className="flex w-full shrink-0 flex-col border-default bg-default lg:w-[24rem] lg:border-s landscape:max-lg:w-64 landscape:max-lg:overflow-y-auto landscape:max-lg:border-s">
        <ul className="grid grid-cols-2 gap-1.5 border-b border-default p-2 sm:grid-cols-3 lg:grid-cols-2">
          {s.players.map((pl, i) => (
            <li key={i} className={cx('relative flex items-center gap-2 rounded-lg p-2', i === actor && s.phase !== 'over' ? 'bg-primary/10 ring-2 ring-primary' : 'ring-1 ring-default', pl.out && 'opacity-40')}>
              {delta?.d[i] ? (
                <span key={delta.key} className={cx('animate-delta pointer-events-none absolute right-1.5 top-1 rounded bg-default px-1 text-xs font-black shadow', delta.d[i] > 0 ? 'text-success' : 'text-error')}>
                  {delta.d[i] > 0 ? '+' : '−'}
                  {fmtMoney(cur, Math.abs(delta.d[i]), true)}
                </span>
              ) : null}
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: pl.color }} title={TOKEN_NAMES[i % 6]}>
                {seats[i]?.isBot || seats[i]?.auto ? <Icon name="bot" className="size-4" /> : pl.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className={cx('truncate text-xs font-semibold text-highlighted', pl.out && 'line-through')}>
                  {pl.name}
                  {i === me && <span className="text-primary"> (kamu)</span>}
                </div>
                <div className="text-xs font-bold text-success">{fmtMoney(s.settings.currency, pl.cash)}</div>
                <div className="truncate text-[10px] text-muted">
                  aset {fmtMoney(s.settings.currency, s.worth?.[i] ?? 0)}
                  {pl.inJail && ' · 🔒'}
                  {pl.cards.length > 0 && ` · 🎫${pl.cards.length}`}
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className="px-2 pt-2">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'aset', label: 'Asetku', icon: 'building-2' },
              { value: 'log', label: 'Log', icon: 'history' },
            ]}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {tab === 'aset' && p && <Assets s={s} me={me} board={board} groups={meta?.groups ?? {}} send={send} busy={busy} />}
          {tab === 'log' && <Log items={s.log} className="max-h-[60vh]" />}
        </div>
      </aside>

      {tileInfo !== null && meta && <TileModal tile={board[tileInfo]} s={s} groups={meta.groups} onClose={() => setTileInfo(null)} />}
      {trading && meta && <TradeModal s={s} me={me} board={board} onClose={() => setTrading(false)} send={send} />}
    </div>
  );
}

function Actions({ s, me, board, groups, busy, send, onTrade, onAssets, tileName }: { s: MState; me: number; board: Tile[]; groups: Record<string, string>; busy: string | null; send: (t: string, p?: Record<string, unknown>) => void; onTrade: () => void; onAssets: () => void; tileName: (i: number) => string }) {
  const p = s.players[me];
  const rate = moneyRate(s.settings.currency);
  const [bid, setBid] = useState(''); // teks mentah: dibulatkan / dibatasi saat kirim, bukan per ketikan
  if (me < 0) return <p className="text-sm text-muted">Kamu menonton permainan ini.</p>;
  if (s.phase === 'over') return <p className="text-center text-lg font-bold text-highlighted">🏆 {s.winner !== null ? `${s.players[s.winner].name} menang!` : 'Selesai'}</p>;
  if (p.out) return <p className="text-sm text-muted">Kamu sudah bangkrut — tetap bisa menonton.</p>;
  const turnName = s.players[s.turn]?.name;

  if (s.phase === 'buy') {
    const t = board[s.players[s.turn].pos];
    return (
      <div className="flex flex-col gap-3">
        <TileCard tile={t} s={s} board={board} groups={groups} buyer={s.turn} mine={s.turn === me} />
        {s.turn === me ? (
          <div className="grid grid-cols-2 gap-2">
            <Button icon="hand-coins" loading={busy === 'buy'} disabled={p.cash < (t?.price ?? 0)} onClick={() => send('buy')}>
              Beli {fmtMoney(s.settings.currency, t?.price)}
            </Button>
            <Button variant="soft" color="neutral" icon="gavel" loading={busy === 'decline'} onClick={() => send('decline')}>
              {s.settings.auction ? 'Tolak / lelang' : 'Tolak'}
            </Button>
          </div>
        ) : (
          <p className="text-center text-sm text-muted">{turnName} sedang memutuskan…</p>
        )}
      </div>
    );
  }

  if (s.phase === 'auction' && s.auction) {
    const a = s.auction;
    const min = a.high + 1;
    const val = Math.max(Math.round(Number(bid) / rate) || 0, min);
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-xl bg-amber-500/10 p-3 ring-1 ring-amber-500/40">
          <div className="text-xs font-semibold uppercase text-amber-600">🔨 Lelang</div>
          <div className="text-lg font-bold text-highlighted">{tileName(a.tile)}</div>
          <div className="text-sm">
            Tawaran tertinggi: <b>{fmtMoney(s.settings.currency, a.high)}</b> {a.bidder !== null && `oleh ${s.players[a.bidder].name}`}
          </div>
          <div className="mt-1 text-xs text-muted">Masih ikut: {a.active.map((i) => s.players[i].name).join(', ')}</div>
        </div>
        {a.turn === me ? (
          <>
            <div className="flex flex-wrap gap-1.5">
              {[10, 50, 100].map((d) => (
                <Button key={d} size="xs" variant="soft" onClick={() => setBid(String((a.high + d) * rate))}>
                  +{fmtMoney(s.settings.currency, d, true)}
                </Button>
              ))}
              {/* input dalam mata uang tampilan; dikirim ke server dalam dolar */}
              <input type="number" min={min * rate} max={p.cash * rate} step={rate} value={bid} placeholder={String(min * rate)} onChange={(e) => setBid(e.target.value)} className="w-36 rounded-md bg-default px-2 py-1 text-sm ring ring-inset ring-accented" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button icon="gavel" loading={busy === 'bid'} disabled={val > p.cash} onClick={() => (send('bid', { amount: val }), setBid(''))}>
                Tawar {fmtMoney(s.settings.currency, val)}
              </Button>
              <Button variant="soft" color="neutral" loading={busy === 'pass'} onClick={() => send('pass')}>
                Mundur
              </Button>
            </div>
          </>
        ) : (
          <p className="text-center text-sm text-muted">Giliran {s.players[a.turn].name} menawar…</p>
        )}
      </div>
    );
  }

  if (s.phase === 'trade' && s.trade) {
    const t = s.trade;
    const desc = (o: Offer) => [o.cash ? fmtMoney(s.settings.currency, o.cash) : '', ...o.tiles.map(tileName), o.cards ? `${o.cards} kartu bebas penjara` : ''].filter(Boolean).join(', ') || 'tidak ada';
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-xl bg-sky-500/10 p-3 text-sm ring-1 ring-sky-500/40">
          <div className="text-xs font-semibold uppercase text-sky-600">🤝 Tawaran tukar</div>
          <p className="mt-1">
            <b>{s.players[t.from].name}</b> memberi: {desc(t.give)}
          </p>
          <p>
            <b>{s.players[t.to].name}</b> memberi: {desc(t.get)}
          </p>
        </div>
        {t.to === me && (
          <div className="grid grid-cols-2 gap-2">
            <Button icon="check" loading={busy === 'accept'} onClick={() => send('accept')}>Terima</Button>
            <Button variant="soft" color="error" icon="x" loading={busy === 'reject'} onClick={() => send('reject')}>Tolak</Button>
          </div>
        )}
        {t.from === me && (
          <Button variant="soft" color="neutral" loading={busy === 'cancel'} onClick={() => send('cancel')}>
            Batalkan tawaran
          </Button>
        )}
        {t.to !== me && t.from !== me && <p className="text-center text-sm text-muted">Menunggu jawaban {s.players[t.to].name}…</p>}
      </div>
    );
  }

  if (s.phase === 'debt' && s.debt) {
    const d = s.debt;
    if (d.seat !== me) return <p className="text-center text-sm text-muted">{s.players[d.seat].name} sedang mengumpulkan uang untuk membayar {fmtMoney(s.settings.currency, d.amount)}…</p>;
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-xl bg-error/10 p-3 text-sm ring-1 ring-error/40">
          <div className="font-semibold text-error">💸 Kamu berutang {fmtMoney(s.settings.currency, d.amount)}</div>
          <p className="mt-1 text-muted">
            untuk {d.why}
            {d.to !== null ? ` ke ${s.players[d.to].name}` : ''}. Uangmu {fmtMoney(s.settings.currency, p.cash)} — jual bangunan / gadai properti di tab <b>Asetku</b>, atau tawarkan tukar.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button icon="hand-coins" loading={busy === 'payDebt'} disabled={p.cash < d.amount} onClick={() => send('payDebt')}>Bayar</Button>
          <Button variant="soft" color="error" icon="flag" loading={busy === 'bankrupt'} onClick={() => confirm('Nyatakan bangkrut? Semua asetmu berpindah ke penagih.') && send('bankrupt')}>
            Bangkrut
          </Button>
        </div>
      </div>
    );
  }

  // fase turn
  if (s.turn !== me)
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted">
        <span className="size-3 animate-ping rounded-full" style={{ background: s.players[s.turn]?.color }} />
        <p>
          Menunggu <b style={{ color: s.players[s.turn]?.color }}>{turnName}</b> jalan…
        </p>
        <p className="text-xs">Sambil menunggu: lihat tab Asetku, atau klik petak di papan untuk melihat harga & sewa.</p>
      </div>
    );
  const canRoll = !s.rolled || s.again;
  const STEPS = ['Lempar dadu', 'Kelola aset (opsional)', 'Akhiri giliran'];
  return (
    <div className="flex flex-col gap-3">
      <div className="text-center">
        <div className="text-base font-bold text-highlighted">{p.inJail && !s.rolled ? '🔒 Kamu di penjara' : canRoll ? (s.again ? '🎲 Dadu ganda! Lempar lagi' : '🎲 Giliranmu') : '✅ Dadu sudah dilempar'}</div>
        <div className="text-xs text-muted">Kamu di {tileName(p.pos)} · uang {fmtMoney(s.settings.currency, p.cash)}</div>
      </div>
      {/* langkah giliran: yang menyala = yang bisa dilakukan sekarang */}
      <ol className="grid grid-cols-3 gap-1 text-center text-[11px] leading-tight">
        {STEPS.map((l, k) => (
          <li key={l} className={cx('rounded-lg px-1 py-1.5', (canRoll ? k === 0 : k > 0) ? 'bg-primary/15 font-semibold text-primary ring-1 ring-primary/40' : 'bg-elevated text-muted')}>
            {k + 1}. {l}
          </li>
        ))}
      </ol>
      {p.inJail && !s.rolled && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="soft" icon="hand-coins" loading={busy === 'payBail'} disabled={p.cash < 50} onClick={() => send('payBail')}>Bayar {fmtMoney(s.settings.currency, 50)}</Button>
          <Button variant="soft" icon="key-round" loading={busy === 'useCard'} disabled={!p.cards.length} onClick={() => send('useCard')}>Pakai kartu</Button>
          <p className="col-span-2 text-xs text-muted">Atau lempar dadu: ganda = bebas. Percobaan ke-{p.jailTurns + 1} dari 3.</p>
        </div>
      )}
      {canRoll ? (
        <Button size="md" icon="dices" loading={busy === 'roll'} onClick={() => send('roll')} className="py-3 text-base shadow-lg shadow-primary/30">
          Lempar dadu
        </Button>
      ) : (
        <Button size="md" icon="check" loading={busy === 'end'} onClick={() => send('end')} className="py-3 text-base shadow-lg shadow-primary/30">
          Akhiri giliran
        </Button>
      )}
      <Button variant="soft" color="neutral" icon="arrow-left-right" onClick={onTrade}>
        Tawarkan tukar ke pemain lain
      </Button>
      {fullGroups(s, board, me).length > 0 ? (
        <Button variant="soft" icon="building-2" onClick={onAssets}>
          Bangun rumah / hotel ({fullGroups(s, board, me).length} grup siap)
        </Button>
      ) : (
        <p className="text-xs text-muted">
          🏗️ Ingin membangun rumah? Kuasai dulu <b>semua kota satu warna</b>, lalu bangun di tab{' '}
          <button type="button" onClick={onAssets} className="font-semibold text-primary underline">
            Asetku
          </button>
          . Klik petak di papan untuk melihat harga & sewanya.
        </p>
      )}
    </div>
  );
}

/** Grup kota yang semua kotanya milik `seat` (syarat membangun). */
const fullGroups = (s: MState, board: Tile[], seat: number) =>
  [...new Set(board.filter((t) => t.type === 'property' && s.props[t.i]?.owner === seat).map((t) => t.group!))].filter((g) => board.every((t) => t.group !== g || s.props[t.i]?.owner === seat));

function Assets({ s, me, board, groups, send, busy }: { s: MState; me: number; board: Tile[]; groups: Record<string, string>; send: (t: string, p?: Record<string, unknown>) => void; busy: string | null }) {
  const cur = s.settings.currency;
  const p = s.players[me];
  const mine = board.filter((t) => s.props[t.i]?.owner === me);
  const myTurn = s.turn === me && s.phase === 'turn';
  const canManage = myTurn || (s.phase === 'debt' && s.debt?.seat === me);
  const keys = [...new Set(mine.map((t) => t.group ?? t.type))];
  const ready = fullGroups(s, board, me).length > 0;
  return (
    <div className="flex flex-col gap-3">
      {/* aturan bangun ditulis gamblang (sebelumnya hanya ikon + tanpa penjelasan) — sama dengan validasi engine */}
      <details className="rounded-lg bg-elevated px-3 py-2 text-xs text-muted" open={!ready}>
        <summary className="cursor-pointer font-semibold text-highlighted">🏗️ Cara membangun rumah & hotel</summary>
        <ol className="mt-1.5 list-decimal space-y-1 ps-4">
          <li>Kuasai <b>semua kota satu warna</b> (beli, menang lelang, atau tukar). Sewa dasarnya langsung ×2.</li>
          <li>Saat <b>giliranmu</b>, tekan <b>Bangun rumah</b> di kota grup itu — boleh sebelum atau sesudah lempar dadu.</li>
          <li>Bangun <b>merata</b>: tiap kota segrup harus punya jumlah rumah sama sebelum ditambah lagi.</li>
          <li>Setelah 4 rumah, bangun sekali lagi jadi <b>🏨 hotel</b> (sewa tertinggi).</li>
        </ol>
      </details>
      {!canManage && mine.length > 0 && <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">Tombol aktif saat giliranmu (atau saat berutang).</p>}
      {!mine.length && <p className="py-6 text-center text-sm text-muted">Belum punya properti. Beli kota saat mendarat di petak yang belum dimiliki.</p>}
      {keys.map((g) => {
        const all = board.filter((t) => (t.group ?? t.type) === g);
        const own = all.filter((t) => s.props[t.i]?.owner === me);
        const city = all[0]?.type === 'property';
        const full = own.length === all.length;
        const minH = Math.min(...all.map((t) => s.props[t.i]?.houses ?? 0));
        const pawned = all.some((t) => s.props[t.i]?.mortgaged);
        const ownerOf = (i: number) => (s.props[i]?.owner != null ? s.players[s.props[i].owner!].name : 'belum dibeli');
        return (
          <div key={g} className="overflow-hidden rounded-xl ring-1 ring-default">
            <div className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-white" style={{ background: groups[g] ?? '#64748b' }}>
              {g === 'station' ? 'Transportasi' : g === 'utility' ? 'Utilitas' : 'Grup kota'} · {own.length}/{all.length}
              {full && city && <Badge className="ms-auto bg-white/25 text-white">Grup penuh ★ bisa bangun</Badge>}
            </div>
            {city && !full && (
              <p className="bg-elevated/60 px-3 py-1.5 text-xs text-muted">
                🔒 Belum bisa bangun. Kuasai juga:{' '}
                {all
                  .filter((t) => s.props[t.i]?.owner !== me)
                  .map((t) => `${t.name} (${ownerOf(t.i)})`)
                  .join(', ')}
              </p>
            )}
            <ul className="divide-y divide-(--ui-border)">
              {own.map((t) => {
                const pr = s.props[t.i];
                const rent = t.rent && (pr.houses ? t.rent[pr.houses] : t.rent[0] * (full ? 2 : 1));
                const why = pawned ? 'Tebus dulu kota segrup yang digadaikan' : pr.houses >= 5 ? 'Sudah hotel (maksimal)' : pr.houses > minH ? 'Bangun merata: tambah dulu di kota lain segrup' : p.cash < (t.house ?? 0) ? 'Uang tidak cukup' : (pr.houses === 4 ? s.bank.hotels < 1 : s.bank.houses < 1) ? 'Stok bank habis' : null;
                return (
                  <li key={t.i} className="flex flex-col gap-1.5 px-3 py-2">
                    <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <div className={cx('truncate text-sm font-medium text-highlighted', pr.mortgaged && 'line-through opacity-60')}>{t.name}</div>
                      <div className="text-xs text-muted">
                        {pr.mortgaged ? 'digadaikan — tidak menarik sewa' : pr.houses === 5 ? '🏨 hotel' : pr.houses ? '🏠'.repeat(pr.houses) : 'tanpa bangunan'}
                        {rent && !pr.mortgaged ? ` · sewa ${fmtMoney(cur, rent)}` : ''}
                      </div>
                    </div>
                    {pr.mortgaged ? (
                      <Button size="xs" variant="soft" title={`Tebus ${fmtMoney(s.settings.currency, Math.ceil(((t.price ?? 0) / 2) * 1.1))}`} disabled={!canManage || s.phase === 'debt'} onClick={() => send('unmortgage', { tile: t.i })}>
                        Tebus
                      </Button>
                    ) : (
                      <Button size="xs" variant="ghost" color="neutral" title={`Gadai (+${fmtMoney(s.settings.currency, (t.price ?? 0) / 2)})`} disabled={!canManage || pr.houses > 0} onClick={() => send('mortgage', { tile: t.i })}>
                        Gadai
                      </Button>
                    )}
                    </div>
                    {city && full && !pr.mortgaged && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button size="xs" icon="plus" disabled={!myTurn || !!why} loading={busy === 'build'} onClick={() => send('build', { tile: t.i })}>
                          {pr.houses === 4 ? 'Bangun hotel' : 'Bangun rumah'} · {fmtMoney(cur, t.house)}
                        </Button>
                        {pr.houses > 0 && (
                          <Button size="xs" variant="soft" color="neutral" icon="minus" disabled={!canManage} onClick={() => send('sell', { tile: t.i })}>
                            Jual +{fmtMoney(cur, (t.house ?? 0) / 2)}
                          </Button>
                        )}
                        <span className={cx('text-[11px]', why ? 'text-muted' : 'text-success')}>{why ?? (t.rent && `sewa naik jadi ${fmtMoney(cur, t.rent[pr.houses + 1])}`)}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Kartu petak yang ditawarkan untuk dibeli: harga, sewa, kepemilikan grup, dan sisa uang bila dibeli. */
function TileCard({ tile, s, board, groups, buyer, mine }: { tile?: Tile; s: MState; board: Tile[]; groups: Record<string, string>; buyer: number; mine: boolean }) {
  if (!tile) return null;
  const cur = s.settings.currency;
  const set = board.filter((x) => (tile.group ? x.group === tile.group : x.type === tile.type));
  const owned = set.filter((x) => s.props[x.i]?.owner === buyer).length;
  const left = s.players[buyer].cash - (tile.price ?? 0);
  const rent = tile.type === 'station' ? `${fmtMoney(cur, 25)}–${fmtMoney(cur, 200)} (makin banyak makin mahal)` : tile.type === 'utility' ? '4× / 10× angka dadu' : tile.rent && `${fmtMoney(cur, tile.rent[0])} · hotel ${fmtMoney(cur, tile.rent[5])}`;
  return (
    <div className="overflow-hidden rounded-xl bg-default shadow ring-1 ring-default">
      <div className="h-3" style={{ background: (tile.group && groups[tile.group]) || '#64748b' }} />
      <div className="flex flex-col gap-1 p-3 text-sm">
        <div className="text-center text-lg font-bold text-highlighted">{tile.name}</div>
        {tile.price != null && <div className="text-center text-2xl font-black text-primary">{fmtMoney(cur, tile.price)}</div>}
        {rent && <div className="flex justify-between gap-2"><span className="text-muted">Sewa</span><span className="text-right">{rent}</span></div>}
        <div className="flex justify-between gap-2"><span className="text-muted">{mine ? 'Kamu punya' : 'Sudah punya'}</span><span>{owned} dari {set.length} {tile.type === 'property' ? 'di grup ini' : tile.type === 'station' ? 'transportasi' : 'utilitas'}{owned + 1 === set.length && tile.type === 'property' ? ' — beli = grup penuh ★' : ''}</span></div>
        {mine && <div className="flex justify-between gap-2"><span className="text-muted">Uang setelah beli</span><b className={left < 0 ? 'text-error' : 'text-success'}>{left < 0 ? 'tidak cukup' : fmtMoney(cur, left)}</b></div>}
      </div>
    </div>
  );
}

function TileModal({ tile, s, groups, onClose }: { tile: Tile; s: MState; groups: Record<string, string>; onClose: () => void }) {
  const pr = s.props[tile.i];
  const owner = pr?.owner != null ? s.players[pr.owner] : null;
  const LABEL = ['Sewa dasar', '1 rumah', '2 rumah', '3 rumah', '4 rumah', 'Hotel'];
  return (
    <Modal open onClose={onClose} title={tile.name}>
      <div className="flex flex-col gap-3 text-sm">
        {tile.group && tile.type === 'property' && <div className="h-3 rounded" style={{ background: groups[tile.group] }} />}
        {tile.price != null && <p>Harga beli: <b>{fmtMoney(s.settings.currency, tile.price)}</b> · Gadai: {fmtMoney(s.settings.currency, tile.price / 2)}</p>}
        {tile.rent && (
          <table className="w-full">
            <tbody>
              {tile.rent.map((r, k) => (
                <tr key={k} className={cx(pr?.houses === k && owner && 'font-bold text-primary')}>
                  <td className="py-0.5">{LABEL[k]}</td>
                  <td className="text-right">{fmtMoney(s.settings.currency, r)}{k === 0 && ' (×2 bila grup penuh)'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tile.house && <p>Biaya bangun: {fmtMoney(s.settings.currency, tile.house)} per rumah / hotel</p>}
        {tile.type === 'station' && <p>Sewa: {[25, 50, 100, 200].map((v) => fmtMoney(s.settings.currency, v)).join(" / ")} untuk 1–4 transportasi yang dimiliki.</p>}
        {tile.type === 'utility' && <p>Sewa: 4× angka dadu (1 utilitas) atau 10× (keduanya).</p>}
        {tile.tax && <p>Bayar pajak {fmtMoney(s.settings.currency, tile.tax)}.</p>}
        {pr && <p>Pemilik: {owner ? <b style={{ color: owner.color }}>{owner.name}</b> : 'Bank (belum dibeli)'}{pr.mortgaged && ' · sedang digadaikan'}</p>}
      </div>
    </Modal>
  );
}

function TradeModal({ s, me, board, onClose, send }: { s: MState; me: number; board: Tile[]; onClose: () => void; send: (t: string, p?: Record<string, unknown>) => Promise<void> | void }) {
  const others = s.players.map((p, i) => ({ ...p, i })).filter((p) => p.i !== me && !p.out);
  const rate = moneyRate(s.settings.currency);
  const [to, setTo] = useState(others[0]?.i ?? -1);
  const [give, setGive] = useState<Offer>({ cash: 0, tiles: [], cards: 0 });
  const [get, setGet] = useState<Offer>({ cash: 0, tiles: [], cards: 0 });
  const tradable = useMemo(
    () => (seat: number) => board.filter((t) => s.props[t.i]?.owner === seat && !board.some((x) => x.group === t.group && (s.props[x.i]?.houses ?? 0) > 0)),
    [board, s.props],
  );
  const side = (seat: number, o: Offer, set: (o: Offer) => void, label: string) => (
    <div className="flex flex-col gap-2 rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
      <div className="text-sm font-semibold text-highlighted">{label}</div>
      <label className="text-xs text-muted">
        Uang (maks {fmtMoney(s.settings.currency, s.players[seat].cash)})
        {/* tak dikontrol: angka yang diketik tidak dibulatkan per ketikan; dirapikan saat blur, key=seat mengosongkan saat ganti pemain */}
        <input key={seat} type="number" min={0} max={s.players[seat].cash * rate} step={rate} defaultValue={o.cash ? o.cash * rate : ''} placeholder="0" onBlur={(e) => (e.target.value = o.cash ? String(o.cash * rate) : '')} onChange={(e) => set({ ...o, cash: Math.max(0, Math.min(s.players[seat].cash, Math.round((Number(e.target.value) || 0) / rate))) })} className="mt-1 w-full rounded-md bg-default px-2 py-1 text-sm ring ring-inset ring-accented" />
      </label>
      <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
        {tradable(seat).map((t) => (
          <Checkbox key={t.i} label={`${t.name}${s.props[t.i].mortgaged ? ' (gadai)' : ''}`} checked={o.tiles.includes(t.i)} onChange={(e) => set({ ...o, tiles: e.target.checked ? [...o.tiles, t.i] : o.tiles.filter((x) => x !== t.i) })} />
        ))}
        {!tradable(seat).length && <span className="text-xs text-muted">Tidak ada properti yang bisa ditukar</span>}
      </div>
      {s.players[seat].cards.length > 0 && <Checkbox label="Kartu Bebas Penjara" checked={o.cards > 0} onChange={(e) => set({ ...o, cards: e.target.checked ? 1 : 0 })} />}
    </div>
  );
  if (to < 0) return null;
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Tawarkan tukar-menukar"
      footer={
        <>
          <Button variant="ghost" color="neutral" onClick={onClose}>Batal</Button>
          <Button
            icon="arrow-left-right"
            onClick={async () => {
              await send('trade', { to, give, get });
              onClose();
            }}
          >
            Kirim tawaran
          </Button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap gap-1.5">
        {others.map((o) => (
          <button key={o.i} onClick={() => (setTo(o.i), setGet({ cash: 0, tiles: [], cards: 0 }))} className={cx('flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ring-1', to === o.i ? 'bg-primary/10 ring-primary' : 'ring-default')}>
            <span className="size-3 rounded-full" style={{ background: o.color }} /> {o.name}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {side(me, give, setGive, 'Kamu memberi')}
        {side(to, get, setGet, `${s.players[to].name} memberi`)}
      </div>
    </Modal>
  );
}
