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
// Three chapter marks: paging, timing, diagnostics. Offset folds echo the desk.
export function Art({ index }: { index: number }) {
  const n = index % 3
  return (
    <span aria-hidden="true" className="asideArt">
      <svg viewBox="0 0 136 94" fill="none">
        <g className="print-object">
          <path d="M10 77 78 62l50 11-52 15Z" fill="var(--desk-shade)" />
          {n === 0 ? (
            <g transform="rotate(-9 70 50)">
              {[0, 1, 2].map((j) => (
                <g key={j} transform={'translate(' + (22 + 15 * j) + ' ' + (5 + 5 * j) + ')'}>
                  <path
                    d="M0 0h43l12 12v52H0Z"
                    fill={['#22449a', '#6994ee', '#fff9e8'][j]}
                    stroke="#2a4777"
                    strokeWidth="1.5"
                  />
                  <path d="M43 0v13h12" fill="#bed1f8" />
                  <path
                    d="M10 25h34M10 34h28M10 43h34"
                    stroke={j === 2 ? '#3f64ba' : '#ecf1ff'}
                    strokeWidth="3"
                  />
                </g>
              ))}
              <path d="m90 59 18 2-3 23-8-6-10 4Z" fill="#ed9c3e" />
            </g>
          ) : n === 1 ? (
            <g>
              <path d="M61 4h20v9h-6v9h-8v-9h-6ZM94 22l9-6 6 8-9 8Z" fill="#213970" />
              <circle cx="75" cy="49" r="33" fill="#163975" />
              <circle cx="68" cy="48" r="33" fill="#416de5" />
              <circle cx="68" cy="48" r="26" fill="#fff9e8" />
              <path fill="#f4b54c" d="M68 48V22q23 1 26 26Z" />
              <path stroke="#203981" strokeWidth="3.5" d="m48 38 20 10 17-13" />
              <circle cx="68" cy="48" r="4" fill="#2445af" />
              <path stroke="var(--accent)" strokeWidth="3" d="M20 32h9M10 45h18M20 58h9" />
            </g>
          ) : (
            <g transform="rotate(-6 68 48)">
              <path d="M29 17h87v61H29Z" fill="#608fea" />
              <path fill="#233965" d="M19 10h89v62H19Z" />
              <path fill="#3d63cf" d="M19 10h89v14H19Z" />
              <path stroke="#ffcf75" strokeWidth="4" d="M26 17h4m4 0h4" />
              <path
                stroke="#fff9e8"
                strokeWidth="4"
                d="m52 36-13 12 13 11m24-23 13 12-13 11m-7-28-10 32"
              />
              <path d="m103 51 18 32H85Z" fill="#ffbf53" />
              <path stroke="#243353" strokeWidth="4" d="M103 62v9m0 3v4" />
            </g>
          )}
        </g>
      </svg>
    </span>
  )
}
