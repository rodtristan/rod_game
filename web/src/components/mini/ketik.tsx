'use client';
// ================================================================
// ketik.tsx — Uji Ketik: mode waktu (15/30/60/120 dtk) atau jumlah kata (10/25/50/100), Indonesia / Inggris,
// opsi tanda baca & angka, grafik WPM per detik, rekor per mode. Tab lalu Enter = ulang, Esc = berhenti.
// ================================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { MiniPage, Segmented, submitScore, useSaved } from './kit';
import { back, genWords, input, marks, newKetik, stats, type Ketik } from './logic/ketik';
import { KATA_EN, KATA_ID } from './words/ketik';

type Mode = 'waktu' | 'kata';
const AMOUNTS: Record<Mode, readonly number[]> = { waktu: [15, 30, 60, 120], kata: [10, 25, 50, 100] };
const MARK_CLS = { belum: 'text-muted', benar: 'text-highlighted', salah: 'text-error underline decoration-2', lebih: 'text-error/70 line-through' };

export default function UjiKetik() {
  const [mode, setMode] = useSaved<Mode>('ketik.mode', 'waktu');
  const [amount, setAmount] = useSaved('ketik.amount', 60);
  const [lang, setLang] = useSaved<'id' | 'en'>('ketik.lang', 'id');
  const [punct, setPunct] = useSaved('ketik.punct', false);
  const [nums, setNums] = useSaved('ketik.nums', false);
  const [round, setRound] = useState(0);
  const key = `${lang}-${mode}-${amount}${punct ? '-p' : ''}${nums ? '-n' : ''}`;
  const settings = (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented label="Bahasa" value={lang} onChange={setLang} options={[['id', '🇮🇩 Indonesia'], ['en', '🇬🇧 English']]} />
      <Segmented label="Mode" value={mode} onChange={(m) => (setMode(m), setAmount(m === 'waktu' ? 60 : 25))} options={[['waktu', '⏱ Waktu'], ['kata', '🔤 Jumlah kata']]} />
      <Segmented label={mode === 'waktu' ? 'Detik' : 'Kata'} value={amount} onChange={setAmount} options={AMOUNTS[mode].map((a) => [a, mode === 'waktu' ? `${a} dtk` : `${a} kata`] as const)} />
      <Segmented label="Tanda baca" value={punct ? 1 : 0} onChange={(v) => setPunct(v === 1)} options={[[0, 'Tanpa tanda baca'], [1, '+ Tanda baca']]} />
      <Segmented label="Angka" value={nums ? 1 : 0} onChange={(v) => setNums(v === 1)} options={[[0, 'Tanpa angka'], [1, '+ Angka']]} />
    </div>
  );
  // pengaturan berubah / ulang → tes baru (komponen dipasang ulang lewat key)
  return <Test key={key + round} cfg={{ mode, amount, lang, punct, nums, key }} settings={settings} restart={() => setRound((r) => r + 1)} />;
}

