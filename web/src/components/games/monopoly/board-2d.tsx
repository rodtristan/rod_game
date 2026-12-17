'use client';
// ================================================================
// board-2d.tsx — Papan Juragan Nusantara versi 2D (kisi CSS 11×11, tanpa WebGL): ringan untuk HP / laptop lama.
// Petak 0 (START) kanan-bawah, berjalan bawah → kiri → atas → kanan (sama dengan papan 3D). Pion melangkah per petak.
// iso = tampilan isometrik (papan diputar jadi belah ketupat & dimiringkan, pion berdiri tegak menghadap kamera).
// ================================================================
import { useEffect, useState } from 'react';
import { cx } from '@/components/ui';
import { THEMES } from './fx';
import { ICON, sideOf, STATION_ICON, UTILITY_ICON, type SceneState, type Tile } from './scene';

/** [kolom, baris] (1..11) petak i. */
function cell(i: number): [number, number] {
  const k = i % 10;
  switch (sideOf(i)) {
    case 0:
      return [11 - k, 11];
    case 1:
      return [1, 11 - k];
    case 2:
      return [1 + k, 1];
    default:
      return [11, 1 + k];
  }
}
/** Pusat kolom/baris dalam % papan (sudut 1,5 unit, petak biasa 1 unit, total 12). */
const center = (n: number) => ((n === 1 ? 0.75 : n === 11 ? 11.25 : n) / 12) * 100;
// pita warna di sisi dalam petak: bawah → atas, kiri → kanan, atas → bawah, kanan → kiri
const STRIPE = ['top-0 inset-x-0 h-[24%]', 'right-0 inset-y-0 w-[24%]', 'bottom-0 inset-x-0 h-[24%]', 'left-0 inset-y-0 w-[24%]'];
const CORNER_LABEL: Record<string, string> = { go: 'START ➜', jail: 'PENJARA', parking: 'PARKIR BEBAS', gotojail: 'MASUK PENJARA' };

/** Posisi pion yang ditampilkan: maju 1 petak tiap 170 ms menuju posisi sebenarnya (lompat langsung bila teleport / jauh). */
function useSteps(players: SceneState['players']) {
  const [shown, setShown] = useState(() => players.map((p) => p.pos));
  const target = players.map((p) => p.pos).join();
  useEffect(() => {
    if (players.every((p, i) => shown[i] === p.pos)) return;
    const t = setTimeout(
      () =>
        setShown((cur) =>
          players.map((p, i) => {
            const from = cur[i] ?? p.pos;
            const d = (p.pos - from + 40) % 40;
            return d === 0 || p.direct || p.out || d > 12 ? p.pos : (from + 1) % 40;
          }),
        ),
      170,
    );
    return () => clearTimeout(t);
  }, [target, shown, players]);
  return shown;
}

