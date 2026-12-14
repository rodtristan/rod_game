'use client';
// ================================================================
// mahjong.tsx — Mahjong Solitaire: 144 ubin dalam piramida 4 lapis; pasangkan dua ubin sama yang BEBAS
// (tidak tertindih & sisi kiri atau kanan kosong). Bunga cocok dengan bunga, musim dengan musim.
// Deal dibuat mundur (mengambil pasangan bebas dari papan penuh) → selalu ada jalan menyelesaikan.
// Skor: pasangan +10 (+combo bila cepat), petunjuk −20, kocok −50, batal −10, bonus waktu saat menang.
// ================================================================
import { useCallback, useEffect, useMemo, useState } from 'react';
import { request } from '@/api';
import { Button, cx, Icon, useToast } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { useAsync } from '@/lib/hooks';
import { fmtNumber } from '@/lib/format';
import { beep } from './common';

interface Slot {
  id: number;
  l: number; // lapis
  r: number;
  c: number;
}
interface Face {
  kind: string; // pencocokan
  label: string;
  sub: string;
  color: string;
}

// tata letak: 8×12 + 6×6 + 4×2 + 2×2 = 144
function layout(): Slot[] {
  const out: Slot[] = [];
  const add = (l: number, r0: number, r1: number, c0: number, c1: number) => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push({ id: out.length, l, r, c });
  };
  add(0, 0, 7, 0, 11);
  add(1, 1, 6, 3, 8);
  add(2, 2, 5, 5, 6);
  add(3, 3, 4, 5, 6);
  return out;
}

const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
function faces(): Face[] {
  const f: Face[] = [];
  for (let n = 1; n <= 9; n++) {
    for (let k = 0; k < 4; k++) {
      f.push({ kind: `d${n}`, label: String(n), sub: '●', color: '#1d4ed8' });
      f.push({ kind: `b${n}`, label: String(n), sub: '🎋', color: '#15803d' });
      f.push({ kind: `c${n}`, label: NUM[n - 1], sub: '萬', color: '#b91c1c' });
    }
  }
  for (const [w, name] of [
    ['東', 'Timur'],
    ['南', 'Selatan'],
    ['西', 'Barat'],
    ['北', 'Utara'],
  ])
    for (let k = 0; k < 4; k++) f.push({ kind: `w${w}`, label: w, sub: name, color: '#27272a' });
  for (const [d, col] of [
    ['中', '#dc2626'],
    ['發', '#16a34a'],
    ['白', '#2563eb'],
  ])
    for (let k = 0; k < 4; k++) f.push({ kind: `g${d}`, label: d, sub: 'naga', color: col });
  for (const e of ['🌸', '🌺', '🌼', '🌻']) f.push({ kind: 'flower', label: e, sub: 'bunga', color: '#db2777' });
  for (const e of ['🌱', '☀️', '🍂', '❄️']) f.push({ kind: 'season', label: e, sub: 'musim', color: '#0891b2' });
  return f;
}

const key = (l: number, r: number, c: number) => `${l}:${r}:${c}`;

function isFree(s: Slot, alive: Set<string>): boolean {
  if (alive.has(key(s.l + 1, s.r, s.c))) return false;
  return !alive.has(key(s.l, s.r, s.c - 1)) || !alive.has(key(s.l, s.r, s.c + 1));
}