function Test({ cfg, settings, restart }: { cfg: { mode: Mode; amount: number; lang: 'id' | 'en'; punct: boolean; nums: boolean; key: string }; settings: React.ReactNode; restart: () => void }) {
  const { mode, amount, lang, punct, nums, key } = cfg;
  const [records, setRecords] = useSaved<Record<string, number>>('ketik.best', {});
  const list = lang === 'id' ? KATA_ID : KATA_EN;
  const opt = useMemo(() => ({ punct, nums }), [punct, nums]);
  const fresh = () => newKetik(genWords(list, mode === 'kata' ? amount : 60, opt));
  const [s, setS] = useState<Ketik>(fresh);
  const [t0, setT0] = useState(0);
  const [now, setNow] = useState(0);
  const [ended, setEnded] = useState<null | { secs: number }>(null);
  const [series, setSeries] = useState<{ wpm: number; raw: number }[]>([]);
  const [focused, setFocused] = useState(false);
  const [record, setRecord] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLSpanElement>(null);
  const tabbed = useRef(false);
  const secs = ended ? ended.secs : t0 ? (now - t0) / 1000 : 0;
  const st = stats(s, secs);
  const left = mode === 'waktu' ? Math.max(0, amount - secs) : null;

  const reset = restart;

  const finish = (fs: Ketik, at: number) => {
    if (ended) return;
    const r = stats(fs, at);
    setEnded({ secs: at });
    if (r.wpm > (records[key] ?? 0)) {
      setRecords({ ...records, [key]: Math.round(r.wpm) });
      setRecord(true);
    }
    if (at > 0) void submitScore('ketik', Math.round(r.wpm * (r.acc / 100)), { wpm: Math.round(r.wpm), acc: Math.round(r.acc), mode: key });
  };

  // jam: catat WPM tiap detik, akhiri mode waktu
  useEffect(() => {
    if (!t0 || ended) return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      const el = (n - t0) / 1000;
      setSeries((x) => (Math.floor(el) > x.length ? [...x, (({ wpm, raw }) => ({ wpm, raw }))(stats(s, el))] : x));
      if (mode === 'waktu' && el >= amount) finish(s, amount);
    }, 100);
    return () => clearInterval(id);
  });

  // baris aktif selalu terlihat
  useEffect(() => {
    if (active.current && box.current) box.current.scrollTop = Math.max(0, active.current.offsetTop - box.current.offsetTop - 44);
  }, [s.idx]);

  const onChange = (v: string) => {
    if (ended) return;
    const start = t0 || Date.now(); // waktu mulai saat tombol pertama ditekan
    if (!t0) setT0(start);
    let n = input(s, v, mode === 'kata');
    if (mode === 'waktu' && n.idx > n.words.length - 25) n = { ...n, words: [...n.words, ...genWords(list, 40, opt, Math.random, n.words.at(-1))] }; // teks tidak pernah habis
    setS(n);
    if (inp.current) inp.current.value = n.typed[n.idx] ?? '';
    if (n.done) finish(n, (Date.now() - start) / 1000);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      tabbed.current = true;
      return;
    }
    if (e.key === 'Enter' && tabbed.current) return reset();
    tabbed.current = false;
    if (e.key === 'Escape') return t0 && !ended ? finish(s, (Date.now() - t0) / 1000) : undefined;
    if (e.key === 'Backspace' && !e.currentTarget.value && !ended) {
      e.preventDefault();
      const n = back(s);
      if (n !== s) {
        setS(n);
        e.currentTarget.value = n.typed[n.idx];
      }
    }
  };

  const best = records[key];
  return (
    <MiniPage
      code="ketik"
      title="Uji Ketik"
      stats={[
        { label: mode === 'waktu' ? 'Sisa waktu' : 'Kata', value: mode === 'waktu' ? `${Math.ceil(left!)} dtk` : `${Math.min(s.idx + (s.done ? 1 : 0), amount)}/${amount}`, icon: 'timer' },
        { label: 'WPM', value: Math.round(st.wpm) },
        { label: 'Akurasi', value: `${Math.round(st.acc)}%` },
        { label: 'Rekor mode ini', value: best ? `${best} WPM` : '—', icon: 'trophy' },
      ]}
    >
      {settings}

      {!ended ? (
        <div className="relative" onClick={() => inp.current?.focus()}>
          <div ref={box} className="relative h-[8.4rem] overflow-hidden rounded-xl bg-elevated p-4 font-mono text-xl leading-[2.6rem] ring-1 ring-default sm:text-2xl" aria-hidden>
            {s.words.map((w, i) => (
              <span key={i} ref={i === s.idx ? active : undefined} className={cx('relative me-[0.6em] inline-block', i === s.idx && 'rounded bg-primary/10')}>
                {marks(s, i).map((m, k) => (
                  <span key={k} className={MARK_CLS[m]}>
                    {k < w.length ? w[k] : s.typed[i][k]}
                  </span>
                ))}
                {i === s.idx && focused && <span className="absolute top-1 h-[1.6rem] w-0.5 animate-pulse bg-primary motion-reduce:animate-none" style={{ left: `${Math.min(s.typed[i].length, w.length + 10)}ch` }} />}
              </span>
            ))}
          </div>
          <input
            ref={inp}
            aria-label="Ketik di sini"
            autoFocus
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={(e) => e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="absolute inset-0 size-full cursor-text opacity-0"
          />
          {!focused && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-default/70 text-sm font-semibold text-highlighted backdrop-blur-[1px]">
              👆 Klik / sentuh di sini lalu mulai mengetik — waktu berjalan saat tombol pertama ditekan
            </div>
          )}
        </div>
      ) : (
        <Result st={stats(s, ended.secs)} secs={ended.secs} series={series} record={record} best={best} />
      )}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
        <Button size="xs" variant="soft" icon="refresh-cw" onClick={reset}>
          Ulang
        </Button>
        <span>
          <kbd className="rounded bg-elevated px-1 ring-1 ring-default">Tab</kbd> lalu <kbd className="rounded bg-elevated px-1 ring-1 ring-default">Enter</kbd> = ulang · <kbd className="rounded bg-elevated px-1 ring-1 ring-default">Esc</kbd> = berhenti ·
          Huruf <span className="text-highlighted">putih = benar</span>, <span className="text-error underline">bergaris merah = salah</span>, <span className="text-error/70 line-through">dicoret = kelebihan</span>
        </span>
      </div>
    </MiniPage>
  );
}

