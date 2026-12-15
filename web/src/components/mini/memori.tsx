'use client';
// ================================================================
// memori.tsx — Kartu Memori: 4 ukuran papan, solo / 2 pemain / lawan komputer 5 tingkat, intip 2 detik opsional,
// tema hewan / buah, rekor langkah & waktu per ukuran. Logika: logic/memori.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { AutoBanner, fmtTime, LEVEL_NAMES, MiniPage, Overlay, Segmented, sfx, submitScore, useIdle, useSaved, type Level } from './kit';
import { botPick, deal, finished, flip, HIDE_MS, RECALL, settle, SIZES, stars, type Mem, type Size } from './logic/memori';

const THEMES = {
  hewan: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐢'],
  buah: ['🍎', '🍌', '🍇', '🍉', '🍊', '🍋', '🍍', '🥭', '🍑', '🍒', '🍓', '🥝', '🍐', '🥥', '🥑', '🍅', '🌽', '🥕'],
};
type Theme = keyof typeof THEMES;
type Mode = 'solo' | 'duo' | 'cpu';
const BOT_DELAY = 650;

export default function Memori() {
  const [size, setSize] = useSaved<Size>('memori.size', 1);
  const [mode, setMode] = useSaved<Mode>('memori.mode', 'solo');
  const [level, setLevel] = useSaved<Level>('memori.level', 2);
  const [theme, setTheme] = useSaved<Theme>('memori.theme', 'hewan');
  const [peekOn, setPeekOn] = useSaved('memori.peek', false);
  const [best, setBest] = useSaved<Record<string, { moves: number; time: number }>>('memori.best', {});
  const { cols, rows } = SIZES[size];
  const pairs = (cols * rows) / 2;
  const [m, setM] = useState<Mem>(() => deal(pairs));
  const [started, setStarted] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const [t0, setT0] = useState(0);
  const [now, setNow] = useState(0);
  const [endTime, setEndTime] = useState(0);
  const [assisted, setAssisted] = useState(false);
  const [record, setRecord] = useState(false);
  const seen = useRef(new Map<number, number>()); // semua kartu yang pernah terbuka (dipakai bot pengganti)
  const botMem = useRef(new Map<number, number>()); // ingatan komputer (bisa lupa, sesuai tingkat)
  const done = finished(m);
  const cpuTurn = mode === 'cpu' && m.turn === 1 && !done;
  const playing = started && !done && !peeking;
  const auto = useIdle(playing && !cpuTurn);
  const elapsed = done ? endTime : t0 ? (now - t0) / 1000 : 0;
  const names = mode === 'cpu' ? ['Kamu', 'Komputer'] : ['Pemain 1', 'Pemain 2'];

  const start = () => {
    const d = deal(pairs);
    setM(d);
    setStarted(true);
    setT0(0);
    setEndTime(0);
    setAssisted(false);
    setRecord(false);
    seen.current = new Map();
    botMem.current = new Map();
    if (peekOn) {
      setPeeking(true);
      if (mode === 'cpu') d.cards.forEach((c, i) => Math.random() < RECALL[level - 1] && botMem.current.set(i, c.sym));
      setTimeout(() => setPeeking(false), 2000);
    }
  };

  const open = (i: number, by: 'me' | 'cpu' | 'bot') => {
    const n = flip(m, i);
    if (!n) return; // klik cepat / kartu terbuka / kartu sama → diabaikan, tidak pernah membuka 3 kartu
    if (!t0) setT0(Date.now()); // waktu mulai saat kartu pertama dibuka
    if (by === 'bot') setAssisted(true);
    const sym = n.cards[i].sym;
    seen.current.set(i, sym);
    if (mode === 'cpu' && Math.random() < RECALL[level - 1]) botMem.current.set(i, sym);
    setM(n);
    const matched = n.cards[i].done;
    sfx(matched ? 760 : 480, matched ? 0.18 : 0.05, matched ? 'triangle' : 'sine');
    if (!finished(n)) return;
    const secs = (Date.now() - (t0 || Date.now())) / 1000;
    setEndTime(secs);
    sfx(990, 0.35, 'triangle', 0.05);
    if (mode !== 'solo' || assisted || by === 'bot') return; // rekor hanya untuk main sendiri tanpa bantuan bot
    const b = best[size];
    if (!b || n.moves < b.moves || (n.moves === b.moves && secs < b.time)) {
      setBest({ ...best, [size]: { moves: n.moves, time: secs } });
      setRecord(true);
    }
    void submitScore('memori', Math.round((pairs * pairs * 150) / n.moves + Math.max(0, pairs * 8 - secs) * 5), { size, moves: n.moves, time: Math.round(secs) });
  };

  // dua kartu beda → tutup lagi setelah 900 ms
  useEffect(() => {
    if (m.open.length < 2) return;
    const t = setTimeout(() => setM((x) => settle(x, mode !== 'solo')), HIDE_MS);
    return () => clearTimeout(t);
  }, [m, mode]);

  // komputer / bot pengganti membuka kartu
  useEffect(() => {
    if (!playing || m.open.length >= 2 || !(cpuTurn || auto)) return;
    const t = setTimeout(() => open(botPick(m, cpuTurn ? botMem.current : seen.current), cpuTurn ? 'cpu' : 'bot'), BOT_DELAY);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, playing, cpuTurn, auto]);

  // jam
  useEffect(() => {
    if (!t0 || done) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [t0, done]);

  const b = best[size];
  const st = stars(m.moves, pairs);
  const winner = m.pts[0] === m.pts[1] ? null : m.pts[0] > m.pts[1] ? 0 : 1;
  const locked = started && !done;
  const turnText = peeking ? '👀 Hafalkan posisi kartu… (2 detik)' : m.open.length >= 2 ? (m.cards[m.open[0]].sym === m.cards[m.open[1]].sym ? 'Cocok!' : 'Tidak cocok — kartu ditutup lagi…') : cpuTurn ? '🤖 Giliran komputer…' : mode === 'solo' ? 'Buka dua kartu untuk mencari pasangannya' : `Giliran ${names[m.turn]}`;

  return (
    <MiniPage
      code="memori"
      title="Kartu Memori"
      stats={[
        { label: 'Langkah', value: m.moves, icon: 'footprints' },
        { label: 'Waktu', value: fmtTime(elapsed), icon: 'timer' },
        { label: 'Pasangan', value: `${m.cards.filter((c) => c.done).length / 2}/${pairs}` },
        ...(mode === 'solo'
          ? [{ label: `Rekor ${SIZES[size].name}`, value: b ? `${b.moves} lgk · ${fmtTime(b.time)}` : '—', icon: 'trophy' }]
          : [
              { label: names[0], value: m.pts[0] },
              { label: names[1], value: m.pts[1] },
            ]),
      ]}
    >
      <AutoBanner on={auto} />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Ukuran papan" value={size} disabled={locked} onChange={(v) => (setSize(v), setM(deal((SIZES[v].cols * SIZES[v].rows) / 2)))} options={([1, 2, 3, 4] as const).map((k) => [k, `${SIZES[k].name} ${SIZES[k].cols}×${SIZES[k].rows}`] as const)} />
        <Segmented label="Mode" value={mode} disabled={locked} onChange={setMode} options={[['solo', 'Sendiri'], ['duo', '2 pemain'], ['cpu', 'Lawan komputer']]} />
        {mode === 'cpu' && <Segmented label="Tingkat komputer" value={level} disabled={locked} onChange={setLevel} options={LEVEL_NAMES} />}
        <Segmented label="Tema" value={theme} disabled={locked} onChange={setTheme} options={[['hewan', '🐶 Hewan'], ['buah', '🍎 Buah']]} />
        <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">
          <input type="checkbox" checked={peekOn} disabled={locked} onChange={(e) => setPeekOn(e.target.checked)} /> Intip 2 detik di awal
        </label>
      </div>

      <p aria-live="polite" className={cx('rounded-lg px-3 py-1.5 text-center text-sm font-semibold', mode !== 'solo' && m.turn === 1 ? 'bg-rose-500/10 text-rose-600 dark:text-rose-300' : 'bg-sky-500/10 text-sky-700 dark:text-sky-300')}>
        {started ? turnText : 'Pilih ukuran papan & mode, lalu tekan Mulai.'}
      </p>

      <div className="relative mx-auto w-full" style={{ maxWidth: cols === 6 ? 560 : 420 }}>
        <div className="grid gap-1.5 sm:gap-2" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {m.cards.map((c, i) => {
            const face = c.up || c.done || peeking;
            const pos = `baris ${Math.floor(i / cols) + 1} kolom ${(i % cols) + 1}`;
            return (
              <button
                key={i}
                type="button"
                onClick={() => !peeking && !cpuTurn && open(i, 'me')}
                aria-label={face ? `${pos}: ${THEMES[theme][c.sym]}${c.done ? ', sudah dipasangkan' : ''}` : `Kartu tertutup, ${pos}`}
                className="aspect-[3/4] [perspective:600px]"
              >
                <span className={cx('relative block size-full transition-transform duration-300 [transform-style:preserve-3d] motion-reduce:transition-none', face && '[transform:rotateY(180deg)]')}>
                  <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-700 shadow ring-1 ring-black/10 [backface-visibility:hidden]">
                    <span className="size-1/2 rounded-full border-4 border-dotted border-white/40" />
                  </span>
                  <span className={cx('absolute inset-0 flex items-center justify-center rounded-xl bg-white text-[clamp(1.2rem,6vw,2.4rem)] shadow ring-1 [backface-visibility:hidden] [transform:rotateY(180deg)] dark:bg-neutral-100', c.done ? 'ring-4 ring-success' : 'ring-black/10')}>
                    {face && THEMES[theme][c.sym]}
                    {c.done && <span className="absolute right-1 top-0.5 text-xs font-bold text-success">✓</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {!started && (
          <Overlay title="Kartu Memori" emoji="🃏" actions={<Button icon="play" onClick={start}>Mulai</Button>}>
            Buka dua kartu per giliran. Sama → tetap terbuka; beda → tertutup lagi. Temukan {pairs} pasangan dengan langkah sesedikit mungkin.
          </Overlay>
        )}
        {done && started && (
          <Overlay
            title={mode === 'solo' ? 'Semua pasangan ketemu!' : winner === null ? 'Seri!' : `${names[winner]} menang!`}
            emoji={mode === 'solo' ? '⭐'.repeat(st) : winner === null ? '🤝' : mode === 'cpu' && winner === 1 ? '🤖' : '🏆'}
            actions={<Button icon="refresh-cw" onClick={start}>Main lagi</Button>}
          >
            {mode === 'solo' ? (
              <>
                {m.moves} langkah · {fmtTime(elapsed)} · {st} bintang{record && ' · 🎉 Rekor baru!'}
                <br />
                Rekor {SIZES[size].name}: {best[size] ? `${best[size].moves} langkah · ${fmtTime(best[size].time)}` : '—'}
                <br />
                <span className="text-xs">⭐⭐⭐ ≤ {Math.floor(1.5 * pairs)} langkah · ⭐⭐ ≤ {Math.floor(2.25 * pairs)} langkah</span>
              </>
            ) : (
              `${names[0]} ${m.pts[0]} – ${m.pts[1]} ${names[1]}`
            )}
            {assisted && <div className="mt-1">Bot sempat menggantikanmu — hasil tidak dicatat sebagai rekor.</div>}
          </Overlay>
        )}
      </div>
      {locked && (
        <div className="text-center">
          <Button size="xs" variant="ghost" color="neutral" icon="rotate-ccw" onClick={() => setStarted(false)}>
            Ubah pengaturan / ulang
          </Button>
        </div>
      )}
    </MiniPage>
  );
}
