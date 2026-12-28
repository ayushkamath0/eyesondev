const paths = {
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
export function Logo() {
  return (
    <svg width="39" height="32" viewBox="0 0 44 34" aria-hidden="true">
      <path d="M0 17Q22-13 44 17Q22 47 0 17" fill="currentColor" />
      <circle cx="22" cy="17" r="11" fill="var(--brass)" />
      <circle cx="22" cy="17" r="6.5" fill="var(--plate)" />
      <circle cx="26" cy="13" r="3" fill="var(--linen)" />
    </svg>
  )
}

// Small, two-ink prints. The same plates crop to a landscape strip or a taller project cover.
export function Art({ index, lead = false }: { index: number; lead?: boolean }) {
  const plate = index % 3
  return (
    <div className={lead ? 'art' : 'asideArt'} aria-hidden="true">
      <svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" fill="none">
        <rect
          width="400"
          height="180"
          fill={['var(--sand)', 'var(--plate)', 'var(--clay)'][plate]}
        />
        <g transform={index > 2 ? 'translate(400 0) scale(-1 1)' : undefined}>
          {plate === 0 ? (
            <>
              <circle cx="114" cy="76" r="56" fill="var(--clay)" />
              {Array.from({ length: 13 }, (_, n) => (
                <path
                  key={n}
                  transform={'translate(0 ' + n * 10 + ')'}
                  d="M70 72 226 -6 354 58 198 136Z"
                  fill={n === 0 ? 'var(--linen)' : 'var(--sand)'}
                  stroke="var(--plate)"
                  strokeWidth="1.6"
                />
              ))}
              <path d="M132 72 226 25 292 58 198 105Z" fill="var(--plate)" />
              <path d="M132 72 226 25 226 58 165 89Z" fill="var(--clay)" />
            </>
          ) : plate === 1 ? (
            <>
              <circle cx="258" cy="77" r="59" fill="var(--brass)" />
              {Array.from({ length: 26 }, (_, i) => (
                <path
                  key={i}
                  d={`M-8 ${48 + i * 6} C120 ${202 - i * 7} 172 ${-114 + i * 14} 246 ${62 + i * 4} S370 ${94 + i * 2} 410 ${44 + i * 3}`}
                  stroke="var(--linen)"
                  strokeWidth="1.25"
                />
              ))}
            </>
          ) : (
            <>
              {Array.from({ length: 9 }, (_, i) => (
                <g key={i} transform={'translate(' + (i * 34 - 24) + ' ' + (153 - i * 17) + ')'}>
                  <path d="M0 0 68 -34 152 8 84 42Z" fill="var(--linen)" />
                  <path d="M84 42 152 8v205H84Z" fill="var(--plate)" />
                  <path
                    d="M0 0 84 42v34L0 34Z"
                    fill="var(--clay)"
                    stroke="var(--plate)"
                    strokeWidth="1.5"
                  />
                </g>
              ))}
            </>
          )}
        </g>
      </svg>
    </div>
  )
}