/** Deal terjamin bisa selesai: ambil pasangan slot bebas berulang dari papan penuh, beri pasangan ubin yang sama. */
function deal(slots: Slot[]): Map<number, Face> {
  const all = faces();
  // kelompokkan jadi pasangan yang cocok
  const byKind = new Map<string, Face[]>();
  for (const f of all) byKind.set(f.kind, [...(byKind.get(f.kind) ?? []), f]);
  const pairs: [Face, Face][] = [];
  for (const list of byKind.values()) for (let i = 0; i < list.length; i += 2) pairs.push([list[i], list[i + 1]]);
  for (let attempt = 0; attempt < 50; attempt++) {
    const order = [...pairs].sort(() => Math.random() - 0.5);
    const alive = new Set(slots.map((s) => key(s.l, s.r, s.c)));
    const map = new Map<number, Face>();
    let ok = true;
    for (const [a, b] of order) {
      const free = slots.filter((s) => alive.has(key(s.l, s.r, s.c)) && isFree(s, alive));
      if (free.length < 2) {
        ok = false;
        break;
      }
      // utamakan lapis atas agar tumpukan tidak menyisakan ubin terkunci
      free.sort((x, y) => y.l - x.l || Math.random() - 0.5);
      const s1 = free[0];
      const s2 = free.slice(1).sort(() => Math.random() - 0.5)[0];
      alive.delete(key(s1.l, s1.r, s1.c));
      alive.delete(key(s2.l, s2.r, s2.c));
      map.set(s1.id, a);
      map.set(s2.id, b);
    }
    if (ok) return map;
  }
  // cadangan (hampir mustahil): acak biasa
  const shuffled = all.sort(() => Math.random() - 0.5);
  return new Map(slots.map((s, i) => [s.id, shuffled[i]]));
}

const clock = () => Date.now(); // dipanggil di handler klik, bukan saat render

