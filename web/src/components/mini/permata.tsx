'use client';
// ================================================================
// permata.tsx — Tukar Permata: 8×8, 6 jenis (warna + bentuk), roket / bom / pelangi, reaksi beruntun, level bertarget.
// Klik dua benda bersebelahan atau geser. Petunjuk muncul setelah 5 detik diam. Logika: logic/permata.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { AutoBanner, MiniPage, Overlay, reducedMotion, sfx, submitScore, useIdle, useSaved } from './kit';
import { adjacent, CONFIG, findMove, N, newBoard, reshuffle, swap, target, type Board, type Gem } from './logic/permata';

const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316'];
const NAMES = ['Merah bulat', 'Biru kotak', 'Hijau segitiga', 'Kuning wajik', 'Ungu segienam', 'Oranye bintang'];
const SHAPES = [
  <circle key="0" cx="20" cy="20" r="14" />,
  <rect key="1" x="7" y="7" width="26" height="26" rx="5" />,
  <path key="2" d="M20 5 L35 33 L5 33 Z" />,
  <path key="3" d="M20 3 L36 20 L20 37 L4 20 Z" />,
  <path key="4" d="M20 4 L34 12 L34 28 L20 36 L6 28 L6 12 Z" />,
  <path key="5" d="M20 3 L24.7 14.5 L37 15.3 L27.6 23.3 L30.5 35.3 L20 28.8 L9.5 35.3 L12.4 23.3 L3 15.3 L15.3 14.5 Z" />,
];
const SP_NAME = { roketH: 'roket mendatar', roketV: 'roket tegak', bom: 'bom', pelangi: 'pelangi' };