const ISO = 'rotateX(56deg) rotateZ(-45deg)';
export function Board2D({ board, groups, s, fmt, onTile, iso = false, theme = 'klasik' }: { board: Tile[]; groups: Record<string, string>; s: SceneState; fmt: (v: number) => string; onTile: (i: number) => void; iso?: boolean; theme?: string }) {
  const shown = useSteps(s.players);
  const here = s.players[s.turn]?.pos;
  const font = { fontSize: 'max(6px, 1.05cqmin)' };
  const th = THEMES[theme] ?? THEMES.klasik;
  const size = iso ? 'min(70cqw, 125cqh)' : 'min(100cqw, 100cqh)';
  return (
    <div className="absolute inset-0 flex items-center justify-center p-2 pb-16 pt-11 [container-type:size]" style={iso ? { perspective: 2400 } : undefined}>
      <div
        className="relative rounded-lg p-[0.6%] shadow-2xl [transform-style:preserve-3d]"
        style={{ width: size, height: size, background: th.frame, transform: iso ? `${ISO} translateZ(0)` : undefined, boxShadow: iso ? `1px 1px 0 ${th.frame}, 4px 4px 0 ${th.frame}, 8px 8px 0 #0008, 22px 22px 40px #000a` : undefined }}
      >
        <div className="grid size-full gap-px" style={{ background: th.grid, gridTemplateColumns: '1.5fr repeat(9, 1fr) 1.5fr', gridTemplateRows: '1.5fr repeat(9, 1fr) 1.5fr' }}>
          {board.map((t) => {
            const [c, r] = cell(t.i);
            const side = sideOf(t.i);
            const corner = t.i % 10 === 0;
            const pr = s.props[t.i];
            const owner = pr && pr.owner !== null ? s.players[pr.owner] : null;
            const icon = t.type === 'station' ? STATION_ICON[(t.i - 5) / 10] : t.type === 'utility' ? UTILITY_ICON[t.i] : ICON[t.type];
            const price = t.price ?? t.tax;
            return (
              <button
                key={t.i}
                type="button"
                onClick={() => onTile(t.i)}
                aria-label={`${t.name}${owner ? `, milik ${owner.name}` : ''}`}
                className={cx('relative flex min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden bg-[#fefce8] p-[3%] text-center leading-tight text-stone-900 hover:brightness-95', here === t.i && 'z-10 outline outline-2 outline-yellow-400')}
                style={{ gridColumn: c, gridRow: r, boxShadow: owner ? `inset 0 0 0 3px ${owner.color}` : undefined, ...font }}
              >
                {t.type === 'property' && (
                  <span className={cx('absolute flex items-center justify-center gap-[6%]', STRIPE[side])} style={{ background: groups[t.group!] ?? '#888' }}>
                    {pr?.houses === 5 ? <span className="h-[55%] w-[40%] rounded-sm bg-red-600 ring-1 ring-white" title="Hotel" /> : Array.from({ length: pr?.houses ?? 0 }, (_, k) => <span key={k} className="aspect-square h-[45%] max-h-[45%] max-w-[18%] rounded-sm bg-green-600 ring-1 ring-white" />)}
                  </span>
                )}
                {corner ? (
                  <>
                    <span style={{ fontSize: 'max(14px, 3.4cqmin)' }}>{icon}</span>
                    <b className="text-emerald-900">{CORNER_LABEL[t.type]}</b>
                  </>
                ) : (
                  <span className={cx('flex flex-col items-center', t.type === 'property' && (side === 0 ? 'mt-[24%]' : side === 2 ? 'mb-[24%]' : side === 1 ? 'me-[24%]' : 'ms-[24%]'))}>
                    {icon && <span style={{ fontSize: 'max(10px, 2.2cqmin)' }}>{icon}</span>}
                    {/* anywhere: di HP nama panjang dipatah, bukan terpotong di kedua sisi */}
                    <span className="line-clamp-2 max-w-full font-semibold uppercase [overflow-wrap:anywhere]">{t.name}</span>
                    {price ? <span className={cx('font-bold', t.type === 'tax' ? 'text-red-700' : 'text-emerald-800')}>{fmt(price)}</span> : null}
                  </span>
                )}
                {pr?.mortgaged && <span className="absolute inset-0 flex items-center justify-center bg-zinc-500/60 font-black text-white">GADAI</span>}
              </button>
            );
          })}
          <div className="relative flex flex-col items-center justify-center text-center" style={{ gridColumn: '2 / 11', gridRow: '2 / 11', background: th.center }}>
            <div className="-rotate-12 font-black leading-none" style={{ fontSize: 'max(18px, 6cqmin)' }}>
              <div style={{ color: th.text[0] }}>JURAGAN</div>
              <div style={{ color: th.text[1] }}>NUSANTARA</div>
            </div>
            <div className="mt-2" style={{ ...font, color: th.text[0] }}>
              {theme === 'klasik' ? 'jual · beli · bangun · kuasai' : `peta ${th.name}`}
            </div>
          </div>
        </div>
        {/* pion: di atas kisi, bergeser halus antarpetak */}
        {s.players.map((p, i) => {
          if (p.out) return null;
          const pos = shown[i] ?? p.pos;
          const [c, r] = cell(pos);
          const mates = s.players.map((_, j) => j).filter((j) => !s.players[j].out && (shown[j] ?? s.players[j].pos) === pos);
          const k = mates.indexOf(i);
          const off = (k - (mates.length - 1) / 2) * 1.6;
          return (
            <span
              key={i}
              className={cx(
                'pointer-events-none absolute z-20 flex items-center justify-center border-2 border-white font-black text-white shadow-lg transition-[left,top] duration-150 ease-out',
                iso ? 'aspect-[3/5] origin-bottom rounded-t-full rounded-b-md' : 'aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full',
                i === s.turn && 'ring-2 ring-yellow-300',
              )}
              style={{
                left: `${center(c) + off}%`,
                top: `${center(r) + (p.inJail ? -1.5 : 0)}%`,
                width: 'max(16px, 3.4%)',
                background: iso ? `linear-gradient(90deg, ${p.color}, color-mix(in srgb, ${p.color} 60%, #000))` : p.color,
                fontSize: 'max(8px, 1.4cqmin)',
                // isometrik: pion "berdiri" — balikkan putaran papan agar tegak menghadap kamera
                transform: iso ? 'translate(-50%, -100%) rotateZ(45deg) rotateX(-56deg)' : undefined,
              }}
              title={p.name}
            >
              {p.name.slice(0, 1).toUpperCase()}
            </span>
          );
        })}
      </div>
    </div>
  );
}
