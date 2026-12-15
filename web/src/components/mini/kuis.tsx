'use client';
// ================================================================
// kuis.tsx — Kuis Pintar: pilih kategori & tingkat, 10 soal × 15 detik, bantuan 50:50 / +10 detik / lewati,
// bonus beruntun, mode bertahan hidup, layar hasil + ulasan. Logika: logic/kuis.ts, soal: data/kuis.ts.
// ================================================================
import { useEffect, useRef, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { MiniPage, Segmented, sfx, submitScore, useSaved } from './kit';
import { KATEGORI, SOAL, type Soal, type Tingkat } from './data/kuis';
import { CONFIG, fifty, options, pick, points, streakBonus } from './logic/kuis';

interface Answer {
  q: Soal;
  chosen: string | null; // null = waktu habis
  ok: boolean;
  secs: number;
  pts: number;
}
type Phase = 'menu' | 'main' | 'hasil';

export default function KuisPintar() {
  const [kategori, setKategori] = useSaved('kuis.kategori', 'Semua');
  const [tingkat, setTingkat] = useSaved<Tingkat | 'campur'>('kuis.tingkat', 'campur');
  const [survival, setSurvival] = useSaved('kuis.bertahan', false);
  const [seen, setSeen] = useSaved<string[]>('kuis.seen', []);
  const [best, setBest] = useSaved('kuis.best', 0);
  const [phase, setPhase] = useState<Phase>('menu');
  const [qs, setQs] = useState<Soal[]>([]);
  const [i, setI] = useState(0);
  const [opts, setOpts] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null | undefined>(undefined); // undefined = belum dijawab
  const [deadline, setDeadline] = useState(0);
  const [total, setTotal] = useState(CONFIG.seconds);
  const [now, setNow] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [streak, setStreak] = useState(0);
  const [used, setUsed] = useState({ fifty: false, extra: false, skip: false });
  const [record, setRecord] = useState(false);
  const [frozen, setFrozen] = useState(0);
  const locked = useRef(false); // klik ganda tidak dihitung dua kali
  const q = qs[i];
  const left = chosen === undefined ? Math.max(0, (deadline - now) / 1000) : Math.max(0, (deadline - frozen) / 1000);
  const score = answers.reduce((s, a) => s + a.pts, 0);

  const show = (list: Soal[], k: number) => {
    const t = Date.now();
    setOpts(options(list[k]));
    setChosen(undefined);
    setDeadline(t + CONFIG.seconds * 1000);
    setTotal(CONFIG.seconds);
    setNow(t);
    locked.current = false;
  };
  const start = () => {
    const list = pick(SOAL, kategori, tingkat, survival ? SOAL.length : CONFIG.count, new Set(seen));
    setQs(list);
    setI(0);
    setAnswers([]);
    setStreak(0);
    setUsed({ fifty: false, extra: false, skip: false });
    setRecord(false);
    setPhase('main');
    show(list, 0);
  };

  const answer = (o: string | null) => {
    if (locked.current || !q) return; // jawaban terkunci setelah dipilih
    locked.current = true;
    const t = Date.now();
    const rem = (deadline - t) / 1000;
    const ok = o === q.benar && rem > 0; // dibandingkan dengan teks jawaban
    const st = ok ? streak + 1 : 0;
    const pts = ok ? points(rem, CONFIG.seconds) + streakBonus(st) : 0;
    setFrozen(t);
    setChosen(o);
    setStreak(st);
    setAnswers((a) => [...a, { q, chosen: o, ok, secs: Math.min((t - (deadline - total * 1000)) / 1000, total), pts }]);
    setSeen((s) => [...new Set([...s, q.id])].slice(-SOAL.length));
    sfx(ok ? 880 : 200, ok ? 0.15 : 0.25, ok ? 'triangle' : 'sawtooth', 0.04);
  };
  const next = () => {
    const last = answers.at(-1);
    if (i + 1 >= qs.length || (survival && last && !last.ok)) return finish();
    setI(i + 1);
    show(qs, i + 1);
  };
  const finish = () => {
    setPhase('hasil');
    if (score > best) {
      setBest(score);
      setRecord(true);
    }
    void submitScore('kuis', score, { kategori, tingkat, survival, benar: answers.filter((a) => a.ok).length });
  };

  // jam soal (waktu habis = salah)
  useEffect(() => {
    if (phase !== 'main' || chosen !== undefined) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= deadline) answer(null);
    }, 100);
    return () => clearInterval(id);
  });

  const lifeline = {
    fifty: () => (setOpts(fifty(opts, q)), setUsed({ ...used, fifty: true })),
    extra: () => (setDeadline(deadline + CONFIG.extra * 1000), setTotal(total + CONFIG.extra), setUsed({ ...used, extra: true })),
    skip: () => {
      // ganti dengan soal baru tanpa memutus rentetan
      const [n] = pick(SOAL, kategori, tingkat, 1, new Set(seen), new Set(qs.map((x) => x.id)));
      if (!n) return;
      const list = qs.map((x, k) => (k === i ? n : x));
      setQs(list);
      setUsed({ ...used, skip: true });
      show(list, i);
    },
  };

  const pct = Math.min(100, (left / total) * 100);
  return (
    <MiniPage
      code="kuis"
      title="Kuis Pintar"
      stats={[
        { label: 'Skor', value: score },
        { label: 'Soal', value: phase === 'main' ? `${i + 1}/${survival ? '∞' : qs.length}` : '—' },
        { label: 'Beruntun', value: streak >= CONFIG.streakFrom ? `🔥 ${streak}` : streak },
        { label: 'Terbaik', value: best, icon: 'trophy' },
      ]}
    >
      {phase === 'menu' && (
        <section className="mx-auto flex w-full max-w-xl flex-col gap-3 rounded-2xl bg-elevated p-5 ring-1 ring-default">
          <h2 className="text-lg font-bold text-highlighted">Pilih kuismu</h2>
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">Kategori</span>
            <Segmented label="Kategori" value={kategori} onChange={setKategori} options={[['Semua', '🌐 Semua'], ...KATEGORI.map((k) => [k, k] as const)]} />
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">Tingkat soal</span>
            <Segmented label="Tingkat" value={tingkat} onChange={setTingkat} options={[['mudah', 'Mudah'], ['sedang', 'Sedang'], ['sulit', 'Sulit'], ['campur', 'Campur']]} />
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">Mode</span>
            <Segmented label="Mode" value={survival ? 1 : 0} onChange={(v) => setSurvival(v === 1)} options={[[0, '🔟 10 soal'], [1, '❤️ Bertahan hidup (salah sekali selesai)']]} />
          </div>
          <ul className="list-disc space-y-0.5 ps-5 text-xs text-muted">
            <li>15 detik per soal. Benar = 500 + 500 × sisa waktu ÷ 15 (maks 1.000). Salah / habis waktu = 0.</li>
            <li>Benar 3× berturut-turut atau lebih = bonus +100 per soal.</li>
            <li>Bantuan, masing-masing sekali: 50:50 · +10 detik · Lewati (rentetan tidak putus).</li>
          </ul>
          <Button icon="play" onClick={start} className="self-center">
            Mulai kuis
          </Button>
        </section>
      )}

      {phase === 'main' && q && (
        <section className="mx-auto flex w-full max-w-2xl flex-col gap-3">
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="rounded-full bg-elevated px-2 py-0.5 ring-1 ring-default">{q.kategori}</span>
            <span className="rounded-full bg-elevated px-2 py-0.5 capitalize ring-1 ring-default">{q.tingkat}</span>
            <span className={cx('ms-auto font-mono text-base font-bold tabular-nums', left <= 5 && chosen === undefined ? 'text-error' : 'text-highlighted')} aria-live="off">
              ⏱ {Math.ceil(left)} dtk
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-elevated" role="progressbar" aria-label="Sisa waktu" aria-valuenow={Math.ceil(left)} aria-valuemin={0} aria-valuemax={total}>
            <div className={cx('h-full transition-[width] duration-100 ease-linear', left <= 5 ? 'bg-error' : 'bg-primary')} style={{ width: `${pct}%` }} />
          </div>
          <h2 className="text-lg font-bold text-highlighted sm:text-xl">{q.pertanyaan}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {opts.map((o, k) => {
              const isRight = o === q.benar;
              const reveal = chosen !== undefined;
              return (
                <button
                  key={o}
                  type="button"
                  disabled={reveal}
                  onClick={() => answer(o)}
                  className={cx(
                    'flex items-center gap-3 rounded-xl p-3 text-start text-sm font-semibold ring-1 transition sm:text-base',
                    !reveal && 'bg-elevated ring-default hover:bg-primary/10 hover:ring-primary',
                    reveal && isRight && 'bg-success/15 ring-2 ring-success',
                    reveal && !isRight && chosen === o && 'bg-error/15 ring-2 ring-error',
                    reveal && !isRight && chosen !== o && 'opacity-60 ring-default',
                  )}
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-default font-bold ring-1 ring-default">{reveal && isRight ? '✓' : reveal && chosen === o ? '✗' : 'ABCD'[k]}</span>
                  {o}
                </button>
              );
            })}
          </div>
          {chosen === undefined ? (
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="xs" variant="soft" disabled={used.fifty || opts.length < 4} onClick={lifeline.fifty}>
                ✂️ 50:50
              </Button>
              <Button size="xs" variant="soft" disabled={used.extra} onClick={lifeline.extra}>
                ⏱️ +10 detik
              </Button>
              <Button size="xs" variant="soft" disabled={used.skip} onClick={lifeline.skip}>
                ⏭️ Lewati
              </Button>
            </div>
          ) : (
            <div role="status" className={cx('rounded-xl p-3 text-sm ring-1', answers.at(-1)?.ok ? 'bg-success/10 ring-success/40' : 'bg-error/10 ring-error/40')}>
              <b>{answers.at(-1)?.ok ? `✓ Benar! +${answers.at(-1)!.pts}` : chosen === null ? '⏰ Waktu habis!' : '✗ Kurang tepat.'}</b> Jawaban: <b>{q.benar}</b>. {q.penjelasan}
              <div className="mt-2 text-center">
                <Button icon="arrow-right" onClick={next} autoFocus>
                  {i + 1 >= qs.length || (survival && !answers.at(-1)?.ok) ? 'Lihat hasil' : 'Soal berikutnya'}
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      {phase === 'hasil' && (
        <section className="mx-auto flex w-full max-w-2xl flex-col gap-3">
          <div className="animate-pop rounded-2xl bg-elevated p-5 text-center ring-1 ring-default">
            <div className="text-4xl">{answers.filter((a) => a.ok).length >= answers.length * 0.7 ? '🏆' : '📚'}</div>
            <div className="text-3xl font-extrabold text-primary">{score}</div>
            <div className="text-sm text-muted">
              Benar {answers.filter((a) => a.ok).length} dari {answers.length} · rata-rata {(answers.reduce((s, a) => s + a.secs, 0) / Math.max(1, answers.length)).toFixed(1)} dtk per soal · Terbaik {best}
              {record && ' · 🎉 Rekor baru!'}
            </div>
            <Button icon="refresh-cw" className="mt-3" onClick={() => setPhase('menu')}>
              Main lagi
            </Button>
          </div>
          <h3 className="font-bold text-highlighted">Ulasan jawaban</h3>
          <ol className="flex flex-col gap-2">
            {answers.map((a, k) => (
              <li key={a.q.id} className={cx('rounded-xl p-3 text-sm ring-1', a.ok ? 'ring-success/40' : 'ring-error/40')}>
                <div className="font-semibold">
                  {k + 1}. {a.ok ? '✓' : '✗'} {a.q.pertanyaan}
                </div>
                <div className="text-muted">
                  Jawabanmu: <b className={a.ok ? 'text-success' : 'text-error'}>{a.chosen ?? '(waktu habis)'}</b>
                  {!a.ok && (
                    <>
                      {' '}
                      · Benar: <b className="text-success">{a.q.benar}</b>
                    </>
                  )}{' '}
                  · {a.secs.toFixed(1)} dtk · +{a.pts}
                </div>
                <div className="text-xs text-muted">{a.q.penjelasan}</div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </MiniPage>
  );
}
