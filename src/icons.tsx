const paths = {
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4',
  spark: 'M12 2q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10Z',
  book: 'M3 5Q7 3 12 6q5-3 9-1v14q-4-2-9 1-5-3-9-1ZM12 6v14',
  discover: 'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0Zm-5-4-3 5-5 3 3-5Z',
  bookmark: 'M6 4h12v17l-6-4-6 4z',
  external: 'M6 18 18 6M6 6h12v12',
  right: 'M4 12h16m-6-6 6 6-6 6',
  left: 'M20 12H4m6-6-6 6 6 6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  level: 'M4 20v-4m6 4V11m6 9V6m5 14V2',
  settings:
    'M3 7h5m5 0h8M3 17h10m5 0h3M8 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M13 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  sun: 'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1 1m14 14 1 1M4 20l1-1M19 5l1-1',
  moon: 'M21 14A9.5 9.5 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.4',
  code: 'M7 6 1 12l6 6m10-12 6 6-6 6M14 3l-4 18',
  layers: 'M2 8l10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5',
}
export function Icon({
  name,
  size = 18,
  filled = false,
}: {
  name: keyof typeof paths
  size?: number
  filled?: boolean
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
// Spot illustrations for packages, data and developer tools.
export function Art({ index }: { index: number }) {
  const plate = index % 3
  return (
    <span className={'asideArt cover-' + plate} aria-hidden="true">
      <svg
        viewBox="0 0 400 180"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <rect width="400" height="180" fill={['#ffdda7', '#ded9ff', '#c4eee1'][plate]} />
        <circle cx="200" cy="91" r="80" fill="white" opacity=".36" />
        <circle cx="200" cy="91" r="104" stroke="white" strokeWidth="1.5" strokeDasharray="4 6" />
        <g strokeWidth="3" stroke={['#ca5d23', '#7855c3', '#15867b'][plate]}>
          <path d="M76 43v12m-6-6h12m238 71v16m-8-8h16" />
          <circle cx="295" cy="52" r="4" />
          <circle cx="96" cy="129" r="3" />
        </g>
        <g className="print-object">
          {plate === 0 ? (
            <g stroke="#673620" strokeWidth="2.8">
              <path d="m136 59 65-29 64 29v64l-64 30-65-30Z" fill="#f49142" />
              <path d="m201 88 64-29v64l-64 30Z" fill="#dc5c2d" />
              <path d="m136 59 65-29 64 29-64 29Z" fill="#ffc468" />
              <path d="m163 47 64 29v22l14-6V69l-65-28Z" fill="#ffedbf" strokeWidth="2" />
              <path d="M151 84l30 13v22l-30-13Z" fill="#fff9ee" strokeWidth="2" />
              <path d="m158 94 16 7m-16-1 9 4m-59-14h15m-24-10h17m154 26h15" strokeWidth="2.5" />
              <path d="m277 43 6-11m1 17 14-6" stroke="#de6e22" />
            </g>
          ) : plate === 1 ? (
            <g stroke="#372778" strokeWidth="2.6">
              <path
                d="M130 84 183 37 218 140 268 61 144 117 183 37 268 61 221 140 130 84 144 117 218 140"
                fill="#bda5ff"
              />
              <path d="m183 37 27 48 58-24m-58 24 8 55m-8-55-66 32m66-32-80-1" />
              {[
                [130, 84],
                [183, 37],
                [268, 61],
                [144, 117],
                [218, 140],
                [210, 85],
              ].map(([cx, cy], i) => (
                <g key={i}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={i === 5 ? 23 : 14}
                    fill={i === 5 ? '#ffd668' : '#8156ea'}
                  />
                  <circle cx={cx - 4} cy={cy - 5} r="4" stroke="none" fill="#fffbf0" />
                </g>
              ))}
            </g>
          ) : (
            <g stroke="#103d41" strokeWidth="3" transform="rotate(-7 200 90)">
              <rect x="127" y="45" width="144" height="98" rx="13" fill="#23998b" />
              <rect x="136" y="36" width="144" height="98" rx="13" fill="#fffef6" />
              <path d="M136 61H280V120Q280 134 267 134H149Q136 134 136 120Z" fill="#194c52" />
              <path d="m185 84-17 13 17 13m43-26 17 13-17 13" stroke="#8de9d4" strokeWidth="6" />
              <path d="m213 79-13 38" stroke="#ffe184" strokeWidth="6" />
              <path d="M150 49h.1m11 0h.1m11 0h.1" strokeWidth="6" />
            </g>
          )}
        </g>
        <path
          d="M112 28Q113 42 125 43Q113 44 112 58Q111 45 99 43Q111 41 112 28M286 110Q287 123 298 124Q287 126 286 138Q284 126 274 124Q284 122 286 110"
          fill="white"
        />
      </svg>
    </span>
  )
}
