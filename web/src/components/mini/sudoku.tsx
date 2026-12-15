'use client';
// ================================================================
// sudoku.tsx — Sudoku 4 tingkat: soal dibuat di Web Worker (selalu satu solusi), catatan, sorotan, pemeriksaan
// konflik / jawaban, batas 3 salah (opsional), 3 petunjuk, undo/redo tanpa batas, jeda menyembunyikan papan, simpan otomatis.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { AutoBanner, fmtTime, load, MiniPage, Overlay, save, Segmented, sfx, submitScore, useIdle, usePauseOnHide, useSaved } from './kit';
import { box, col, conflicts, LEVELS, place, row, solved, type Level } from './logic/sudoku';

interface Snap {
  values: number[];
  notes: number[];
}
interface Save extends Snap {
  level: Level;
  puzzle: number[];
  solution: number[];
  time: number;
  mistakes: number;
  hints: number;
  past: Snap[];
  future: Snap[];
  over: '' | 'menang' | 'kalah';
  bot?: boolean;
}
const KEY = 'sudoku.save';
const MAX_HINTS = 3;
const MAX_MISTAKES = 3;

export default function SudokuGame() {
  const [level, setLevel] = useSaved<Level>('sudoku.level', 1);
  const [check, setCheck] = useSaved<'konflik' | 'jawaban'>('sudoku.check', 'konflik');
  const [limit, setLimit] = useSaved('sudoku.limit', false);
  const [best, setBest] = useSaved<Record<string, number>>('sudoku.best', {});
  const [g, setG] = useState<Save | null>(() => load<Save | null>(KEY, null));
  const [sel, setSel] = useState(-1);
  const [noteMode, setNoteMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [record, setRecord] = useState(false);
  const worker = useRef<Worker | null>(null);
  const playing = !!g && !g.over && !paused && !busy;
  const auto = useIdle(playing);
  usePauseOnHide(() => playing && setPaused(true));

  const commit = (n: Save) => {
    setG(n);
    save(KEY, n); // simpan otomatis
  };
  const newGame = (lv: Level = level) => {
    setBusy(true);
    worker.current?.terminate();
    const w = new Worker(new URL('./logic/sudoku.worker.ts', import.meta.url));
    worker.current = w;
    w.onmessage = (e: MessageEvent<{ puzzle: number[]; solution: number[] }>) => {
      const { puzzle, solution } = e.data;
      commit({ level: lv, puzzle, solution, values: [...puzzle], notes: Array(81).fill(0), time: 0, mistakes: 0, hints: 0, past: [], future: [], over: '' });
      setSel(-1);
      setPaused(false);
      setRecord(false);
      setBusy(false);
      w.terminate();
    };
    w.postMessage({ level: lv });
  };
  useEffect(() => () => worker.current?.terminate(), []);

  // jam (bisa dijeda)
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setG((x) => (x && !x.over ? { ...x, time: x.time + 1 } : x)), 1000);
    return () => clearInterval(t);
  }, [playing]);
  useEffect(() => {
    if (g) save(KEY, g);
  }, [g?.time]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Ubah papan + catat riwayat undo; periksa salah / menang. */
  const change = (next: Snap, opts: { mistake?: boolean; hint?: boolean; bot?: boolean } = {}) => {
    if (!g) return;
    const mistakes = g.mistakes + (opts.mistake ? 1 : 0);
    let over: Save['over'] = '';
    if (solved(next.values)) over = 'menang';
    else if (limit && check === 'jawaban' && mistakes >= MAX_MISTAKES) over = 'kalah';
    const bot = g.bot || opts.bot;
    commit({ ...g, ...next, mistakes, hints: g.hints + (opts.hint ? 1 : 0), past: [...g.past, { values: g.values, notes: g.notes }], future: [], over, bot });
    if (over === 'menang') {
      sfx(990, 0.4, 'triangle', 0.05);
      if (!bot) {
        const k = String(g.level);
        if (!best[k] || g.time < best[k]) {
          setBest({ ...best, [k]: g.time });
          setRecord(true);
        }
        void submitScore('sudoku', Math.max(100, g.level * 1000 - g.time - g.hints * 100), { level: g.level, time: g.time, hints: g.hints });
      }
    } else if (over === 'kalah') sfx(160, 0.4, 'sawtooth', 0.05);
  };

  const input = (d: number) => {
    if (!playing || !g || sel < 0 || g.puzzle[sel]) return; // angka bawaan tidak bisa diubah
    if (noteMode && d) {
      if (g.values[sel]) return;
      const notes = [...g.notes];
      notes[sel] ^= 1 << d;
      return change({ values: g.values, notes });
    }
    if (g.values[sel] === d) return;
    const wrong = d !== 0 && check === 'jawaban' && d !== g.solution[sel];
    change(place(g.values, g.notes, sel, d), { mistake: wrong });
    sfx(wrong ? 200 : 600, 0.05);
  };
  const undo = () => {
    if (!g?.past.length || !playing) return;
    const prev = g.past.at(-1)!;
    commit({ ...g, ...prev, past: g.past.slice(0, -1), future: [{ values: g.values, notes: g.notes }, ...g.future] });
  };
  const redo = () => {
    if (!g?.future.length || !playing) return;
    const [nx, ...rest] = g.future;
    commit({ ...g, ...nx, past: [...g.past, { values: g.values, notes: g.notes }], future: rest });
  };
  const hint = (byBot = false) => {
    if (!g || !playing || (!byBot && g.hints >= MAX_HINTS)) return;
    const empty = g.values.flatMap((v, i) => (v !== g.solution[i] ? [i] : []));
    const i = sel >= 0 && empty.includes(sel) ? sel : empty[Math.floor(Math.random() * empty.length)];
    if (i === undefined) return;
    setSel(i);
    change(place(g.values, g.notes, i, g.solution[i]), { hint: !byBot, bot: byBot });
  };

  // bot pengganti: isi satu sel benar tiap 1,5 dtk
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => hint(true), 1500);
    return () => clearTimeout(t);
  });  

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!g || (e.target as HTMLElement).closest('input, textarea, select')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') return e.preventDefault(), e.shiftKey ? redo() : undo();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') return e.preventDefault(), redo();
      if (/^[1-9]$/.test(e.key)) return input(Number(e.key));
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') return input(0);
      if (e.key.toLowerCase() === 'n') return setNoteMode((m) => !m);
      const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (mv) {
        e.preventDefault();
        setSel((s) => (s < 0 ? 40 : Math.max(0, Math.min(80, s + mv))));
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const bad = g ? (check === 'konflik' ? conflicts(g.values) : new Set(g.values.flatMap((v, i) => (v && v !== g.solution[i] ? [i] : [])))) : new Set<number>();
  const counts = Array(10).fill(0);
  g?.values.forEach((v) => counts[v]++);
  const selVal = g && sel >= 0 ? g.values[sel] : 0;

  return (
    <MiniPage
      code="sudoku"
      title="Sudoku"
      stats={[
        { label: 'Tingkat', value: g ? LEVELS[g.level].name : '—' },
        { label: 'Waktu', value: fmtTime(g?.time ?? 0), icon: 'timer' },
        { label: 'Salah', value: limit && check === 'jawaban' ? `${g?.mistakes ?? 0}/${MAX_MISTAKES}` : (g?.mistakes ?? 0) },
        { label: 'Petunjuk', value: `${MAX_HINTS - (g?.hints ?? 0)} sisa` },
        { label: `Rekor ${LEVELS[g?.level ?? level].name}`, value: best[g?.level ?? level] ? fmtTime(best[g?.level ?? level]) : '—', icon: 'trophy' },
      ]}
      tools={
        g && !g.over ? (
          <Button size="xs" variant="soft" icon={paused ? 'play' : 'pause'} onClick={() => setPaused(!paused)}>
            {paused ? 'Lanjut' : 'Jeda'}
          </Button>
        ) : null
      }
    >
      <AutoBanner on={auto} />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Tingkat" value={level} disabled={busy} onChange={setLevel} options={([1, 2, 3, 4] as const).map((k) => [k, `${LEVELS[k].name} (${LEVELS[k].clues.join('–')})`] as const)} />
        <Button size="xs" icon="sparkles" loading={busy} onClick={() => newGame()}>
          Soal baru
        </Button>
        <Segmented label="Pemeriksaan" value={check} onChange={setCheck} options={[['konflik', 'Periksa: angka kembar'], ['jawaban', 'Periksa: jawaban salah']]} />
        <label className="flex items-center gap-1.5 text-xs font-semibold" title="Hanya berlaku pada pemeriksaan jawaban">
          <input type="checkbox" checked={limit} onChange={(e) => setLimit(e.target.checked)} disabled={check !== 'jawaban'} /> Batas 3 salah
        </label>
      </div>

      <div className="flex flex-col items-center gap-3 lg:flex-row lg:items-start lg:justify-center">
        <div className="relative w-full max-w-[min(100%,30rem)]">
          <div role="grid" aria-label="Papan Sudoku" className="grid aspect-square grid-cols-9 overflow-hidden rounded-xl border-2 border-neutral-700 bg-default dark:border-neutral-300">
            {Array.from({ length: 81 }, (_, i) => {
              const v = g?.values[i] ?? 0;
              const given = !!g?.puzzle[i];
              const isSel = i === sel;
              const peer = sel >= 0 && (row(i) === row(sel) || col(i) === col(sel) || box(i) === box(sel));
              const same = !!selVal && v === selVal;
              const wrong = bad.has(i) && !given;
              return (
                <button
                  key={i}
                  type="button"
                  role="gridcell"
                  onClick={() => setSel(i)}
                  aria-label={`Baris ${row(i) + 1} kolom ${col(i) + 1}: ${v || 'kosong'}${given ? ', bawaan' : ''}${wrong ? ', salah' : ''}`}
                  className={cx(
                    'relative flex items-center justify-center border-neutral-300 text-[clamp(1rem,5vw,1.6rem)] dark:border-neutral-600',
                    col(i) % 3 === 2 && col(i) !== 8 ? 'border-r-2 border-r-neutral-700 dark:border-r-neutral-300' : col(i) !== 8 && 'border-r',
                    row(i) % 3 === 2 && row(i) !== 8 ? 'border-b-2 border-b-neutral-700 dark:border-b-neutral-300' : row(i) !== 8 && 'border-b',
                    isSel ? 'bg-primary/35' : same ? 'bg-primary/20' : peer ? 'bg-primary/8' : '',
                    given ? 'font-bold text-highlighted' : 'font-semibold text-primary',
                    wrong && 'bg-error/15 text-error',
                  )}
                >
                  {!paused && v ? v : null}
                  {wrong && !paused && <span className="absolute right-0.5 top-0 text-[0.6rem] leading-none">✗</span>}
                  {!paused && !v && g?.notes[i] ? (
                    <span className="absolute inset-0.5 grid grid-cols-3 text-[clamp(0.45rem,1.6vw,0.65rem)] leading-none text-muted">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                        <span key={d} className={cx('flex items-center justify-center', selVal === d && 'font-bold text-primary')}>
                          {g.notes[i] & (1 << d) ? d : ''}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {!g && !busy && (
            <Overlay title="Sudoku" emoji="🔢" actions={<Button icon="play" onClick={() => newGame()}>Mulai</Button>}>
              Isi angka 1–9 sehingga setiap baris, kolom, dan kotak 3×3 memuat semuanya tepat satu kali. Pilih sel, lalu ketuk angka.
            </Overlay>
          )}
          {busy && <Overlay title="Membuat soal…" emoji="⏳">Memastikan soal punya tepat satu jawaban.</Overlay>}
          {paused && g && !g.over && <Overlay title="Jeda" emoji="⏸️" actions={<Button icon="play" onClick={() => setPaused(false)}>Lanjut</Button>}>Papan disembunyikan selama jeda.</Overlay>}
          {g?.over && (
            <Overlay title={g.over === 'menang' ? 'Sudoku selesai!' : '3 kesalahan — kalah'} emoji={g.over === 'menang' ? '🏆' : '😵'} actions={<Button icon="refresh-cw" onClick={() => newGame()}>Main lagi</Button>}>
              {LEVELS[g.level].name} · {fmtTime(g.time)} · {g.hints} petunjuk
              {record && ' · 🎉 Rekor baru!'}
              {g.bot && <div>Bot sempat membantu — rekor tidak dicatat.</div>}
            </Overlay>
          )}
        </div>

        <div className="flex w-full max-w-[30rem] flex-col gap-2 lg:w-64">
          <div className="grid grid-cols-5 gap-1.5 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => input(d)}
                aria-label={`Angka ${d}, sudah ${counts[d]} dari 9`}
                className={cx('relative flex h-12 items-center justify-center rounded-lg bg-elevated text-xl font-bold ring-1 ring-default hover:bg-primary/10', counts[d] >= 9 && 'opacity-35', noteMode && 'text-sm text-muted')}
              >
                {d}
                <span className="absolute bottom-0.5 right-1 text-[0.55rem] font-normal text-muted">{9 - counts[d]}</span>
              </button>
            ))}
            <button type="button" onClick={() => input(0)} className="flex h-12 items-center justify-center rounded-lg bg-elevated text-sm font-semibold ring-1 ring-default" aria-label="Hapus angka">
              ⌫
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button size="sm" variant={noteMode ? 'solid' : 'soft'} icon="pencil" onClick={() => setNoteMode(!noteMode)} aria-pressed={noteMode}>
              Catatan {noteMode ? 'ON' : 'OFF'}
            </Button>
            <Button size="sm" variant="soft" icon="lightbulb" disabled={!g || (g.hints ?? 0) >= MAX_HINTS} onClick={() => hint()}>
              Petunjuk ({MAX_HINTS - (g?.hints ?? 0)})
            </Button>
            <Button size="sm" variant="soft" color="neutral" icon="undo-2" disabled={!g?.past.length} onClick={undo}>
              Undo
            </Button>
            <Button size="sm" variant="soft" color="neutral" icon="redo-2" disabled={!g?.future.length} onClick={redo}>
              Redo
            </Button>
          </div>
          <p className="text-xs text-muted">Keyboard: 1–9 isi · 0/Backspace hapus · panah pindah · N catatan · Ctrl+Z / Ctrl+Y undo / redo.</p>
        </div>
      </div>
    </MiniPage>
  );
}

