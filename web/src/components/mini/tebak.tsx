'use client';
// ================================================================
// tebak.tsx — Tebak Kata (Indonesia, ganti pukul 00.00 WIB) & Tebak Kata English (4–7 huruf, ganti tengah malam lokal).
// Satu mesin (logic/tebak.ts), daftar kata terpisah (words/*). Harian / latihan / arsip, mode sulit, statistik, bagikan.
// ================================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { AutoBanner, load, MiniPage, save, Segmented, sfx, submitScore, useIdle, useSaved } from './kit';
import { currentStreak, edition, emptyStats, hardError, keyColors, LANGS, msToNext, nilai, record, shareText, TRIES, wordOf, type Lang, type Res, type Stats } from './logic/tebak';

type Mode = 'harian' | 'latihan' | 'arsip';
interface Saved {
  edisi: number;
  jawaban?: string; // latihan
  tebakan: string[];
  status: 'main' | 'menang' | 'kalah';
  modeSulit: boolean;
  bot?: boolean;
}
interface Words {
  JAWABAN: string[];
  SAH: string;
}
const LISTS: Record<string, () => Promise<Words>> = {
  'id-5': () => import('./words/id5'),
  'en-4': () => import('./words/en4'),
  'en-5': () => import('./words/en5'),
  'en-6': () => import('./words/en6'),
  'en-7': () => import('./words/en7'),
};
const ROWS = ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-'];
const FLIP_MS = 300;

export const TebakID = () => <TebakKata lang={LANGS.id} code="tebak" tz="Asia/Jakarta" n={5} />;
export function TebakEN() {
  const [len, setLen] = useSaved('tebaken.panjang', 5);
  return <TebakKata key={len} lang={LANGS.en} code="tebaken" n={len} setLen={setLen} />; // ganti panjang → statistik & simpanan sendiri
}

