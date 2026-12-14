'use client';
// ================================================================
// pieces.tsx — Kartu remi (Poker) & ubin Mahjong sebagai SVG (tajam di ukuran apa pun, tanpa file gambar)
// ================================================================
import { cx } from '@/components/ui';

// ── kartu remi ── 'As' = As sekop · '??' = tertutup
const SUIT: Record<string, [string, string]> = { s: ['♠', 'Sekop'], h: ['♥', 'Hati'], d: ['♦', 'Wajik'], c: ['♣', 'Keriting'] };
const RANK_NAME: Record<string, string> = { A: 'As', K: 'King', Q: 'Queen', J: 'Jack', T: '10' };

export function PlayingCard({ c, className, win, dim }: { c: string; className?: string; win?: boolean; dim?: boolean }) {
  if (!c || c === '??')
    return (
      <svg viewBox="0 0 50 70" className={cx('block drop-shadow-md', className)} aria-label="Kartu tertutup">
        <rect x=".5" y=".5" width="49" height="69" rx="5" fill="#fff" />
        <rect x="3.5" y="3.5" width="43" height="63" rx="3" fill="#b91c1c" />
        <path d="M3.5 3.5h43v63h-43z" fill="none" stroke="#fecaca" strokeWidth=".6" strokeDasharray="2 2" />
        <text x="25" y="41" textAnchor="middle" fontSize="16" fill="#fecaca" fontWeight="700">♦</text>
      </svg>
    );
  const [sym, suitName] = SUIT[c[1]];
  const red = c[1] === 'h' || c[1] === 'd';
  const rank = c[0] === 'T' ? '10' : c[0];
  return (
    <svg viewBox="0 0 50 70" className={cx('block drop-shadow-md transition-transform', win && '-translate-y-1.5', dim && 'opacity-40', className)} aria-label={`${RANK_NAME[c[0]] ?? rank} ${suitName}`}>
      <title>{`${RANK_NAME[c[0]] ?? rank} ${suitName}`}</title>
      <rect x=".5" y=".5" width="49" height="69" rx="5" fill="#fff" stroke={win ? '#facc15' : '#d4d4d8'} strokeWidth={win ? 3 : 1} />
      <g fill={red ? '#dc2626' : '#111827'} fontFamily="system-ui" fontWeight="800">
        <text x="5" y="16" fontSize="14">{rank}</text>
        <text x="5" y="28" fontSize="12">{sym}</text>
        <text x="27" y="52" textAnchor="middle" fontSize="30">{sym}</text>
      </g>
    </svg>
  );
}

// ── ubin mahjong ── m karakter · p bulat · s bambu · z1–4 angin · z5 putih · z6 hijau · z7 merah · '??' tertutup
const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const HONOR: [string, string, string][] = [
  ['東', 'Timur', '#111827'],
  ['南', 'Selatan', '#111827'],
  ['西', 'Barat', '#111827'],
  ['北', 'Utara', '#111827'],
  ['', 'Putih', '#1d4ed8'],
  ['發', 'Hijau', '#15803d'],
  ['中', 'Merah', '#dc2626'],
];
// posisi titik/batang (kolom, baris) di kisi 3×3 per angka
const GRID: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[1, 0], [1, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]],
  7: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2], [1, 1]],
  8: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2], [1, 0], [1, 2]],
  9: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
};
const DOT = ['#1d4ed8', '#dc2626', '#15803d'];

export function tileName(t: string) {
  const n = Number(t[1]);
  if (t[0] === 'm') return `${n} Karakter`;
  if (t[0] === 'p') return `${n} Bulat`;
  if (t[0] === 's') return `${n} Bambu`;
  if (t[0] === 'z') return n <= 4 ? `Angin ${HONOR[n - 1][1]}` : `Naga ${HONOR[n - 1][1]}`;
  if (t[0] === 'f') return FLOWER[n - 1][1];
  return 'Ubin tertutup';
}
// f1–f4 bunga, f5–f8 musim; angka pojok = angin pemiliknya (1 Timur … 4 Utara)
const FLOWER: [string, string, string][] = [
  ['梅', 'Bunga Plum', '#be185d'],
  ['蘭', 'Bunga Anggrek', '#7c3aed'],
  ['菊', 'Bunga Krisan', '#b45309'],
  ['竹', 'Bunga Bambu', '#15803d'],
  ['春', 'Musim Semi', '#16a34a'],
  ['夏', 'Musim Panas', '#dc2626'],
  ['秋', 'Musim Gugur', '#c2410c'],
  ['冬', 'Musim Dingin', '#1d4ed8'],
];