export default function Mahjong() {
  const slots = useMemo(() => layout(), []);
  const toast = useToast();
  const [game, setGame] = useState(0);
  const [tiles, setTiles] = useState<Map<number, Face>>(() => new Map());
  const [removed, setRemoved] = useState<number[][]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [hint, setHint] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [start, setStart] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [lastMatch, setLastMatch] = useState(0);
  const [done, setDone] = useState<null | 'win' | 'stuck'>(null);
  const [saved, setSaved] = useState(false);
  const board = useAsync(`lb:mahjong:${saved}`, () => request<{ solo: { Name: string; GameCode: string; best: number }[] }>('get', 'games/leaderboard', undefined, { query: { game: 'mahjong' } }));

  useEffect(() => {
    queueMicrotask(() => {
      setTiles(deal(slots));
      setRemoved([]);
      setSel(null);
      setHint([]);
      setScore(0);
      setStart(Date.now());
      setDone(null);
      setSaved(false);
    });
  }, [game, slots]);
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [done]);

  const gone = useMemo(() => new Set(removed.flat()), [removed]);
  const alive = useMemo(() => new Set(slots.filter((s) => tiles.has(s.id) && !gone.has(s.id)).map((s) => key(s.l, s.r, s.c))), [slots, tiles, gone]);
  const live = slots.filter((s) => tiles.has(s.id) && !gone.has(s.id));
  const freeIds = new Set(live.filter((s) => isFree(s, alive)).map((s) => s.id));
  const moves = useMemo(() => {
    const byKind = new Map<string, number[]>();
    for (const s of live) if (freeIds.has(s.id)) byKind.set(tiles.get(s.id)!.kind, [...(byKind.get(tiles.get(s.id)!.kind) ?? []), s.id]);
    return [...byKind.values()].filter((v) => v.length >= 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alive, tiles]);
  const secs = Math.floor(((done ? lastMatch || now : now) - start) / 1000);

  const save = useCallback(
    async (final: number) => {
      try {
        const r = await request<{ best: number }>('post', 'games/scores', { game: 'mahjong', score: final, meta: { secs, left: live.length } });
        setSaved(true);
        toast(`Skor ${fmtNumber(final)} tersimpan · rekor kamu ${fmtNumber(r.best)}`);
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    },
    [secs, live.length, toast],
  );

  useEffect(() => {
    if (!tiles.size || done) return;
    if (!live.length) {
      const bonus = Math.max(0, 900 - secs) * 2;
      const final = score + bonus;
      queueMicrotask(() => {
        setScore(final);
        setDone('win');
        void save(final);
      });
      beep(1046, 0.4, 'triangle', 0.06);
    } else if (!moves.length) queueMicrotask(() => setDone('stuck'));
  }, [live.length, moves.length, tiles.size, done, score, secs, save]);

  const click = (id: number) => {
    if (done || !freeIds.has(id)) {
      beep(140, 0.06, 'square', 0.02);
      return;
    }
    setHint([]);
    if (sel === null || sel === id) return setSel(sel === id ? null : id);
    const a = tiles.get(sel)!;
    const b = tiles.get(id)!;
    if (a.kind !== b.kind) {
      setSel(id);
      return beep(200, 0.08, 'sawtooth', 0.02);
    }
    const t = clock();
    const combo = t - lastMatch < 3500 ? 5 : 0;
    setRemoved((r) => [...r, [sel, id]]);
    setScore((x) => x + 10 + combo);
    setLastMatch(t);
    setSel(null);
    beep(combo ? 880 : 660, 0.09, 'triangle', 0.04);
  };

  const shuffle = () => {
    const ids = live.map((s) => s.id);
    const fs = ids.map((i) => tiles.get(i)!).sort(() => Math.random() - 0.5);
    const next = new Map(tiles);
    ids.forEach((id, k) => next.set(id, fs[k]));
    setTiles(next);
    setScore((x) => Math.max(0, x - 50));
    setDone(null);
    setSel(null);
  };

  const cols = 12;
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-3 sm:p-6 lg:flex-row">
      <div className="flex-1">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <GameLogo code="mahjong" className="size-10" />
          <h1 className="text-xl font-bold text-highlighted">Mahjong Solitaire</h1>
          <div className="ms-auto flex flex-wrap gap-1.5 text-sm">
            <span className="rounded-full bg-elevated px-3 py-1">⭐ {fmtNumber(score)}</span>
            <span className="rounded-full bg-elevated px-3 py-1">⏱️ {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span>
            <span className="rounded-full bg-elevated px-3 py-1">🀄 {live.length}</span>
            <span className="rounded-full bg-elevated px-3 py-1">🔗 {moves.length} langkah</span>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-4xl rounded-2xl bg-[radial-gradient(ellipse_at_40%_35%,#047857,#064e3b_60%,#022c22)] p-[3%] shadow-[inset_0_2px_30px_rgba(0,0,0,.6),0_20px_40px_-15px_rgba(0,0,0,.6)] ring-8 ring-amber-900/80" style={{ aspectRatio: `${cols + 1.2} / ${8 * 1.3 + 1.2}` }}>
          {live
            .slice()
            .sort((a, b) => a.l - b.l || a.r - b.r || b.c - a.c)
            .map((s) => {
              const f = tiles.get(s.id)!;
              const free = freeIds.has(s.id);
              return (
                <button
                  key={s.id}
                  onClick={() => click(s.id)}
                  className={cx(
                    'absolute flex flex-col items-center justify-center rounded-[12%] border border-stone-200/80 bg-[linear-gradient(145deg,#fffdf7,#f5efe0_55%,#e7dfcc)] leading-none transition-[translate,box-shadow,filter] duration-200 ease-out',
                    // gading → sisi tebal → punggung giok → bayangan meja
                    'shadow-[inset_0_1px_0_#fff,inset_0_-2px_4px_rgba(120,100,60,.18),2px_2px_0_#e7e0cf,3px_4px_0_#d6cdb6,4px_5px_0_#15803d,5px_7px_0_#166534,6px_10px_12px_rgba(0,0,0,.45)]',
                    free ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_#fff,inset_0_-2px_4px_rgba(120,100,60,.18),2px_2px_0_#e7e0cf,3px_4px_0_#d6cdb6,4px_5px_0_#15803d,5px_7px_0_#166534,8px_14px_16px_rgba(0,0,0,.45)]' : 'brightness-[.8] saturate-[.85]',
                    sel === s.id && '-translate-y-1.5 ring-4 ring-yellow-400',
                    hint.includes(s.id) && 'animate-pulse ring-4 ring-sky-400',
                  )}
                  style={{
                    left: `${((s.c + 0.1) / (cols + 1.2)) * 100 + s.l * -0.55}%`,
                    top: `${((s.r * 1.3 + 0.1) / (8 * 1.3 + 1.2)) * 100 + s.l * -0.9}%`,
                    width: `${(0.96 / (cols + 1.2)) * 100}%`,
                    height: `${(1.25 / (8 * 1.3 + 1.2)) * 100}%`,
                    zIndex: s.l * 1000 + s.r * 20 + (cols - s.c),
                    color: f.color,
                  }}
                  aria-label={f.kind}
                >
                  <span className="text-[min(3.2vw,1.6rem)] font-black">{f.label}</span>
                  <span className="mt-[6%] text-[min(1.6vw,.7rem)] font-semibold opacity-80">{f.sub}</span>
                </button>
              );
            })}
          {done && (
            <div className="absolute inset-0 z-[9999] flex items-center justify-center rounded-2xl bg-black/50 p-4">
              <div className="animate-pop rounded-2xl bg-default p-6 text-center shadow-2xl">
                <div className="text-4xl">{done === 'win' ? '🎉' : '😵'}</div>
                <div className="mt-2 text-xl font-bold text-highlighted">{done === 'win' ? 'Papan bersih!' : 'Tidak ada pasangan bebas'}</div>
                <div className="text-sm text-muted">Skor {fmtNumber(score)} · {Math.floor(secs / 60)} menit {secs % 60} detik</div>
                <div className="mt-4 flex justify-center gap-2">
                  {done === 'stuck' && (
                    <>
                      <Button variant="soft" icon="shuffle" onClick={shuffle}>Kocok (−50)</Button>
                      {!saved && <Button variant="soft" color="neutral" icon="flag" onClick={() => save(score)}>Simpan skor</Button>}
                    </>
                  )}
                  <Button icon="refresh-cw" onClick={() => setGame((g) => g + 1)}>Main lagi</Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <aside className="flex w-full flex-col gap-3 lg:w-72">
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="soft"
            icon="lightbulb"
            disabled={!moves.length || !!done}
            onClick={() => {
              setHint(moves[0].slice(0, 2));
              setScore((x) => Math.max(0, x - 20));
            }}
          >
            Petunjuk
          </Button>
          <Button variant="soft" icon="shuffle" disabled={!!done && done === 'win'} onClick={shuffle}>Kocok</Button>
          <Button
            variant="soft"
            color="neutral"
            icon="undo-2"
            disabled={!removed.length || !!done}
            onClick={() => {
              setRemoved((r) => r.slice(0, -1));
              setScore((x) => Math.max(0, x - 10));
            }}
          >
            Batal
          </Button>
          <Button variant="soft" color="neutral" icon="refresh-cw" onClick={() => setGame((g) => g + 1)}>Baru</Button>
        </div>
        <div className="rounded-xl bg-elevated/40 p-3 text-xs text-muted ring-1 ring-default">
          <b className="text-highlighted">Cara main:</b> klik dua ubin sama yang bebas (tidak tertindih, dan sisi kiri atau kanannya kosong). Bunga 🌸 cocok dengan bunga apa pun, musim 🌱 dengan musim. Pasangan beruntun &lt; 3,5 detik = combo +5.
        </div>
        <div className="rounded-xl bg-elevated/40 p-3 ring-1 ring-default">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-highlighted">
            <Icon name="trophy" className="size-4 text-warning" /> Papan skor
          </div>
          <ol className="flex flex-col gap-1 text-sm">
            {(board.data?.solo ?? []).slice(0, 10).map((r, i) => (
              <li key={i} className="flex justify-between">
                <span>
                  {['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} {r.Name}
                </span>
                <b>{fmtNumber(r.best)}</b>
              </li>
            ))}
            {!board.data?.solo.length && <li className="text-muted">Belum ada skor.</li>}
          </ol>
        </div>
      </aside>
    </main>
  );
}