function Result({ st, secs, series, record, best }: { st: ReturnType<typeof stats>; secs: number; series: { wpm: number; raw: number }[]; record: boolean; best?: number }) {
  const max = Math.max(10, ...series.map((p) => Math.max(p.wpm, p.raw)));
  const path = (k: 'wpm' | 'raw') => series.map((p, i) => `${series.length > 1 ? (i / (series.length - 1)) * 300 : 0},${100 - (p[k] / max) * 95}`).join(' ');
  return (
    <section className="animate-pop grid gap-3 rounded-xl bg-elevated p-4 ring-1 ring-default sm:grid-cols-[auto_1fr]">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-1">
        <div>
          <dt className="text-muted">WPM</dt>
          <dd className="text-4xl font-extrabold text-primary">{Math.round(st.wpm)}</dd>
        </div>
        <div>
          <dt className="text-muted">Akurasi</dt>
          <dd className="text-2xl font-bold text-highlighted">{Math.round(st.acc)}%</dd>
        </div>
        <div>
          <dt className="text-muted">Raw WPM</dt>
          <dd className="font-bold">{Math.round(st.raw)}</dd>
        </div>
        <div>
          <dt className="text-muted">Huruf benar / salah</dt>
          <dd className="font-bold">
            {st.right} / {st.wrong}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Waktu</dt>
          <dd className="font-bold">{secs.toFixed(1)} dtk</dd>
        </div>
        <div>
          <dt className="text-muted">Rekor</dt>
          <dd className="font-bold">{record ? `🎉 Rekor baru! ${best} WPM` : best ? `${best} WPM` : '—'}</dd>
        </div>
      </dl>
      <figure>
        <svg viewBox="0 0 300 100" className="h-40 w-full overflow-visible" role="img" aria-label="Grafik WPM per detik">
          <line x1="0" y1="100" x2="300" y2="100" stroke="currentColor" opacity=".2" />
          <polyline points={path('raw')} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 3" />
          <polyline points={path('wpm')} fill="none" stroke="var(--ui-primary)" strokeWidth="2.5" />
        </svg>
        <figcaption className="text-center text-xs text-muted">WPM per detik — garis tebal = WPM, putus-putus = raw (maks {Math.round(max)})</figcaption>
      </figure>
    </section>
  );
}