function Face({ t }: { t: string }) {
  const n = Number(t[1]);
  const cx_ = (c: number) => 7.5 + c * 7;
  const cy_ = (r: number) => 9 + r * 10;
  if (t[0] === 'm')
    return (
      <g fontFamily="serif" fontWeight="700" textAnchor="middle">
        <text x="14.5" y="18" fontSize="14" fill="#111827">{NUM[n - 1]}</text>
        <text x="14.5" y="33" fontSize="12" fill="#b91c1c">萬</text>
      </g>
    );
  if (t[0] === 'p')
    return (
      <g>
        {GRID[n].map(([c, r], k) => (
          <g key={k}>
            <circle cx={cx_(c)} cy={cy_(r)} r={n === 1 ? 8.5 : 3.1} fill="none" stroke={DOT[(k + n) % 3]} strokeWidth={n === 1 ? 2.2 : 1.3} />
            <circle cx={cx_(c)} cy={cy_(r)} r={n === 1 ? 3.5 : 1.2} fill={DOT[(k + n) % 3]} />
          </g>
        ))}
      </g>
    );
  if (t[0] === 's')
    return n === 1 ? (
      <g>
        <path d="M14.5 8c-6 4-6 12-1 16l-3 7h9l-3-7c5-4 5-12-2-16z" fill="#15803d" />
        <circle cx="16" cy="13" r="1.4" fill="#dc2626" />
      </g>
    ) : (
      <g>
        {GRID[n].map(([c, r], k) => (
          <g key={k}>
            <rect x={cx_(c) - 1.6} y={cy_(r) - 4} width="3.2" height="8" rx="1.5" fill={k % 4 === 3 ? '#dc2626' : '#15803d'} />
            <line x1={cx_(c) - 1.6} x2={cx_(c) + 1.6} y1={cy_(r)} y2={cy_(r)} stroke="#fdf8ec" strokeWidth=".6" />
          </g>
        ))}
      </g>
    );
  if (t[0] === 'f') {
    const [fch, , fcol] = FLOWER[n - 1];
    return (
      <g textAnchor="middle" fontWeight="700">
        <text x="14.5" y="27" fontSize="18" fontFamily="serif" fill={fcol}>
          {fch}
        </text>
        <text x="24" y="9" fontSize="6" fill={fcol} fontFamily="system-ui">
          {((n - 1) % 4) + 1}
        </text>
        <text x="14.5" y="34.5" fontSize="4.2" fill="#57534e" fontFamily="system-ui">
          {n <= 4 ? 'bunga' : 'musim'}
        </text>
      </g>
    );
  }
  const [ch, name, col] = HONOR[n - 1];
  if (n === 5)
    return <rect x="6" y="7" width="17" height="24" rx="2" fill="none" stroke={col} strokeWidth="2.2" />;
  return (
    <g textAnchor="middle" fontWeight="700">
      <text x="14.5" y={n <= 4 ? 24 : 27} fontSize={n <= 4 ? 18 : 20} fontFamily="serif" fill={col}>
        {ch}
      </text>
      {n <= 4 && (
        <text x="14.5" y="34" fontSize="5" fill="#57534e" fontFamily="system-ui">
          {name}
        </text>
      )}
    </g>
  );
}

/** Ubin mahjong. Lebar ditentukan className (tinggi ikut rasio 3:4). */
export function MjTile({ t, className, selected, glow, onClick, title }: { t: string; className?: string; selected?: boolean; glow?: boolean; onClick?: () => void; title?: string }) {
  const back = !t || t === '??';
  const svg = (
    <svg viewBox="0 0 30 40" className={cx('block h-auto w-full', glow && 'drop-shadow-[0_0_6px_rgba(250,204,21,.95)]')} aria-hidden={!!onClick}>
      <title>{title ?? tileName(t)}</title>
      <rect x="1.5" y="2.5" width="28" height="37" rx="4" fill="#166534" />
      <rect x=".5" y="1.3" width="28" height="37" rx="4" fill="#d6cdb6" />
      <rect x=".5" y=".5" width="28" height="36" rx="4" fill={back ? '#15803d' : '#fdf8ec'} stroke={back ? '#14532d' : '#e7dfcc'} strokeWidth=".6" />
      {back ? <rect x="4" y="4" width="21" height="29" rx="2.5" fill="none" stroke="#4ade80" strokeOpacity=".45" strokeWidth=".8" /> : <Face t={t} />}
      <rect x="1.5" y="1.2" width="26" height="3" rx="1.5" fill="#fff" opacity={back ? 0.12 : 0.6} />
    </svg>
  );
  if (!onClick) return <div className={cx('shrink-0', className)}>{svg}</div>;
  return (
    <button type="button" onClick={onClick} aria-label={tileName(t)} className={cx('shrink-0 transition-[translate] duration-150 ease-out hover:-translate-y-1', selected && '-translate-y-3', className)}>
      {svg}
    </button>
  );
}
