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