function TebakKata({ lang, code, tz, n, setLen }: { lang: Lang; code: string; tz?: string; n: number; setLen?: (v: number) => void }) {
  const en = lang.code === 'en';
  const prefix = en ? `${code}.${n}` : code;
  const [words, setWords] = useState<{ key: string; answers: string[]; valid: Set<string> } | null>(null);
  const [mode, setMode] = useState<Mode>('harian');
  const [cb, setCb] = useSaved(`${code}.kontras`, false);
  const [stats, setStats] = useSaved<Stats>(`${prefix}.statistik`, emptyStats());
  const [game, setGame] = useState<Saved | null>(null);
  const [cur, setCur] = useState('');
  const [msg, setMsg] = useState('');
  const [shake, setShake] = useState(false);
  const [anim, setAnim] = useState(-1); // baris yang sedang dibuka
  const [revealing, setRevealing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [showStats, setShowStats] = useState(false);
  const [arsip, setArsip] = useState(1);
  const [shareBox, setShareBox] = useState('');
  const msgT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const today = edition(new Date(now), tz);
  const key = `${lang.code}-${n}`;

  // muat daftar kata (dipisah per panjang agar unduhan kecil)
  useEffect(() => {
    let live = true;
    void LISTS[key]().then((m) => live && setWords({ key, answers: m.JAWABAN, valid: new Set(m.SAH.split(' ')) }));
    return () => {
      live = false;
    };
  }, [key]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const storeKey = (m: Mode) => `${prefix}.${m}`;
  /** Buka permainan untuk mode tertentu: harian dipulihkan bila edisinya sama (tanpa animasi). */
  const open = useCallback(
    (m: Mode, ed?: number) => {
      if (!words || words.key !== key) return;
      const saved = load<Saved | null>(storeKey(m), null);
      const want = m === 'harian' ? edition(new Date(), tz) : m === 'arsip' ? ed ?? saved?.edisi ?? 1 : saved?.edisi ?? 0;
      let g: Saved;
      if (saved && saved.edisi === want && (m !== 'latihan' || saved.status === 'main')) g = saved;
      else if (m === 'latihan') g = { edisi: 0, jawaban: words.answers[Math.floor(Math.random() * words.answers.length)], tebakan: [], status: 'main', modeSulit: saved?.modeSulit ?? false };
      else g = { edisi: want, tebakan: [], status: 'main', modeSulit: saved?.modeSulit ?? false };
      setMode(m);
      setGame(g);
      setCur('');
      setAnim(-1);
      setShareBox('');
      if (m === 'arsip') setArsip(g.edisi);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [words, key, prefix, tz],
  );
  useEffect(() => {
    if (words?.key === key) queueMicrotask(() => open('harian'));
  }, [words, key, open]);

  const answer = game && words ? (game.jawaban ?? wordOf(game.edisi, words.answers)) : '';
  const rows = useMemo(() => (game ? game.tebakan.map((g) => ({ guess: g, res: nilai(g, answer) })) : []), [game, answer]);
  const keys = useMemo(() => keyColors(revealing ? rows.slice(0, -1) : rows), [rows, revealing]); // keyboard diperbarui setelah semua kotak terbuka
  const done = game?.status !== 'main';
  const auto = useIdle(!!game && !done && !revealing);

  const flash = (t: string, ms = 1800) => {
    setMsg(t);
    clearTimeout(msgT.current);
    msgT.current = setTimeout(() => setMsg(''), ms);
  };
  const bad = (t: string) => {
    flash(t);
    setShake(true);
    setTimeout(() => setShake(false), 400);
    sfx(180, 0.12, 'square', 0.03);
  };

  const submit = (guess = cur, byBot = false) => {
    if (!game || !words || done || revealing) return;
    if (guess.length < n) return bad(lang.msg.short);
    if (!words.valid.has(guess)) return bad(lang.msg.notFound);
    if (game.tebakan.includes(guess)) return bad(lang.msg.tried);
    if (game.modeSulit) {
      const e = hardError(guess, rows, lang);
      if (e) return bad(e);
    }
    const tebakan = [...game.tebakan, guess];
    const won = guess === answer;
    const status = won ? 'menang' : tebakan.length >= TRIES ? 'kalah' : 'main';
    const g: Saved = { ...game, tebakan, status, bot: game.bot || byBot };
    setGame(g);
    save(storeKey(mode), g); // simpan setelah setiap tebakan
    setCur('');
    setAnim(tebakan.length - 1);
    setRevealing(true);
    setTimeout(
      () => {
        setRevealing(false);
        if (won) {
          flash(lang.msg.wins[tebakan.length - 1], 2500);
          sfx(880, 0.3, 'triangle', 0.05);
        } else if (status === 'kalah') flash(lang.msg.lose(answer.toUpperCase()), 4000);
        if (status !== 'main' && mode === 'harian' && !g.bot) {
          setStats((s) => record(s, g.edisi, won, tebakan.length));
          if (won) void submitScore(code, (TRIES + 1 - tebakan.length) * 100 + (g.modeSulit ? 50 : 0), { edisi: g.edisi, n, tebakan: tebakan.length });
        }
        if (status !== 'main') setTimeout(() => setShowStats(mode === 'harian'), 1200);
      },
      n * FLIP_MS + 250,
    );
  };

  const type = (k: string) => {
    if (!game || done || revealing) return; // abaikan saat animasi / selesai
    if (k === 'enter') return submit();
    if (k === 'hapus') return setCur((c) => c.slice(0, -1));
    if (/^[a-z]$/.test(k)) setCur((c) => (c.length < n ? c + k : c)); // huruf ke-(n+1) diabaikan
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement).closest('input, textarea, select')) return;
      const k = e.key === 'Enter' ? 'enter' : e.key === 'Backspace' ? 'hapus' : e.key.toLowerCase();
      if (k === 'enter' || k === 'hapus' || /^[a-z]$/.test(k)) {
        e.preventDefault();
        type(k);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  // bot pengganti (5 menit tanpa sentuhan): tebak kata yang cocok dengan semua petunjuk
  useEffect(() => {
    if (!auto || !words || !game) return;
    const t = setTimeout(() => {
      const fits = (w: string) => !game.tebakan.includes(w) && rows.every((r) => nilai(r.guess, w).join() === r.res.join());
      const pool = words.answers.filter(fits);
      const w = pool[Math.floor(Math.random() * pool.length)] ?? [...words.valid].find(fits);
      if (w) submit(w, true);
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, game, words]);

  const share = async () => {
    if (!game) return;
    const label = mode === 'harian' ? game.edisi : mode === 'arsip' ? `#${game.edisi} (arsip)` : en ? '(practice)' : '(latihan)';
    const text = shareText(`${lang.name}${en ? ` ${n}` : ''}`, label, rows.map((r) => r.res), game.status === 'menang', game.modeSulit, cb);
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        flash(en ? 'Copied to clipboard' : 'Disalin ke papan klip');
      }
    } catch {
      setShareBox(text); // salin manual
    }
  };

  const colors = (r: Res) =>
    r === 'hijau' ? (cb ? 'bg-orange-500 border-orange-500 text-white' : 'bg-emerald-600 border-emerald-600 text-white') : r === 'kuning' ? (cb ? 'bg-sky-500 border-sky-500 text-white' : 'bg-amber-500 border-amber-500 text-white') : 'bg-neutral-500 border-neutral-500 text-white dark:bg-neutral-700 dark:border-neutral-700';
  const resName = (r: Res) => (en ? { hijau: 'correct', kuning: 'present', abu: 'absent' } : { hijau: 'hijau', kuning: 'kuning', abu: 'abu-abu' })[r];
  const mark = (r: Res) => (r === 'hijau' ? '✓' : r === 'kuning' ? '↔' : '');
  const t = en
    ? { daily: 'Daily', practice: 'Practice', archive: 'Archive', hard: 'Hard mode', hardLock: 'Hard mode can only be turned on before the first guess', cb: 'High contrast', stats: 'Statistics', next: 'Next word in', newEd: 'New word available', open: 'Play', again: 'New word', meaning: 'Meaning', share: 'Share', played: 'Played', win: 'Win %', streak: 'Current streak', max: 'Max streak', dist: 'Guess distribution' }
    : { daily: 'Harian', practice: 'Latihan', archive: 'Arsip', hard: 'Mode sulit', hardLock: 'Mode sulit hanya bisa dinyalakan sebelum tebakan pertama', cb: 'Ramah buta warna', stats: 'Statistik', next: 'Kata berikutnya dalam', newEd: 'Edisi baru tersedia', open: 'Buka', again: 'Kata baru', meaning: 'Arti kata', share: 'Bagikan', played: 'Main', win: '% Menang', streak: 'Rentetan', max: 'Terpanjang', dist: 'Sebaran tebakan' };
  const left = msToNext(new Date(now), tz);
  const hms = [left / 3600e3, (left / 60e3) % 60, (left / 1e3) % 60].map((x) => String(Math.floor(x)).padStart(2, '0')).join(':');
  const lastRow = rows.at(-1);

  return (
    <MiniPage
      code={code}
      title={lang.name}
      stats={[
        { label: mode === 'harian' ? (en ? 'Word' : 'Edisi') : mode === 'arsip' ? t.archive : t.practice, value: mode === 'latihan' ? '∞' : `#${game?.edisi ?? '…'}` },
        { label: t.streak, value: currentStreak(stats, today) },
        { label: t.next, value: hms, icon: 'timer' },
      ]}
      tools={
        <Button size="xs" variant="soft" icon="chart-column" onClick={() => setShowStats(!showStats)}>
          {t.stats}
        </Button>
      }
    >
      <AutoBanner on={auto} />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Mode" value={mode} disabled={revealing} onChange={(m) => open(m)} options={[['harian', t.daily], ['latihan', t.practice], ['arsip', t.archive]]} />
        {setLen && <Segmented label="Length" value={n} disabled={revealing} onChange={setLen} options={[4, 5, 6, 7].map((x) => [x, `${x} letters`] as const)} />}
        <label className="flex items-center gap-1.5 text-xs font-semibold" title={t.hardLock}>
          <input
            type="checkbox"
            checked={!!game?.modeSulit}
            disabled={!game || (!game.modeSulit && game.tebakan.length > 0)}
            onChange={(e) => {
              if (!game) return;
              const g = { ...game, modeSulit: e.target.checked };
              setGame(g);
              save(storeKey(mode), g);
            }}
          />
          {t.hard}
        </label>
        <label className="flex items-center gap-1.5 text-xs font-semibold">
          <input type="checkbox" checked={cb} onChange={(e) => setCb(e.target.checked)} /> {t.cb}
        </label>
        {mode === 'arsip' && (
          <span className="flex items-center gap-1 text-xs">
            #
            <input type="number" min={1} max={Math.max(1, today - 1)} value={arsip} onChange={(e) => setArsip(Number(e.target.value))} className="w-16 rounded bg-elevated px-1.5 py-0.5 ring-1 ring-default" />
            <Button size="xs" onClick={() => open('arsip', Math.max(1, Math.min(today, Math.round(arsip) || 1)))}>
              {t.open}
            </Button>
          </span>
        )}
      </div>
      {mode === 'harian' && game && game.edisi < today && (
        <div className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm ring-1 ring-primary/30">
          ✨ {t.newEd} (#{today})
          <Button size="xs" className="ms-auto" onClick={() => open('harian')}>
            {t.open}
          </Button>
        </div>
      )}

      <div className="relative flex flex-col items-center gap-3">
        <div aria-live="assertive" className={cx('pointer-events-none absolute top-1 z-10 rounded-lg bg-inverted px-3 py-2 text-sm font-bold text-inverted shadow-lg transition-opacity', msg ? 'opacity-100' : 'opacity-0')}>
          {msg}
        </div>
        <div className="sr-only" aria-live="polite">
          {lastRow && !revealing ? [...lastRow.guess].map((c, i) => `${c.toUpperCase()}, ${resName(lastRow.res[i])}`).join('; ') : ''}
        </div>
        {!words || !game ? (
          <div className="py-20 text-sm text-muted">Memuat daftar kata…</div>
        ) : (
          <div className="grid gap-1.5" style={{ gridTemplateRows: `repeat(${TRIES}, 1fr)`, width: `min(100%, ${n * 3.6}rem)` }}>
            {Array.from({ length: TRIES }, (_, r) => {
              const row = rows[r];
              const text = row?.guess ?? (r === rows.length ? cur : '');
              return (
                <div key={r} className={cx('grid gap-1.5', r === rows.length && shake && 'wg-shake')} style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
                  {Array.from({ length: n }, (_, i) => {
                    const ch = text[i];
                    const res = row?.res[i];
                    const win = game.status === 'menang' && r === rows.length - 1 && !revealing;
                    return (
                      <div
                        key={i}
                        role="img"
                        aria-label={ch ? `${ch.toUpperCase()}${res ? `, ${resName(res)}` : ''}` : en ? 'empty' : 'kosong'}
                        className={cx(
                          'relative flex aspect-square items-center justify-center rounded-md border-2 text-[clamp(1.1rem,6vw,2rem)] font-extrabold uppercase select-none',
                          res ? colors(res) : ch ? 'border-neutral-500 text-highlighted' : 'border-default',
                          !res && ch && r === rows.length && i === cur.length - 1 && 'wg-pop',
                          res && r === anim && 'wg-flip',
                          win && 'wg-bounce',
                        )}
                        style={res && r === anim ? { animationDelay: `${i * FLIP_MS}ms`, transitionDelay: `${i * FLIP_MS + 250}ms` } : win ? { animationDelay: `${i * 100}ms` } : undefined}
                      >
                        {ch}
                        {res && mark(res) && <span className="absolute right-0.5 top-0 text-[0.55rem] leading-none opacity-80">{mark(res)}</span>}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {done && game && words && !revealing && (
          <section className="animate-pop w-full max-w-md rounded-2xl bg-elevated p-4 text-center ring-1 ring-default">
            <div className="text-lg font-bold text-highlighted">{game.status === 'menang' ? lang.msg.wins[game.tebakan.length - 1] : lang.msg.lose(answer.toUpperCase())}</div>
            <div className="mt-1 text-sm text-muted">
              {t.meaning}:{' '}
              <a className="font-semibold text-primary underline" target="_blank" rel="noreferrer" href={en ? `https://en.wiktionary.org/wiki/${answer}` : `https://kbbi.kemdikbud.go.id/entri/${answer}`}>
                {answer.toUpperCase()} ↗
              </a>
              {game.bot && <div>🤖 {en ? 'The bot finished this game — not counted.' : 'Bot menyelesaikan permainan ini — tidak dihitung.'}</div>}
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button icon="share-2" onClick={share}>
                {t.share}
              </Button>
              {mode !== 'harian' && (
                <Button variant="soft" icon="refresh-cw" onClick={() => (mode === 'latihan' ? (save(storeKey('latihan'), null), open('latihan')) : open('arsip', Math.max(1, game.edisi - 1)))}>
                  {mode === 'latihan' ? t.again : `#${Math.max(1, game.edisi - 1)}`}
                </Button>
              )}
            </div>
            {mode === 'harian' && (
              <div className="mt-2 text-xs text-muted">
                {t.next} <b className="tabular-nums text-highlighted">{hms}</b>
              </div>
            )}
            {shareBox && <textarea readOnly value={shareBox} rows={8} className="mt-2 w-full rounded bg-default p-2 font-mono text-xs ring-1 ring-default" onFocus={(e) => e.target.select()} />}
          </section>
        )}

        {showStats && (
          <section className="w-full max-w-md rounded-2xl bg-elevated p-4 ring-1 ring-default">
            <h2 className="text-center font-bold text-highlighted">
              {t.stats} {en && `(${n} letters)`}
            </h2>
            <dl className="mt-2 grid grid-cols-4 text-center">
              {[
                [t.played, stats.main],
                [t.win, stats.main ? Math.round((stats.menang / stats.main) * 100) : 0],
                [t.streak, currentStreak(stats, today)],
                [t.max, stats.terpanjang],
              ].map(([l, v]) => (
                <div key={l}>
                  <dd className="text-2xl font-extrabold text-highlighted">{v}</dd>
                  <dt className="text-[0.7rem] text-muted">{l}</dt>
                </div>
              ))}
            </dl>
            <h3 className="mt-3 text-sm font-semibold">{t.dist}</h3>
            <ol className="mt-1 flex flex-col gap-1">
              {stats.sebaran.map((c, i) => {
                const mine = mode === 'harian' && game?.status === 'menang' && game.edisi === stats.edisiTerakhir && game.tebakan.length === i + 1;
                return (
                  <li key={i} className="flex items-center gap-2 text-xs">
                    <span className="w-3 font-bold">{i + 1}</span>
                    <span className={cx('rounded px-1.5 py-0.5 text-end font-bold text-white', mine ? 'bg-emerald-600' : 'bg-neutral-500')} style={{ width: `${Math.max(8, (c / Math.max(1, ...stats.sebaran)) * 100)}%` }}>
                      {c}
                      {mine && ' ◀'}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        <div className="flex w-full max-w-lg flex-col gap-1.5 select-none" aria-label="Keyboard">
          {ROWS.map((row) => (
            <div key={row} className="flex justify-center gap-1">
              {[...row].map((k) => {
                const name = k === '+' ? 'enter' : k === '-' ? 'hapus' : k;
                const r = keys[k];
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => type(name)}
                    aria-label={k === '+' ? 'Enter' : k === '-' ? (en ? 'Delete' : 'Hapus') : `${k.toUpperCase()}${r ? `, ${resName(r)}` : ''}`}
                    className={cx('relative flex h-12 min-w-0 flex-1 items-center justify-center rounded-md text-sm font-bold uppercase sm:h-14', name.length > 1 ? 'max-w-20 flex-[1.5] text-[0.65rem] sm:text-xs' : 'max-w-11', r ? colors(r) : 'bg-accented text-highlighted')}
                  >
                    {k === '+' ? 'Enter' : k === '-' ? '⌫' : k}
                    {r && mark(r) && <span className="absolute right-0.5 top-0 text-[0.5rem] leading-none">{mark(r)}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </MiniPage>
  );
}
