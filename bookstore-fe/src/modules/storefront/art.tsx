import { useId } from 'react'

/** Màu trang chủ: chính #329DD2, nền #F8FAFC, nhấn #F59E0B. */
export const STORE = {
  primary: '#329DD2',
  primaryDark: '#1B75A6',
  bg: '#F8FAFC',
  accent: '#F59E0B',
  ink: '#0F172A',
  navy: '#0F3B57',
} as const

/** Logo UniBook: cuốn sách mở. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M3 9.5c6.5-3.4 12-3 16 1.2V34c-4-4-9.5-4.4-16-1.4z"
        fill="currentColor"
      />
      <path
        d="M37 9.5c-6.5-3.4-12-3-16 1.2V34c4-4 9.5-4.4 16-1.4z"
        fill="currentColor"
        opacity=".72"
      />
    </svg>
  )
}

function PageLines({
  x,
  y,
  w,
  n,
  gap = 12,
}: {
  x: number
  y: number
  w: number
  n: number
  gap?: number
}) {
  return (
    <g stroke="#C9D7E3" strokeWidth="3" strokeLinecap="round">
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={`M${x} ${y + i * gap}h${i === n - 1 ? w * 0.6 : w}`} />
      ))}
    </g>
  )
}

/** Minh họa hero: chồng giáo trình và cuốn sách đang mở bay lên, chồng một phần lên tiêu đề. */
export function BookStackArt({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  const shadow = `shadow-${id}`
  const page = `page-${id}`
  return (
    <svg
      viewBox="0 0 520 600"
      className={className}
      role="img"
      aria-label="Chồng giáo trình và một cuốn sách đang mở"
    >
      <defs>
        <filter id={shadow} x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow
            dx="0"
            dy="22"
            stdDeviation="18"
            floodColor="#0B3954"
            floodOpacity="0.32"
          />
        </filter>
        <linearGradient id={page} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E6F0F8" />
        </linearGradient>
      </defs>

      {/* Chồng sách */}
      <g filter={`url(#${shadow})`}>
        <g transform="rotate(-4 260 520)">
          <rect
            x="62"
            y="492"
            width="392"
            height="66"
            rx="9"
            fill={STORE.navy}
          />
          <rect x="62" y="492" width="22" height="66" rx="8" fill="#0A2C42" />
          <rect
            x="414"
            y="499"
            width="32"
            height="52"
            rx="4"
            fill={`url(#${page})`}
          />
          <PageLines x={420} y={508} w={20} n={4} gap={10} />
          <rect
            x="110"
            y="514"
            width="168"
            height="10"
            rx="5"
            fill={STORE.accent}
          />
          <rect
            x="110"
            y="532"
            width="104"
            height="7"
            rx="3.5"
            fill="#FFFFFF"
            opacity=".45"
          />
        </g>
        <g transform="rotate(3 260 460)">
          <rect
            x="92"
            y="430"
            width="350"
            height="60"
            rx="9"
            fill={STORE.accent}
          />
          <rect x="92" y="430" width="20" height="60" rx="8" fill="#D9860A" />
          <rect
            x="404"
            y="437"
            width="30"
            height="46"
            rx="4"
            fill={`url(#${page})`}
          />
          <PageLines x={409} y={445} w={18} n={4} gap={9} />
          <rect
            x="136"
            y="448"
            width="130"
            height="9"
            rx="4.5"
            fill={STORE.ink}
            opacity=".85"
          />
          <rect
            x="136"
            y="464"
            width="78"
            height="7"
            rx="3.5"
            fill={STORE.ink}
            opacity=".4"
          />
        </g>
        <g transform="rotate(-2 260 400)">
          <rect x="74" y="374" width="364" height="56" rx="9" fill="#FFFFFF" />
          <rect x="74" y="374" width="20" height="56" rx="8" fill="#DCE8F2" />
          <rect x="74" y="392" width="364" height="14" fill={STORE.primary} />
          <rect
            x="300"
            y="382"
            width="110"
            height="6"
            rx="3"
            fill={STORE.primaryDark}
            opacity=".35"
          />
          <rect
            x="300"
            y="414"
            width="70"
            height="6"
            rx="3"
            fill={STORE.primaryDark}
            opacity=".35"
          />
        </g>
      </g>

      {/* Sách mở đang bay */}
      <g transform="translate(262 214) rotate(-13)" filter={`url(#${shadow})`}>
        <path
          d="M-214 -6Q-110 -64 0 -24V136Q-110 92-214 146Z"
          fill={STORE.navy}
        />
        <path d="M214 -6Q110 -64 0 -24V136Q110 92 214 146Z" fill={STORE.navy} />
        <path
          d="M-200 -14Q-100 -66-4 -30V122Q-100 80-200 128Z"
          fill={`url(#${page})`}
        />
        <path d="M200 -14Q100 -66 4 -30V122Q100 80 200 128Z" fill="#FFFFFF" />
        <path
          d="M-196 -6Q-100 -52-6 -20V112Q-100 72-196 118Z"
          fill="#FFFFFF"
          opacity=".7"
        />
        <g stroke="#C9D7E3" strokeWidth="4" strokeLinecap="round" fill="none">
          <path d="M-170 8Q-100 -26-30 -2" />
          <path d="M-170 30Q-100 -4-30 20" />
          <path d="M-170 52Q-100 18-30 42" />
          <path d="M-170 74Q-110 46-70 58" />
          <path d="M30 -2Q100 -26 170 8" />
          <path d="M30 20Q100 -4 170 30" />
          <path d="M30 42Q100 18 170 52" />
          <path d="M70 58Q110 46 170 74" />
        </g>
        <path d="M0 -26V126" stroke="#B8C9D8" strokeWidth="3" />
        <path d="M118 -46l18 0 0 58-9-8-9 8z" fill={STORE.accent} />
      </g>

      {/* Trang giấy bay */}
      <g transform="translate(448 92) rotate(18)" filter={`url(#${shadow})`}>
        <rect x="-34" y="-44" width="68" height="88" rx="6" fill="#FFFFFF" />
        <PageLines x={-22} y={-26} w={44} n={5} gap={12} />
      </g>
      <g transform="translate(70 118) rotate(-24)" filter={`url(#${shadow})`}>
        <rect x="-26" y="-34" width="52" height="68" rx="5" fill="#FFFFFF" />
        <PageLines x={-16} y={-20} w={32} n={4} gap={11} />
      </g>
    </svg>
  )
}

function Cloud({
  x,
  y,
  s,
  o = 1,
}: {
  x: number
  y: number
  s: number
  o?: number
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${s})`}
      fill="#FFFFFF"
      opacity={o}
    >
      <circle cx="0" cy="0" r="46" />
      <circle cx="52" cy="-26" r="62" />
      <circle cx="118" cy="-10" r="52" />
      <circle cx="168" cy="10" r="38" />
      <rect x="-40" y="0" width="240" height="48" rx="24" />
    </g>
  )
}

/** Mây trắng ở đáy và bên phải hero. */
export function Clouds({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg
      viewBox="0 0 1440 420"
      preserveAspectRatio="xMidYMax slice"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <filter id={`soft-${id}`}>
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <g filter={`url(#soft-${id})`}>
        <Cloud x={1180} y={120} s={0.9} o={0.75} />
        <Cloud x={980} y={210} s={0.7} o={0.6} />
        <Cloud x={520} y={240} s={0.45} o={0.55} />
        <Cloud x={-40} y={330} s={1.3} />
        <Cloud x={260} y={360} s={1.1} />
        <Cloud x={620} y={350} s={1.35} />
        <Cloud x={980} y={330} s={1.25} />
        <Cloud x={1260} y={300} s={1.2} />
      </g>
      {/* Đáy mây liền với nền trang để không lộ đường cắt ngang. */}
      <rect x="0" y="392" width="1440" height="28" fill="#F8FAFC" />
      <rect
        x="0"
        y="372"
        width="1440"
        height="24"
        fill="#FFFFFF"
        opacity=".9"
        filter={`url(#soft-${id})`}
      />
    </svg>
  )
}
