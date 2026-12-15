// ================================================================
// game-logos.tsx — Logo SVG original tiap permainan + merek rod_game (tanpa file gambar → nol request tambahan)
// ================================================================
import type { ReactNode } from 'react';

function Frame({ id, from, to, children, className }: { id: string; from: string; to: string; children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`g-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
        <radialGradient id={`s-${id}`} cx="0.3" cy="0.2" r="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="96" height="96" rx="22" fill={`url(#g-${id})`} />
      <rect width="96" height="96" rx="22" fill={`url(#s-${id})`} />
      {children}
    </svg>
  );
}

const LOGOS: Record<string, (c?: string) => ReactNode> = {
  monopoly: (c) => (
    <Frame id="monopoly" from="#059669" to="#0f766e" className={c}>
      <rect x="16" y="52" width="64" height="26" rx="4" fill="#064e3b" opacity=".35" />
      <path d="M22 54 L36 40 L50 54 Z" fill="#fde68a" />
      <rect x="25" y="54" width="22" height="18" fill="#fef3c7" />
      <rect x="32" y="60" width="8" height="12" fill="#b45309" />
      <path d="M50 46 L62 34 L74 46 Z" fill="#fca5a5" />
      <rect x="53" y="46" width="18" height="26" fill="#fee2e2" />
      <rect x="57" y="51" width="4" height="4" fill="#991b1b" />
      <rect x="63" y="51" width="4" height="4" fill="#991b1b" />
      <rect x="57" y="59" width="4" height="4" fill="#991b1b" />
      <rect x="63" y="59" width="4" height="4" fill="#991b1b" />
      <circle cx="70" cy="24" r="11" fill="#facc15" stroke="#a16207" strokeWidth="2.5" />
      <text x="70" y="29" textAnchor="middle" fontSize="13" fontWeight="800" fill="#a16207" fontFamily="system-ui">Rp</text>
    </Frame>
  ),
  ludo: (c) => (
    <Frame id="ludo" from="#f8fafc" to="#cbd5e1" className={c}>
      <rect x="14" y="14" width="30" height="30" rx="6" fill="#ef4444" />
      <rect x="52" y="14" width="30" height="30" rx="6" fill="#22c55e" />
      <rect x="14" y="52" width="30" height="30" rx="6" fill="#3b82f6" />
      <rect x="52" y="52" width="30" height="30" rx="6" fill="#eab308" />
      <circle cx="29" cy="29" r="7" fill="#fff" />
      <circle cx="67" cy="29" r="7" fill="#fff" />
      <circle cx="29" cy="67" r="7" fill="#fff" />
      <circle cx="67" cy="67" r="7" fill="#fff" />
      <rect x="37" y="37" width="22" height="22" rx="5" fill="#fff" stroke="#0f172a" strokeWidth="2" transform="rotate(12 48 48)" />
      <circle cx="43" cy="43" r="2.4" fill="#0f172a" />
      <circle cx="48" cy="48" r="2.4" fill="#0f172a" />
      <circle cx="53" cy="53" r="2.4" fill="#0f172a" />
    </Frame>
  ),
  snakes: (c) => (
    <Frame id="snakes" from="#84cc16" to="#15803d" className={c}>
      <g stroke="#78350f" strokeWidth="4" strokeLinecap="round">
        <line x1="22" y1="80" x2="40" y2="18" />
        <line x1="36" y1="80" x2="54" y2="18" />
      </g>
      <g stroke="#92400e" strokeWidth="3">
        {[0, 1, 2, 3, 4].map((i) => (
          <line key={i} x1={24.5 + i * 3.4} y1={71 - i * 12} x2={38.5 + i * 3.4} y2={71 - i * 12} />
        ))}
      </g>
      <path d="M70 18 C88 28, 52 40, 70 52 S 56 76, 74 82" stroke="#fde047" strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M70 18 C88 28, 52 40, 70 52 S 56 76, 74 82" stroke="#ca8a04" strokeWidth="9" fill="none" strokeLinecap="round" strokeDasharray="2 7" />
      <circle cx="70" cy="17" r="7" fill="#facc15" />
      <circle cx="67.5" cy="15.5" r="1.6" fill="#111" />
      <circle cx="72.5" cy="15.5" r="1.6" fill="#111" />
    </Frame>
  ),
  mahjong: (c) => (
    <Frame id="mahjong" from="#7f1d1d" to="#b91c1c" className={c}>
      <rect x="30" y="22" width="40" height="54" rx="6" fill="#065f46" />
      <rect x="24" y="18" width="40" height="54" rx="6" fill="#fffbeb" stroke="#d6d3d1" strokeWidth="2" />
      <circle cx="35" cy="31" r="5" fill="none" stroke="#0e7490" strokeWidth="3" />
      <circle cx="53" cy="31" r="5" fill="none" stroke="#0e7490" strokeWidth="3" />
      <circle cx="44" cy="45" r="5.5" fill="none" stroke="#dc2626" strokeWidth="3" />
      <circle cx="35" cy="59" r="5" fill="none" stroke="#0e7490" strokeWidth="3" />
      <circle cx="53" cy="59" r="5" fill="none" stroke="#0e7490" strokeWidth="3" />
    </Frame>
  ),
  diner: (c) => (
    <Frame id="diner" from="#fb923c" to="#e11d48" className={c}>
      <path d="M36 22 q4 -6 0 -12 M48 22 q4 -6 0 -12 M60 22 q4 -6 0 -12" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".85" transform="translate(0 14)" />
      <path d="M18 48 H78 A30 26 0 0 1 18 48 Z" fill="#fff7ed" />
      <path d="M18 48 H78" stroke="#7c2d12" strokeWidth="3" />
      <ellipse cx="48" cy="48" rx="28" ry="5" fill="#f59e0b" />
      <circle cx="40" cy="47" r="3" fill="#16a34a" />
      <circle cx="54" cy="46" r="3.5" fill="#dc2626" />
      <line x1="62" y1="20" x2="80" y2="48" stroke="#78350f" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="68" y1="18" x2="84" y2="46" stroke="#78350f" strokeWidth="3.5" strokeLinecap="round" />
    </Frame>
  ),
  connect4: (c) => (
    <Frame id="connect4" from="#2563eb" to="#1e3a8a" className={c}>
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((k) => {
          const fill = (r === 3 && k < 4) || (r === 2 && k === 2) ? (k % 2 ? '#facc15' : '#ef4444') : r + k === 4 ? '#ef4444' : '#1e293b';
          return <circle key={`${r}${k}`} cx={21 + k * 18} cy={21 + r * 18} r="7" fill={fill} />;
        }),
      )}
    </Frame>
  ),
  poker: (c) => (
    <Frame id="poker" from="#15803d" to="#14532d" className={c}>
      <g transform="rotate(-14 40 52)">
        <rect x="18" y="22" width="34" height="48" rx="5" fill="#fff" stroke="#d4d4d8" />
        <text x="24" y="38" fontSize="13" fontWeight="800" fill="#111827" fontFamily="system-ui">A</text>
        <path d="M35 46 C29 52 30 58 35 56 L33 62 L39 62 L37 56 C42 58 43 52 35 46 Z" fill="#111827" />
      </g>
      <g transform="rotate(12 58 50)">
        <rect x="44" y="22" width="34" height="48" rx="5" fill="#fff" stroke="#d4d4d8" />
        <text x="50" y="38" fontSize="13" fontWeight="800" fill="#dc2626" fontFamily="system-ui">K</text>
        <path d="M61 60 C52 52 52 45 57 45 C59 45 61 47 61 49 C61 47 63 45 65 45 C70 45 70 52 61 60 Z" fill="#dc2626" />
      </g>
      <circle cx="74" cy="76" r="10" fill="#facc15" stroke="#a16207" strokeWidth="2.5" strokeDasharray="4 3" />
    </Frame>
  ),
  kilat: (c) => (
    <Frame id="kilat" from="#6d28d9" to="#1e1b4b" className={c}>
      {[
        ['#2563eb', -16, 24],
        ['#16a34a', -6, 34],
        ['#eab308', 6, 46],
        ['#dc2626', 16, 58],
      ].map(([col, rot, x]) => (
        <g key={col as string} transform={`rotate(${rot} ${(x as number) + 12} 70)`}>
          <rect x={x as number} y="22" width="26" height="40" rx="4" fill="#fff" />
          <rect x={(x as number) + 2} y="24" width="22" height="36" rx="3" fill={col as string} />
          <path d={`M${(x as number) + 13} 30 L${(x as number) + 21} 42 L${(x as number) + 13} 54 L${(x as number) + 5} 42 Z`} fill="#fff" />
        </g>
      ))}
      <path d="M50 52 L40 72 H48 L44 88 L60 64 H51 L56 52 Z" fill="#facc15" stroke="#a16207" strokeWidth="1.5" />
    </Frame>
  ),
  catur: (c) => (
    <Frame id="catur" from="#78350f" to="#1c1917" className={c}>
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((k) => <rect key={`${r}${k}`} x={18 + k * 16} y={52 + r * 9} width="16" height="9" fill={(r + k) % 2 ? '#b58863' : '#f0d9b5'} transform="skewX(-12)" />),
      )}
      <text x="40" y="66" textAnchor="middle" fontSize="44" fill="#fafaf9" stroke="#292524" strokeWidth="1.5" fontFamily="serif">
        ♞{'︎'}
      </text>
      <text x="68" y="70" textAnchor="middle" fontSize="40" fill="#1c1917" stroke="#a8a29e" strokeWidth="1" fontFamily="serif">
        ♚{'︎'}
      </text>
    </Frame>
  ),
  mahjong4: (c) => (
    <Frame id="mahjong4" from="#b91c1c" to="#7f1d1d" className={c}>
      {[
        [14, 30, '東', '#111827'],
        [34, 30, '中', '#dc2626'],
        [54, 30, '發', '#15803d'],
      ].map(([x, y, t, col]) => (
        <g key={t as string}>
          <rect x={(x as number) + 2} y={(y as number) + 3} width="24" height="32" rx="4" fill="#15803d" />
          <rect x={x as number} y={y as number} width="24" height="32" rx="4" fill="#fffbeb" />
          <text x={(x as number) + 12} y={(y as number) + 23} textAnchor="middle" fontSize="16" fontWeight="800" fill={col as string} fontFamily="serif">
            {t}
          </text>
        </g>
      ))}
      <rect x="22" y="70" width="14" height="14" rx="3" fill="#fff" />
      <circle cx="29" cy="77" r="2.5" fill="#dc2626" />
      <rect x="40" y="70" width="14" height="14" rx="3" fill="#fff" />
      <circle cx="44" cy="74" r="2" fill="#111827" />
      <circle cx="50" cy="80" r="2" fill="#111827" />
    </Frame>
  ),
  tictactoe: (c) => (
    <Frame id="tictactoe" from="#a855f7" to="#6d28d9" className={c}>
      <g stroke="#fff" strokeOpacity=".5" strokeWidth="3">
        <line x1="38" y1="16" x2="38" y2="80" />
        <line x1="58" y1="16" x2="58" y2="80" />
        <line x1="16" y1="38" x2="80" y2="38" />
        <line x1="16" y1="58" x2="80" y2="58" />
      </g>
      <g stroke="#fde047" strokeWidth="5" strokeLinecap="round">
        <line x1="20" y1="20" x2="32" y2="32" />
        <line x1="32" y1="20" x2="20" y2="32" />
        <line x1="42" y1="42" x2="54" y2="54" />
        <line x1="54" y1="42" x2="42" y2="54" />
      </g>
      <circle cx="68" cy="26" r="6.5" stroke="#5eead4" strokeWidth="5" fill="none" />
      <circle cx="26" cy="68" r="6.5" stroke="#5eead4" strokeWidth="5" fill="none" />
      <line x1="64" y1="64" x2="76" y2="76" stroke="#fde047" strokeWidth="5" strokeLinecap="round" />
      <line x1="76" y1="64" x2="64" y2="76" stroke="#fde047" strokeWidth="5" strokeLinecap="round" />
    </Frame>
  ),
  xoxduel: (c) => (
    <Frame id="xoxduel" from="#f43f5e" to="#9f1239" className={c}>
      <g stroke="#fff" strokeWidth="9" strokeLinecap="round">
        <line x1="20" y1="24" x2="44" y2="48" />
        <line x1="44" y1="24" x2="20" y2="48" />
      </g>
      <circle cx="64" cy="62" r="14" stroke="#fde68a" strokeWidth="9" fill="none" />
      <text x="48" y="86" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff" fontFamily="system-ui">VS</text>
    </Frame>
  ),
  memori: (c) => (
    <Frame id="memori" from="#06b6d4" to="#1d4ed8" className={c}>
      <rect x="16" y="22" width="28" height="38" rx="5" fill="#fff" transform="rotate(-10 30 41)" />
      <rect x="50" y="28" width="28" height="38" rx="5" fill="#1e3a8a" stroke="#fff" strokeWidth="3" transform="rotate(8 64 47)" />
      <text x="30" y="49" textAnchor="middle" fontSize="20" fontFamily="system-ui">🐼</text>
      <text x="65" y="54" textAnchor="middle" fontSize="18" fontWeight="800" fill="#fff" fontFamily="system-ui">?</text>
    </Frame>
  ),
  roda: (c) => (
    <Frame id="roda" from="#fbbf24" to="#ea580c" className={c}>
      <circle cx="48" cy="52" r="30" fill="#fff" />
      <path d="M48 52 L48 22 A30 30 0 0 1 74 37 Z" fill="#ef4444" />
      <path d="M48 52 L74 37 A30 30 0 0 1 74 67 Z" fill="#3b82f6" />
      <path d="M48 52 L74 67 A30 30 0 0 1 48 82 Z" fill="#22c55e" />
      <path d="M48 52 L48 82 A30 30 0 0 1 22 67 Z" fill="#a855f7" />
      <path d="M48 52 L22 67 A30 30 0 0 1 22 37 Z" fill="#eab308" />
      <circle cx="48" cy="52" r="5" fill="#0f172a" />
      <path d="M42 12 L54 12 L48 24 Z" fill="#0f172a" />
    </Frame>
  ),
  ular: (c) => (
    <Frame id="ular" from="#1e293b" to="#0f172a" className={c}>
      <path d="M18 70 H44 V46 H70 V26" stroke="#4ade80" strokeWidth="11" strokeLinejoin="round" strokeLinecap="round" fill="none" />
      <circle cx="70" cy="24" r="3" fill="#0f172a" />
      <circle cx="74" cy="70" r="6" fill="#f87171" />
    </Frame>
  ),
  jalak: (c) => (
    <Frame id="jalak" from="#38bdf8" to="#0369a1" className={c}>
      <rect x="64" y="0" width="18" height="30" fill="#22c55e" />
      <rect x="64" y="64" width="18" height="32" fill="#22c55e" />
      <ellipse cx="38" cy="48" rx="16" ry="12" fill="#facc15" />
      <path d="M30 50 Q22 40 30 42 Z" fill="#f59e0b" />
      <circle cx="44" cy="44" r="3" fill="#0f172a" />
      <path d="M53 48 L62 51 L53 54 Z" fill="#f97316" />
    </Frame>
  ),
  komodo: (c) => (
    <Frame id="komodo" from="#fef3c7" to="#d6d3d1" className={c}>
      <line x1="8" y1="74" x2="88" y2="74" stroke="#57534e" strokeWidth="3" />
      <path d="M18 66 Q30 50 48 54 L62 50 Q68 50 68 56 L56 60 L44 66 Z" fill="#4d7c0f" />
      <circle cx="62" cy="53" r="1.8" fill="#fff" />
      <rect x="26" y="64" width="5" height="10" fill="#4d7c0f" />
      <rect x="42" y="64" width="5" height="10" fill="#4d7c0f" />
      <rect x="74" y="50" width="6" height="24" rx="3" fill="#15803d" />
      <rect x="69" y="56" width="5" height="10" rx="2.5" fill="#15803d" />
    </Frame>
  ),
  kuis: (c) => (
    <Frame id="kuis" from="#8b5cf6" to="#4c1d95" className={c}>
      <circle cx="48" cy="44" r="26" fill="#fff" />
      <text x="48" y="56" textAnchor="middle" fontSize="34" fontWeight="900" fill="#6d28d9" fontFamily="system-ui">?</text>
      <rect x="22" y="74" width="22" height="8" rx="4" fill="#4ade80" />
      <rect x="52" y="74" width="22" height="8" rx="4" fill="#fda4af" />
    </Frame>
  ),
  ketik: (c) => (
    <Frame id="ketik" from="#64748b" to="#1e293b" className={c}>
      <rect x="12" y="40" width="72" height="38" rx="6" fill="#e2e8f0" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={17 + i * 11} y="45" width="8" height="8" rx="2" fill="#475569" />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={22 + i * 11} y="57" width="8" height="8" rx="2" fill="#475569" />
      ))}
      <rect x="30" y="69" width="36" height="5" rx="2" fill="#475569" />
      <text x="48" y="30" textAnchor="middle" fontSize="16" fontWeight="800" fill="#fde047" fontFamily="ui-monospace,monospace">WPM</text>
    </Frame>
  ),
  bata: (c) => (
    <Frame id="bata" from="#312e81" to="#0f172a" className={c}>
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((k) => <rect key={`${r}${k}`} x={12 + k * 18.5} y={14 + r * 10} width="16" height="8" rx="1.5" fill={['#f87171', '#fbbf24', '#4ade80'][r]} />),
      )}
      <circle cx="54" cy="60" r="5" fill="#fff" />
      <rect x="30" y="76" width="36" height="7" rx="3.5" fill="#38bdf8" />
    </Frame>
  ),
  tebak: (c) => (
    <Frame id="tebak" from="#16a34a" to="#14532d" className={c}>
      {['K', 'A', 'T', 'A'].map((ch, i) => (
        <g key={i}>
          <rect x={10 + i * 19.5} y="36" width="17" height="24" rx="3" fill={['#22c55e', '#eab308', '#22c55e', '#94a3b8'][i]} />
          <text x={18.5 + i * 19.5} y="54" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff" fontFamily="system-ui">{ch}</text>
        </g>
      ))}
    </Frame>
  ),
  tebaken: (c) => (
    <Frame id="tebaken" from="#2563eb" to="#1e3a8a" className={c}>
      {['W', 'O', 'R', 'D'].map((ch, i) => (
        <g key={i}>
          <rect x={10 + i * 19.5} y="36" width="17" height="24" rx="3" fill={['#22c55e', '#94a3b8', '#eab308', '#22c55e'][i]} />
          <text x={18.5 + i * 19.5} y="54" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff" fontFamily="system-ui">{ch}</text>
        </g>
      ))}
    </Frame>
  ),
  sudoku: (c) => (
    <Frame id="sudoku" from="#f8fafc" to="#cbd5e1" className={c}>
      <rect x="16" y="16" width="64" height="64" fill="#fff" stroke="#0f172a" strokeWidth="3" />
      <g stroke="#0f172a" strokeWidth="2">
        <line x1="37.3" y1="16" x2="37.3" y2="80" />
        <line x1="58.6" y1="16" x2="58.6" y2="80" />
        <line x1="16" y1="37.3" x2="80" y2="37.3" />
        <line x1="16" y1="58.6" x2="80" y2="58.6" />
      </g>
      <g fontSize="15" fontWeight="800" textAnchor="middle" fontFamily="system-ui">
        <text x="26.6" y="32" fill="#0f172a">5</text>
        <text x="48" y="53" fill="#2563eb">3</text>
        <text x="69.3" y="74" fill="#0f172a">9</text>
      </g>
    </Frame>
  ),
  permata: (c) => (
    <Frame id="permata" from="#ec4899" to="#7e22ce" className={c}>
      <path d="M30 22 H66 L80 40 L48 78 L16 40 Z" fill="#67e8f9" />
      <path d="M16 40 H80 L48 78 Z" fill="#22d3ee" />
      <path d="M30 22 L40 40 L48 22 L56 40 L66 22" stroke="#fff" strokeWidth="2" fill="none" opacity=".7" />
      <path d="M40 40 L48 78 L56 40" stroke="#0e7490" strokeWidth="2" fill="none" opacity=".5" />
    </Frame>
  ),
  gelembung: (c) => (
    <Frame id="gelembung" from="#0ea5e9" to="#312e81" className={c}>
      {[[24, 22, '#ef4444'], [42, 22, '#3b82f6'], [60, 22, '#22c55e'], [33, 38, '#eab308'], [51, 38, '#ef4444'], [69, 38, '#a855f7']].map(([x, y, f]) => (
        <circle key={`${x}${y}`} cx={x as number} cy={y as number} r="8.5" fill={f as string} />
      ))}
      <line x1="48" y1="82" x2="40" y2="58" stroke="#fff" strokeWidth="2" strokeDasharray="3 3" />
      <circle cx="48" cy="80" r="8.5" fill="#22c55e" stroke="#fff" strokeWidth="2" />
    </Frame>
  ),
  biliar: (c) => (
    <Frame id="biliar" from="#15803d" to="#14532d" className={c}>
      <circle cx="52" cy="48" r="24" fill="#0f172a" />
      <circle cx="52" cy="48" r="11" fill="#fff" />
      <text x="52" y="54" textAnchor="middle" fontSize="15" fontWeight="900" fill="#0f172a" fontFamily="system-ui">8</text>
      <circle cx="22" cy="72" r="8" fill="#f8fafc" />
      <line x1="6" y1="90" x2="16" y2="78" stroke="#d6b07a" strokeWidth="4" strokeLinecap="round" />
    </Frame>
  ),
};

export function GameLogo({ code, className = 'size-16' }: { code: string; className?: string }) {
  return <>{(LOGOS[code] ?? LOGOS.ludo)(className)}</>;
}

export function BrandMark({ className = 'size-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="rg-brand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c3aed" />
          <stop offset=".55" stopColor="#c026d3" />
          <stop offset="1" stopColor="#0891b2" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#rg-brand)" />
      <rect x="7" y="7" width="18" height="18" rx="4" fill="#fff" transform="rotate(10 16 16)" />
      <circle cx="12" cy="12" r="2" fill="#7c3aed" />
      <circle cx="16" cy="16" r="2" fill="#c026d3" />
      <circle cx="20" cy="20" r="2" fill="#0891b2" />
    </svg>
  );
}
