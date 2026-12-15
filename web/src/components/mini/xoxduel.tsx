'use client';
// ================================================================
// xoxduel.tsx — XOX Duel: dua pemain satu perangkat atau lawan komputer 5 tingkat, seri terbaik dari 3/5 ronde,
// pemain pertama bergantian tiap ronde, garis menang disorot, komputer menunggu 400 ms. Variasi: 5×5 empat sejajar,
// mode tiga tanda. Logika: logic/xox.ts.
// ================================================================
import { useEffect, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { AutoBanner, LEVEL_NAMES, MiniPage, Overlay, Segmented, sfx, submitScore, useIdle, useSaved } from './kit';
import { aiMove, newGame, outcome, play, type Game, type Mark } from './logic/xox';

const VARIANTS = [
  ['klasik', '3×3 klasik'],
  ['lima', '5×5 · 4 sejajar'],
  ['tiga', 'Tiga tanda'],
] as const;
type Variant = (typeof VARIANTS)[number][0];
const make = (v: Variant, first: Mark) => (v === 'lima' ? newGame(5, 4, false, first) : newGame(3, 3, v === 'tiga', first));

function MarkIcon({ m, fading }: { m: Mark; fading?: boolean }) {
  return (
    <svg viewBox="0 0 40 40" className={cx('size-[70%] drop-shadow', fading && 'opacity-35')} aria-hidden>
      {m === 'X' ? <path d="M9 9 L31 31 M31 9 L9 31" stroke="#0ea5e9" strokeWidth="6" strokeLinecap="round" /> : <circle cx="20" cy="20" r="12" fill="none" stroke="#f43f5e" strokeWidth="6" />}
    </svg>
  );
}

export default function XoxDuel() {
  const [mode, setMode] = useSaved<'cpu' | 'duo'>('xoxduel.mode', 'cpu');
  const [level, setLevel] = useSaved('xoxduel.level', 2);
  const [variant, setVariant] = useSaved<Variant>('xoxduel.variant', 'klasik');
  const [bestOf, setBestOf] = useSaved('xoxduel.bestOf', 3);
  const [stats, setStats] = useSaved('xoxduel.stats', { menang: 0, kalah: 0, seri: 0 });
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(1);
  const [score, setScore] = useState({ X: 0, O: 0, seri: 0 });
  const [g, setG] = useState<Game>(() => make(variant, 'X'));
  const [assisted, setAssisted] = useState(false);
  const res = outcome(g);
  const over = (sc: typeof score) => Math.max(sc.X, sc.O) > bestOf / 2 || round >= bestOf;
  const seriesOver = started && !!res && over(score);
  const champion = !seriesOver ? null : score.X > score.O ? 'X' : score.O > score.X ? 'O' : null;
  const cpuTurn = mode === 'cpu' && g.turn === 'O' && !res;
  const humanTurn = started && !res && !cpuTurn;
  const auto = useIdle(humanTurn);

  const who = (m: Mark) => (mode === 'cpu' ? (m === 'X' ? 'Kamu (X)' : 'Komputer (O)') : `Pemain ${m}`);

  /** Pasang langkah; ronde berakhir → papan skor; seri selesai → statistik + papan peringkat. */
  const apply = (next: Game, byBot: boolean) => {
    setG(next);
    const r = outcome(next);
    if (!r) return sfx(next.turn === 'O' ? 520 : 400, 0.06);
    const sc = r === 'draw' ? { ...score, seri: score.seri + 1 } : { ...score, [r.win]: score[r.win] + 1 };
    setScore(sc);
    if (r === 'draw') sfx(300, 0.2, 'triangle');
    else sfx(mode === 'cpu' && r.win === 'O' ? 200 : 880, 0.25, 'triangle', 0.05);
    if (mode !== 'cpu' || assisted || byBot || !over(sc)) return; // hasil dibantu bot tidak dicatat
    const k = sc.X > sc.O ? 'menang' : sc.O > sc.X ? 'kalah' : 'seri';
    setStats((s) => ({ ...s, [k]: s[k] + 1 }));
    if (k === 'menang') void submitScore('xoxduel', sc.X * 100 * level, { level, variant, bestOf });
  };

  const start = () => {
    setStarted(true);
    setRound(1);
    setScore({ X: 0, O: 0, seri: 0 });
    setG(make(variant, 'X'));
    setAssisted(false);
  };
  const nextRound = () => {
    setRound(round + 1);
    setG(make(variant, round % 2 === 0 ? 'X' : 'O')); // pemain pertama bergantian tiap ronde
  };
  const click = (i: number) => {
    if (!humanTurn || g.cells[i] !== null) return; // klik saat giliran komputer / kotak terisi diabaikan
    apply(play(g, i), false);
  };

  // komputer — atau bot pengganti saat pemain diam 5 menit — melangkah setelah 400 ms
  useEffect(() => {
    if (!started || res || !(cpuTurn || auto)) return;
    const t = setTimeout(() => {
      if (auto) setAssisted(true);
      apply(play(g, aiMove(g, cpuTurn ? level : 3)), auto);
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, started, cpuTurn, auto, level]);

  const line = res && res !== 'draw' ? res.line : [];
  const oldest = (m: Mark) => (g.three && g.hist[m].length === 3 ? g.hist[m][0] : -1);
  const locked = started && !seriesOver;

  return (
    <MiniPage
      code="xoxduel"
      title="XOX Duel"
      stats={[
        { label: who('X'), value: score.X },
        { label: who('O'), value: score.O },
        { label: 'Seri', value: score.seri },
        { label: 'Ronde', value: started ? `${round}/${bestOf}` : '—' },
        ...(mode === 'cpu' ? [{ label: 'Rekor M/K/S', value: `${stats.menang}/${stats.kalah}/${stats.seri}` }] : []),
      ]}
    >
      <AutoBanner on={auto} />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Mode" value={mode} disabled={locked} onChange={setMode} options={[['cpu', 'Lawan komputer'], ['duo', '2 pemain']]} />
        {mode === 'cpu' && <Segmented label="Tingkat komputer" value={level} disabled={locked} onChange={setLevel} options={LEVEL_NAMES} />}
        <Segmented label="Papan" value={variant} disabled={locked} onChange={setVariant} options={VARIANTS} />
        <Segmented label="Jumlah ronde" value={bestOf} disabled={locked} onChange={setBestOf} options={[[3, 'Terbaik dari 3'], [5, 'Terbaik dari 5']]} />
      </div>

      <div className="relative mx-auto w-full max-w-md">
        <p aria-live="polite" className="mb-2 min-h-10 text-center text-sm font-semibold text-highlighted">
          {!started ? 'Pilih pengaturan, lalu tekan Mulai.' : res ? (res === 'draw' ? 'Seri!' : `${who(res.win)} menang ronde ini!`) : cpuTurn ? '🤖 Komputer berpikir…' : `Giliran ${who(g.turn)} — ketuk kotak kosong`}
          {g.three && started && !res && <span className="block text-xs font-normal text-muted">Tanda pudar = tanda tertua, hilang saat pemiliknya menaruh tanda ke-4.</span>}
        </p>
        <div className="grid aspect-square gap-1.5 rounded-2xl bg-elevated p-1.5 ring-1 ring-default" style={{ gridTemplateColumns: `repeat(${g.n}, 1fr)` }}>
          {g.cells.map((c, i) => {
            const win = line.includes(i);
            return (
              <button
                key={i}
                type="button"
                onClick={() => click(i)}
                aria-disabled={!humanTurn || c !== null}
                aria-label={`Baris ${Math.floor(i / g.n) + 1} kolom ${(i % g.n) + 1}: ${c ?? 'kosong'}${win ? ', garis menang' : ''}`}
                className={cx('relative flex items-center justify-center rounded-xl bg-default transition', humanTurn && c === null && 'cursor-pointer hover:bg-primary/10', win && 'bg-warning/25 ring-4 ring-warning')}
              >
                {c && <MarkIcon m={c} fading={oldest(c) === i} />}
                {win && (
                  <span className="absolute right-1 top-0.5 text-xs font-bold text-warning" aria-hidden>
                    ★
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {!started && (
          <Overlay title="XOX Duel" emoji="❌⭕" actions={<Button icon="play" onClick={start}>Mulai</Button>}>
            Susun {variant === 'lima' ? 'empat' : 'tiga'} tanda sejajar lebih dulu — mendatar, tegak, atau miring.
            {variant === 'tiga' && ' Tiap pemain hanya punya 3 tanda: tanda ke-4 menghapus tanda tertua, jadi tidak ada seri.'} Seri terbaik dari {bestOf} ronde.
          </Overlay>
        )}
        {started && res && !seriesOver && (
          <Overlay title={res === 'draw' ? 'Seri!' : `${who(res.win)} menang!`} emoji={res === 'draw' ? '🤝' : '🎉'} actions={<Button icon="arrow-right" onClick={nextRound}>Ronde {round + 1}</Button>}>
            Skor {score.X} – {score.O}, seri {score.seri}. Ronde berikutnya dimulai oleh {who(round % 2 === 0 ? 'X' : 'O')}.
          </Overlay>
        )}
        {seriesOver && (
          <Overlay
            title={champion ? `${who(champion)} juara!` : 'Seri berakhir imbang'}
            emoji={champion && (mode === 'duo' || champion === 'X') ? '🏆' : champion ? '🤖' : '🤝'}
            actions={<Button icon="refresh-cw" onClick={start}>Main lagi</Button>}
          >
            Skor akhir {score.X} – {score.O}, seri {score.seri}.{mode === 'cpu' && ` Rekor lawan komputer: ${stats.menang} menang, ${stats.kalah} kalah, ${stats.seri} seri.`}
            {assisted && ' Bot sempat menggantikanmu — hasil ini tidak dicatat.'}
          </Overlay>
        )}
      </div>
      {locked && !res && (
        <div className="text-center">
          <Button size="xs" variant="ghost" color="neutral" icon="rotate-ccw" onClick={() => setStarted(false)}>
            Ubah pengaturan / ulang
          </Button>
        </div>
      )}
    </MiniPage>
  );
}