function GemIcon({ g }: { g: Gem }) {
  if (g.sp === 'pelangi')
    return (
      <span className="block size-[80%] rounded-full shadow-md ring-2 ring-white" style={{ background: 'conic-gradient(#ef4444,#f97316,#eab308,#22c55e,#3b82f6,#a855f7,#ef4444)' }}>
        <span className="flex size-full items-center justify-center text-xs font-black text-white drop-shadow">★</span>
      </span>
    );
  return (
    <svg viewBox="0 0 40 40" className="size-[86%] drop-shadow" aria-hidden>
      <g fill={COLORS[g.t]} stroke="rgba(0,0,0,.35)" strokeWidth="1.5">
        {SHAPES[g.t]}
      </g>
      <ellipse cx="15" cy="12" rx="6" ry="3" fill="#fff" opacity=".45" />
      {(g.sp === 'roketH' || g.sp === 'roketV') && (
        <path d={g.sp === 'roketH' ? 'M6 20 H34 M6 20 l5 -4 M6 20 l5 4 M34 20 l-5 -4 M34 20 l-5 4' : 'M20 6 V34 M20 6 l-4 5 M20 6 l4 5 M20 34 l-4 -5 M20 34 l4 -5'} stroke="#fff" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      )}
      {g.sp === 'bom' && (
        <>
          <circle cx="20" cy="21" r="8" fill="#111827" stroke="#fff" strokeWidth="2" />
          <path d="M24 14 l4 -5" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export default function TukarPermata() {
  const [best, setBest] = useSaved('permata.best', 0);
  const [maxLevel, setMaxLevel] = useSaved('permata.level', 1);
  const [level, setLevel] = useState(1);
  const [board, setBoard] = useState<Board>(() => newBoard());
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [cleared, setCleared] = useState<Set<number>>(new Set());
  const [score, setScore] = useState(0);
  const [moves, setMoves] = useState(CONFIG.moves);
  const [sel, setSel] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'menu' | 'bermain' | 'menang' | 'kalah'>('menu');
  const [hint, setHint] = useState<number[]>([]);
  const [msg, setMsg] = useState('');
  const [combo, setCombo] = useState(0);
  const [assisted, setAssisted] = useState(false);
  const [bad, setBad] = useState<number[]>([]);
  const [touch, setTouch] = useState(0); // tiap sentuhan mengulang hitung mundur petunjuk
  const drag = useRef<{ i: number; x: number; y: number } | null>(null);
  const goal = target(level);
  const playing = status === 'bermain' && !busy;
  const auto = useIdle(playing);

  const show = (b: Board, prev: Board) => {
    const ids = new Set(prev.flatMap((g) => (g ? [g.id] : [])));
    setFresh(new Set(b.flatMap((g) => (g && !ids.has(g.id) ? [g.id] : []))));
    setBoard(b);
  };
  const start = (lv = level) => {
    setLevel(lv);
    setBoard(newBoard());
    setFresh(new Set());
    setScore(0);
    setMoves(CONFIG.moves);
    setSel(-1);
    setHint([]);
    setAssisted(false);
    setStatus('bermain');
    setTouch((t) => t + 1);
  };

  const trySwap = (a: number, b: number, byBot = false) => {
    if (!playing || !adjacent(a, b)) return;
    setSel(-1);
    setHint([]);
    setTouch((t) => t + 1);
    const res = swap(board, a, b);
    if (!res) {
      // tanpa kecocokan: kembali, langkah tidak berkurang
      setBad([a, b]);
      sfx(160, 0.1, 'square', 0.03);
      setTimeout(() => setBad([]), 350);
      return;
    }
    if (byBot) setAssisted(true);
    const left = moves - 1;
    setMoves(left);
    setBusy(true); // masukan dikunci sampai papan stabil
    const speed = reducedMotion() ? 0.4 : 1;
    let prev = board;
    let t = 0;
    let total = score;
    for (const f of res.frames) {
      const delay = t;
      const before = prev;
      setTimeout(() => {
        show(f.board, before);
        setCleared(new Set(f.cleared));
        if (f.points) {
          total += f.points;
          setScore(total);
          setCombo(f.stage);
          sfx(500 + f.stage * 120, 0.08, 'triangle', 0.035);
        }
      }, delay);
      prev = f.board;
      t += (f.cleared.length ? 230 : 260) * speed;
    }
    setTimeout(() => {
      setCleared(new Set());
      setCombo(0);
      let final = res.board;
      if (!findMove(final)) {
        final = reshuffle(final); // papan tidak pernah macet; acak ulang tanpa mengurangi langkah
        setMsg('Tidak ada langkah — papan diacak ulang');
        setTimeout(() => setMsg(''), 1800);
      }
      show(final, prev);
      setBusy(false);
      // menang / kalah ditentukan setelah reaksi beruntun selesai
      const sc = score + res.score;
      if (sc >= goal) end('menang', sc, byBot);
      else if (left <= 0) end('kalah', sc, byBot);
    }, t + 40);
  };
  const end = (s: 'menang' | 'kalah', sc: number, byBot: boolean) => {
    setStatus(s);
    sfx(s === 'menang' ? 990 : 180, 0.4, s === 'menang' ? 'triangle' : 'sawtooth', 0.05);
    if (assisted || byBot) return;
    if (s === 'menang') setMaxLevel(Math.max(maxLevel, level + 1));
    if (sc > best) setBest(sc);
    void submitScore('permata', sc + (s === 'menang' ? level * 500 : 0), { level, menang: s === 'menang' });
  };

  // petunjuk setelah 5 detik diam
  useEffect(() => {
    if (!playing || hint.length) return;
    const id = setTimeout(() => setHint(findMove(board) ?? []), 5000);
    return () => clearTimeout(id);
  }, [playing, board, hint.length, touch]);
  // bot pengganti
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => {
      const m = findMove(board);
      if (m) trySwap(m[0], m[1], true);
    }, 1200);
    return () => clearTimeout(t);
  });  

  const click = (i: number) => {
    if (!playing) return;
    setTouch((t) => t + 1);
    setHint([]);
    if (sel < 0) return setSel(i);
    if (sel === i) return setSel(-1);
    if (adjacent(sel, i)) return trySwap(sel, i);
    setSel(i);
  };
  const onDown = (i: number, e: React.PointerEvent) => (drag.current = { i, x: e.clientX, y: e.clientY });
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    drag.current = null;
    const r = Math.floor(d.i / N);
    const c = d.i % N;
    const j = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? (c < N - 1 ? d.i + 1 : -1) : c > 0 ? d.i - 1 : -1) : dy > 0 ? (r < N - 1 ? d.i + N : -1) : r > 0 ? d.i - N : -1;
    if (j >= 0) trySwap(d.i, j);
  };

  return (
    <MiniPage
      code="permata"
      title="Tukar Permata"
      stats={[
        { label: 'Level', value: level },
        { label: 'Skor', value: `${score} / ${goal}` },
        { label: 'Langkah', value: moves, icon: 'footprints' },
        { label: 'Terbaik', value: best, icon: 'trophy' },
      ]}
    >
      <AutoBanner on={auto} />
      <div className="h-2 overflow-hidden rounded-full bg-elevated" role="progressbar" aria-label="Kemajuan menuju target" aria-valuenow={score} aria-valuemax={goal}>
        <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.min(100, (score / goal) * 100)}%` }} />
      </div>
      <div className="relative mx-auto w-full max-w-[min(100%,32rem)]">
        <div className="relative aspect-square touch-none rounded-2xl bg-gradient-to-br from-indigo-950 to-slate-900 p-1 shadow-inner" onPointerMove={onMove} onPointerUp={() => (drag.current = null)} role="grid" aria-label="Papan permata">
          <div className="relative size-full">
            {board.map((g, i) => {
              if (!g) return null;
              const r = Math.floor(i / N);
              const c = i % N;
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-label={`Baris ${r + 1} kolom ${c + 1}: ${g.sp === 'pelangi' ? 'pelangi' : NAMES[g.t]}${g.sp && g.sp !== 'pelangi' ? `, ${SP_NAME[g.sp]}` : ''}${sel === i ? ', terpilih' : ''}`}
                  onClick={() => click(i)}
                  onPointerDown={(e) => onDown(i, e)}
                  className={cx(
                    'absolute flex items-center justify-center rounded-lg transition-transform duration-200 ease-out motion-reduce:transition-none',
                    sel === i && 'z-10 bg-white/25 ring-2 ring-white',
                    hint.includes(i) && 'animate-pulse bg-white/20 ring-2 ring-amber-300',
                    cleared.has(i) && 'scale-125 opacity-0 duration-150',
                    bad.includes(i) && 'wg-shake',
                    fresh.has(g.id) && 'animate-[drop_0.28s_ease-out]',
                  )}
                  style={{ width: `${100 / N}%`, height: `${100 / N}%`, left: 0, top: 0, translate: `${c * 100}% ${r * 100}%`, ['--drop' as string]: `-${(r + 1) * 100}%` }}
                >
                  <GemIcon g={g} />
                </button>
              );
            })}
          </div>
          {combo > 1 && <div className="animate-pop pointer-events-none absolute inset-x-0 top-1/3 text-center text-3xl font-black text-amber-300 drop-shadow-lg">Beruntun ×{combo}!</div>}
          {msg && <div className="pointer-events-none absolute inset-x-0 top-2 mx-auto w-fit rounded-lg bg-black/70 px-3 py-1.5 text-sm font-bold text-white">{msg}</div>}
        </div>
        {status === 'menu' && (
          <Overlay title="Tukar Permata" emoji="💎" actions={<Button icon="play" onClick={() => start(1)}>Mulai level 1</Button>}>
            Tukar dua permata bersebelahan (klik keduanya atau geser) untuk menyusun 3 atau lebih yang sama. Capai {target(1)} poin dalam {CONFIG.moves} langkah.
            {maxLevel > 1 && (
              <Button size="xs" variant="soft" className="mt-2" onClick={() => start(maxLevel)}>
                Lanjut level {maxLevel}
              </Button>
            )}
          </Overlay>
        )}
        {status === 'menang' && (
          <Overlay title={`Level ${level} selesai!`} emoji="🏆" actions={<Button icon="arrow-right" onClick={() => start(level + 1)}>Level {level + 1}</Button>}>
            Skor {score} (target {goal}) dengan sisa {moves} langkah.{assisted && ' Bot sempat membantu — tidak dicatat.'}
          </Overlay>
        )}
        {status === 'kalah' && (
          <Overlay title="Langkah habis" emoji="😢" actions={<Button icon="refresh-cw" onClick={() => start(level)}>Coba lagi</Button>}>
            Skor {score} dari target {goal}. Terbaik {best}.
          </Overlay>
        )}
      </div>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
        <li>3 sama = 30 · 4 = 60 · 5+ = 100, dikali tahap beruntun</li>
        <li>4 sejajar → ↔ roket (hapus baris/kolom)</li>
        <li>L / T → 💣 bom (hapus 3×3)</li>
        <li>5 sejajar → 🌈 pelangi (tukar dengan apa saja: hapus semua jenis itu)</li>
      </ul>
    </MiniPage>
  );
}
