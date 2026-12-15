'use client';
// ================================================================
// roda.tsx — Roda Undian: daftar 2–100 isi (bobot, warna, stok), pemenang dipilih crypto lalu roda diarahkan ke sana,
// suara detak, konfeti, riwayat + unduh CSV, simpan beberapa daftar. Logika: logic/roda.ts.
// ================================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, cx } from '@/components/ui';
import { MiniPage, reducedMotion, sfx, shuffle, useSaved } from './kit';
import { atPointer, cryptoRandom, MAX_ENTRIES, MIN_ENTRIES, parseList, pickWinner, serialize, slices, spinDelta, type Entry } from './logic/roda';

const PALETTE = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#84cc16', '#f43f5e'];
const SAMPLE = 'Andi\nBudi\nCitra\nDewi\nEko\nFitri';
const R = 190;
const colorOf = (e: Entry, i: number, n: number) => e.color ?? PALETTE[(i + (n % PALETTE.length === 1 && i === n - 1 ? 1 : 0)) % PALETTE.length];
const ink = (hex: string) => {
  const h = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#111827' : '#ffffff';
};
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const pt = (deg: number, r: number) => [200 + r * Math.sin((deg * Math.PI) / 180), 200 - r * Math.cos((deg * Math.PI) / 180)];

function confetti(host: HTMLElement) {
  if (reducedMotion()) return;
  for (let i = 0; i < 60; i++) {
    const s = document.createElement('span');
    s.style.cssText = `position:absolute;left:50%;top:40%;width:8px;height:12px;border-radius:2px;pointer-events:none;background:${PALETTE[i % PALETTE.length]}`;
    host.appendChild(s);
    const a = cryptoRandom() * Math.PI * 2;
    const d = 120 + cryptoRandom() * 220;
    s.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 160}px) rotate(${cryptoRandom() * 720}deg)`, opacity: 0 }], { duration: 1400 + cryptoRandom() * 600, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => s.remove();
  }
}

export default function Roda() {
  const [text, setText] = useSaved('roda.text', SAMPLE);
  const [lists, setLists] = useSaved<Record<string, string>>('roda.lists', {});
  const [history, setHistory] = useSaved<{ label: string; at: number }[]>('roda.history', []);
  const [afterWin, setAfterWin] = useSaved<'biarkan' | 'hapus' | 'stok'>('roda.after', 'biarkan');
  const [listName, setListName] = useState('');
  const [rot, setRot] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<number | null>(null);
  const wheel = useRef<SVGGElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const parsed = useMemo(() => parseList(text), [text]);
  const entries = useMemo(() => parsed.slice(0, MAX_ENTRIES).filter((e) => afterWin !== 'stok' || e.stock === undefined || e.stock > 0), [parsed, afterWin]);
  const sl = useMemo(() => slices(entries), [entries]);
  const total = entries.reduce((s, e) => s + e.weight, 0);
  const ok = entries.length >= MIN_ENTRIES;
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const spin = () => {
    if (spinning || !ok || winner !== null) return;
    const w = pickWinner(entries); // pemenang ditentukan lebih dulu
    const quick = reducedMotion();
    const delta = spinDelta(rot, sl[w], quick ? 1 : 5 + Math.floor(cryptoRandom() * 4));
    const dur = quick ? 1500 : 4000 + cryptoRandom() * 2000;
    const from = rot;
    const t0 = performance.now();
    let last = atPointer(from, sl);
    setSpinning(true);
    const frame = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const r = from + delta * (1 - (1 - p) ** 4); // melambat halus
      wheel.current?.setAttribute('transform', `rotate(${r} 200 200)`);
      const s = atPointer(r, sl);
      if (s !== last) {
        last = s;
        sfx(1400, 0.012, 'square', 0.025);
      }
      if (p < 1) raf.current = requestAnimationFrame(frame);
      else {
        setRot(from + delta);
        setSpinning(false);
        setWinner(w);
        setHistory((h) => [{ label: entries[w].label, at: Date.now() }, ...h].slice(0, 500));
        sfx(880, 0.3, 'triangle', 0.05);
        if (host.current) confetti(host.current);
      }
    };
    raf.current = requestAnimationFrame(frame);
  };

  /** Tutup hasil → terapkan pilihan setelah menang (hapus pemenang / kurangi stok). */
  const close = () => {
    if (winner === null) return;
    const e = entries[winner];
    const idx = parsed.indexOf(e);
    if (afterWin === 'hapus') setText(serialize(parsed.filter((_, i) => i !== idx)));
    if (afterWin === 'stok' && e.stock !== undefined) setText(serialize(parsed.map((x, i) => (i === idx ? { ...x, stock: Math.max(0, (x.stock ?? 1) - 1) } : x))));
    setWinner(null);
  };

  const download = () => {
    const csv = 'waktu,hasil\n' + history.map((h) => `${new Date(h.at).toLocaleString('id-ID').replace(/,/g, '')},"${h.label.replace(/"/g, '""')}"`).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = 'riwayat-roda-undian.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importFile = async (f: File | undefined) => f && setText((await f.text()).slice(0, 20000));

  const fs = Math.min(15, Math.max(6, (360 / Math.max(entries.length, 1)) * 0.55));
  const maxChars = entries.length > 40 ? 10 : 16;

  return (
    <MiniPage code="roda" title="Roda Undian" wide stats={[{ label: 'Isi roda', value: `${entries.length}` }, { label: 'Diputar', value: history.length, icon: 'history' }]}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
        <div ref={host} className="relative mx-auto flex w-full max-w-[520px] flex-col items-center gap-3 overflow-hidden">
          <div className="relative w-full">
            <svg viewBox="0 0 400 400" className="w-full drop-shadow-xl" role="img" aria-label={`Roda berisi ${entries.length} pilihan`}>
              <circle cx="200" cy="200" r={R + 8} fill="#1f2937" />
              <g ref={wheel} transform={`rotate(${rot} 200 200)`}>
                {entries.length === 1 && <circle cx="200" cy="200" r={R} fill={colorOf(entries[0], 0, 1)} />}
                {entries.length > 1 &&
                  sl.map((s, i) => {
                    const c = colorOf(entries[i], i, entries.length);
                    const [x1, y1] = pt(s.start, R);
                    const [x2, y2] = pt(s.end, R);
                    const mid = (s.start + s.end) / 2;
                    return (
                      <g key={i}>
                        <path d={`M200 200 L${x1} ${y1} A${R} ${R} 0 ${s.end - s.start > 180 ? 1 : 0} 1 ${x2} ${y2} Z`} fill={c} stroke="#fff" strokeWidth={entries.length > 60 ? 0.5 : 1.5} />
                        <text transform={`rotate(${mid - 90} 200 200)`} x={200 + R - 12} y={200} textAnchor="end" dominantBaseline="middle" fontSize={fs} fontWeight="700" fill={ink(c)} fontFamily="system-ui">
                          {cut(entries[i].label, maxChars)}
                        </text>
                      </g>
                    );
                  })}
              </g>
              <circle cx="200" cy="200" r="22" fill="#fff" stroke="#1f2937" strokeWidth="5" />
              <path d="M184 0 L216 0 L200 34 Z" fill="#facc15" stroke="#1f2937" strokeWidth="3" />
            </svg>
          </div>
          <Button size="md" icon="refresh-cw" loading={spinning} disabled={!ok || spinning || winner !== null} onClick={spin}>
            {spinning ? 'Berputar…' : 'Putar!'}
          </Button>
          {!ok && <p className="text-sm text-error">Isi minimal {MIN_ENTRIES} pilihan di daftar.</p>}
          {winner !== null && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 p-3">
              <div role="dialog" aria-label="Hasil undian" className="animate-pop w-full max-w-sm rounded-2xl bg-default p-5 text-center shadow-2xl ring-1 ring-default">
                <div className="text-4xl">🎉</div>
                <div className="text-sm text-muted">Terpilih:</div>
                <div className="mt-1 break-words text-2xl font-extrabold text-highlighted">{entries[winner].label}</div>
                <div className="mt-1 text-xs text-muted">Peluang {((entries[winner].weight / total) * 100).toFixed(1)}%</div>
                <Button className="mt-4" icon="check" onClick={close}>
                  {afterWin === 'hapus' ? 'Hapus dari roda & lanjut' : afterWin === 'stok' && entries[winner].stock !== undefined ? 'Kurangi stok & lanjut' : 'Lanjut'}
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <section className="rounded-xl bg-elevated p-3 ring-1 ring-default">
            <label htmlFor="roda-list" className="text-sm font-semibold text-highlighted">
              Daftar pilihan <span className="font-normal text-muted">(satu per baris)</span>
            </label>
            <textarea
              id="roda-list"
              value={text}
              disabled={spinning || winner !== null}
              onChange={(e) => setText(e.target.value)}
              rows={7}
              className="mt-1 w-full rounded-lg bg-default p-2 font-mono text-sm ring-1 ring-default disabled:opacity-60"
              placeholder={'Nama\nNama, bobot\nNama, bobot, #warna, stok'}
            />
            <p className="text-xs text-muted">
              Format lanjutan: <code>Nama, bobot, #warna, stok</code> — mis. <code>Kulkas, 1, #22c55e, 2</code>. Bobot 2 = peluang 2× lipat.
              {parsed.length > MAX_ENTRIES && <b className="text-error"> Hanya {MAX_ENTRIES} isi pertama yang dipakai.</b>}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <label className={cx('inline-flex cursor-pointer items-center gap-1 rounded-md bg-default px-2 py-1 text-xs font-semibold ring-1 ring-default', spinning && 'pointer-events-none opacity-50')}>
                📄 Impor teks/CSV
                <input type="file" accept=".csv,.txt,text/plain,text/csv" className="sr-only" onChange={(e) => void importFile(e.target.files?.[0])} />
              </label>
              <Button size="xs" variant="soft" color="neutral" icon="shuffle" disabled={spinning} onClick={() => setText(serialize(shuffle(parsed, cryptoRandom)))}>
                Acak urutan
              </Button>
              <Button size="xs" variant="soft" color="neutral" icon="trash-2" disabled={spinning} onClick={() => setText('')}>
                Kosongkan
              </Button>
            </div>
          </section>

          <section className="rounded-xl bg-elevated p-3 ring-1 ring-default">
            <div className="text-sm font-semibold text-highlighted">Setelah ada pemenang</div>
            <div role="radiogroup" className="mt-1 flex flex-col gap-1 text-sm">
              {(
                [
                  ['biarkan', 'Biarkan pemenang di roda'],
                  ['hapus', 'Hapus pemenang dari roda'],
                  ['stok', 'Pakai stok hadiah (hilang saat stok habis)'],
                ] as const
              ).map(([v, l]) => (
                <label key={v} className="flex items-center gap-2">
                  <input type="radio" name="roda-after" checked={afterWin === v} disabled={spinning} onChange={() => setAfterWin(v)} /> {l}
                </label>
              ))}
            </div>
          </section>

          <section className="rounded-xl bg-elevated p-3 ring-1 ring-default">
            <div className="text-sm font-semibold text-highlighted">Peluang tiap pilihan</div>
            <ul className="mt-1 max-h-48 overflow-auto text-sm">
              {entries.map((e, i) => (
                <li key={i} className="flex items-center gap-2 py-0.5">
                  <span className="size-3 shrink-0 rounded-sm" style={{ background: colorOf(e, i, entries.length) }} />
                  <span className="min-w-0 flex-1 break-words">{e.label}</span>
                  {afterWin === 'stok' && e.stock !== undefined && <span className="text-xs text-muted">stok {e.stock}</span>}
                  <span className="tabular-nums text-muted">{((e.weight / total) * 100).toFixed(1)}%</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl bg-elevated p-3 ring-1 ring-default">
            <div className="text-sm font-semibold text-highlighted">Daftar tersimpan</div>
            <div className="mt-1 flex gap-1.5">
              <input value={listName} onChange={(e) => setListName(e.target.value)} placeholder="Nama daftar" maxLength={40} className="min-w-0 flex-1 rounded-md bg-default px-2 py-1 text-sm ring-1 ring-default" />
              <Button size="xs" icon="save" disabled={!listName.trim() || !text.trim()} onClick={() => (setLists({ ...lists, [listName.trim()]: text }), setListName(''))}>
                Simpan
              </Button>
            </div>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {Object.keys(lists).map((n) => (
                <li key={n} className="flex items-center rounded-full bg-default text-xs ring-1 ring-default">
                  <button type="button" disabled={spinning} className="px-2.5 py-1 font-semibold" onClick={() => setText(lists[n])}>
                    {n}
                  </button>
                  <button type="button" aria-label={`Hapus daftar ${n}`} className="pe-2 text-muted hover:text-error" onClick={() => setLists(Object.fromEntries(Object.entries(lists).filter(([k]) => k !== n)))}>
                    ✕
                  </button>
                </li>
              ))}
              {!Object.keys(lists).length && <li className="text-xs text-muted">Belum ada.</li>}
            </ul>
          </section>

          <section className="rounded-xl bg-elevated p-3 ring-1 ring-default">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-highlighted">Riwayat</span>
              <Button size="xs" variant="soft" color="neutral" icon="download" className="ms-auto" disabled={!history.length} onClick={download}>
                CSV
              </Button>
              <Button size="xs" variant="ghost" color="neutral" icon="trash-2" disabled={!history.length} onClick={() => setHistory([])}>
                Hapus
              </Button>
            </div>
            <ol className="mt-1 max-h-48 overflow-auto text-sm">
              {history.map((h, i) => (
                <li key={i} className="flex gap-2 border-b border-default py-1 last:border-0">
                  <span className="shrink-0 tabular-nums text-xs text-muted">{new Date(h.at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'medium' })}</span>
                  <span className="min-w-0 break-words font-semibold">{h.label}</span>
                </li>
              ))}
              {!history.length && <li className="text-xs text-muted">Belum ada putaran.</li>}
            </ol>
          </section>
          <p className="text-xs text-muted">Pengacakan memakai crypto.getRandomValues dan pemenang ditentukan sebelum roda berputar. Untuk undian berhadiah sungguhan, hasil & stok sebaiknya ditentukan di server.</p>
        </div>
      </div>
    </MiniPage>
  );
}
