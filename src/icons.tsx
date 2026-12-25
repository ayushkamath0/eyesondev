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
    <svg width="41" height="34" viewBox="0 0 44 34" aria-hidden="true">
      <path d="M0 17Q22-13 44 17Q22 47 0 17" fill="currentColor" />
      <circle cx="22" cy="17" r="12" fill="#9788ff" />
      <circle cx="22" cy="17" r="6.5" fill="#18152e" />
      <circle cx="26" cy="13" r="3" fill="#dbff89" />
    </svg>
  )
}
const drawings = [
  '<svg viewBox="0 0 350 328" aria-hidden="true"><defs><pattern id="dotsID" width="12" height="12" patternUnits="userSpaceOnUse"><circle fill="#46348e" opacity=".28" cx="3" cy="3" r="1"/></pattern></defs><path fill="url(#dotsID)" d="M12 40h325v250H12z"/><path fill="none" stroke="#5544c5" stroke-dasharray="5 4" d="M40 84v140M306 84v145M173 22v278M19 235l154 74 154-74"/><g transform="translate(173 211)"><path d="M-133 0 0-62 133 0v11L0 73-133 11Z" fill="#352979" stroke="#271d57" stroke-width="2"/><path d="M0 62 133 0v10L0 72Z" fill="#7966ed"/><path d="M-133 0 0-62 133 0 0 62Z" stroke="#31236b" stroke-width="2" fill="#7966ed"/><g transform="matrix(.58 .27 -.58 .27 0 0)"><path d="M-101 -36h66" stroke-width="9" stroke="#332771"/><path d="M-101 -23h128" stroke-width="5" stroke="#332771"/><path d="M-101 -10h169" stroke-width="5" stroke="#332771"/><path d="M-101 3h106" stroke-width="5" stroke="#332771"/><path d="M-101 16h147" stroke-width="5" stroke="#332771"/><path d="M-101 29h188" stroke-width="5" stroke="#332771"/></g><circle cx="0" cy="53" r="2.5" fill="#29225d"/></g><g transform="translate(173 148)"><path d="M-133 0 0-62 133 0v11L0 73-133 11Z" fill="#352979" stroke="#271d57" stroke-width="2"/><path d="M0 62 133 0v10L0 72Z" fill="#7966ed"/><path d="M-133 0 0-62 133 0 0 62Z" stroke="#31236b" stroke-width="2" fill="#b1a6ff"/><g transform="matrix(.58 .27 -.58 .27 0 0)"><path d="M-101 -36h66" stroke-width="9" stroke="#332771"/><path d="M-101 -23h128" stroke-width="5" stroke="#332771"/><path d="M-101 -10h169" stroke-width="5" stroke="#332771"/><path d="M-101 3h106" stroke-width="5" stroke="#332771"/><path d="M-101 16h147" stroke-width="5" stroke="#332771"/><path d="M-101 29h188" stroke-width="5" stroke="#332771"/></g><circle cx="0" cy="53" r="2.5" fill="#29225d"/></g><g transform="translate(173 85)"><path d="M-133 0 0-62 133 0v11L0 73-133 11Z" fill="#352979" stroke="#271d57" stroke-width="2"/><path d="M0 62 133 0v10L0 72Z" fill="#7966ed"/><path d="M-133 0 0-62 133 0 0 62Z" stroke="#31236b" stroke-width="2" fill="#faf8ff"/><g transform="matrix(.58 .27 -.58 .27 0 0)"><path d="M-101 -36h66" stroke-width="9" stroke="#7966ed"/><path d="M-101 -23h128" stroke-width="5" stroke="#7966ed"/><path d="M-101 -10h169" stroke-width="5" stroke="#7966ed"/><path d="M-101 3h106" stroke-width="5" stroke="#7966ed"/><path d="M-101 16h147" stroke-width="5" stroke="#7966ed"/><path d="M-101 29h188" stroke-width="5" stroke="#7966ed"/></g><circle cx="0" cy="53" r="2.5" fill="#29225d"/></g><g opacity="1" transform="translate(252 107)"><circle r="31" fill="#30245a"/><circle cy="-4" r="30" fill="#d9f887" stroke="#30245a" stroke-width="2"/><path d="M-13-4H13M3-14 13-4 3 6" stroke="#251e43" stroke-width="4" fill="none"/></g></svg>',
  '<svg viewBox="0 0 350 328" aria-hidden="true"><defs><pattern id="dotsID" width="12" height="12" patternUnits="userSpaceOnUse"><circle fill="#46348e" opacity=".28" cx="3" cy="3" r="1"/></pattern></defs><path fill="url(#dotsID)" d="M12 40h325v250H12z"/><path fill="none" stroke="#5544c5" stroke-dasharray="5 4" d="M40 84v140M306 84v145M173 22v278M19 235l154 74 154-74"/><g stroke="#2b2455" stroke-width="4" stroke-linejoin="round"><path transform="translate(6 8)" d="M90 240V126L175 75 260 126V240L175 280Z M90 126L175 170 260 126M175 170V280" fill="#352979"/><path d="M90 240V126L175 75 260 126V240L175 280Z M90 126L175 170 260 126M175 170V280" fill="#4286d6"/><circle cx="90" cy="126" r="13" fill="#fff"/><circle cx="175" cy="170" r="13" fill="#dbfb85"/><circle cx="260" cy="126" r="13" fill="#fff"/></g><g opacity="0" transform="translate(252 107)"><circle r="31" fill="#30245a"/><circle cy="-4" r="30" fill="#d9f887" stroke="#30245a" stroke-width="2"/><path d="M-13-4H13M3-14 13-4 3 6" stroke="#251e43" stroke-width="4" fill="none"/></g></svg>',
  '<svg viewBox="0 0 350 328" aria-hidden="true"><defs><pattern id="dotsID" width="12" height="12" patternUnits="userSpaceOnUse"><circle fill="#46348e" opacity=".28" cx="3" cy="3" r="1"/></pattern></defs><path fill="url(#dotsID)" d="M12 40h325v250H12z"/><path fill="none" stroke="#5544c5" stroke-dasharray="5 4" d="M40 84v140M306 84v145M173 22v278M19 235l154 74 154-74"/><g stroke="#2b2455" stroke-width="4" stroke-linejoin="round"><path transform="translate(6 8)" d="M75 100H275M75 165H275M75 230H275" fill="#352979"/><path d="M75 100H275M75 165H275M75 230H275" fill="#d38040"/><circle cx="125" cy="100" r="13" fill="#fff"/><circle cx="220" cy="165" r="13" fill="#dbfb85"/><circle cx="150" cy="230" r="13" fill="#fff"/></g><g opacity="0" transform="translate(252 107)"><circle r="31" fill="#30245a"/><circle cy="-4" r="30" fill="#d9f887" stroke="#30245a" stroke-width="2"/><path d="M-13-4H13M3-14 13-4 3 6" stroke="#251e43" stroke-width="4" fill="none"/></g></svg>',
  '<svg viewBox="0 0 350 328" aria-hidden="true"><defs><pattern id="dotsID" width="12" height="12" patternUnits="userSpaceOnUse"><circle fill="#46348e" opacity=".28" cx="3" cy="3" r="1"/></pattern></defs><path fill="url(#dotsID)" d="M12 40h325v250H12z"/><path fill="none" stroke="#5544c5" stroke-dasharray="5 4" d="M40 84v140M306 84v145M173 22v278M19 235l154 74 154-74"/><g stroke="#2b2455" stroke-width="4" stroke-linejoin="round"><path transform="translate(6 8)" d="M75 70H255V250H75Z M165 70V250M75 160H255M75 70L255 250" fill="#352979"/><path d="M75 70H255V250H75Z M165 70V250M75 160H255M75 70L255 250" fill="#6e65d2"/><circle cx="75" cy="70" r="13" fill="#fff"/><circle cx="165" cy="160" r="13" fill="#dbfb85"/><circle cx="255" cy="250" r="13" fill="#fff"/></g><g opacity="0" transform="translate(252 107)"><circle r="31" fill="#30245a"/><circle cy="-4" r="30" fill="#d9f887" stroke="#30245a" stroke-width="2"/><path d="M-13-4H13M3-14 13-4 3 6" stroke="#251e43" stroke-width="4" fill="none"/></g></svg>',
  '<svg viewBox="0 0 350 328" aria-hidden="true"><defs><pattern id="dotsID" width="12" height="12" patternUnits="userSpaceOnUse"><circle fill="#46348e" opacity=".28" cx="3" cy="3" r="1"/></pattern></defs><path fill="url(#dotsID)" d="M12 40h325v250H12z"/><path fill="none" stroke="#5544c5" stroke-dasharray="5 4" d="M40 84v140M306 84v145M173 22v278M19 235l154 74 154-74"/><g stroke="#2b2455" stroke-width="4" stroke-linejoin="round"><path transform="translate(6 8)" d="M60 75H285V250H60ZM60 112H285M95 155L125 180 95 205M145 207H225" fill="#352979"/><path d="M60 75H285V250H60ZM60 112H285M95 155L125 180 95 205M145 207H225" fill="#fff"/><circle cx="84" cy="94" r="5" fill="#fff"/><circle cx="103" cy="94" r="5" fill="#dbfb85"/><circle cx="122" cy="94" r="5" fill="#fff"/></g><g opacity="0" transform="translate(252 107)"><circle r="31" fill="#30245a"/><circle cy="-4" r="30" fill="#d9f887" stroke="#30245a" stroke-width="2"/><path d="M-13-4H13M3-14 13-4 3 6" stroke="#251e43" stroke-width="4" fill="none"/></g></svg>',
  '<svg viewBox="0 0 350 328" aria-hidden="true"><defs><pattern id="dotsID" width="12" height="12" patternUnits="userSpaceOnUse"><circle fill="#46348e" opacity=".28" cx="3" cy="3" r="1"/></pattern></defs><path fill="url(#dotsID)" d="M12 40h325v250H12z"/><path fill="none" stroke="#5544c5" stroke-dasharray="5 4" d="M40 84v140M306 84v145M173 22v278M19 235l154 74 154-74"/><g stroke="#2b2455" stroke-width="4" stroke-linejoin="round"><path transform="translate(6 8)" d="M75 258V172H121V258ZM152 258V110H198V258ZM229 258V62H275V258Z" fill="#352979"/><path d="M75 258V172H121V258ZM152 258V110H198V258ZM229 258V62H275V258Z" fill="#7966ed"/><circle cx="98" cy="135" r="13" fill="#fff"/><circle cx="175" cy="73" r="13" fill="#dbfb85"/><circle cx="252" cy="25" r="13" fill="#fff"/></g><g opacity="0" transform="translate(252 107)"><circle r="31" fill="#30245a"/><circle cy="-4" r="30" fill="#d9f887" stroke="#30245a" stroke-width="2"/><path d="M-13-4H13M3-14 13-4 3 6" stroke="#251e43" stroke-width="4" fill="none"/></g></svg>',
]
import { useId } from 'react'
export function Art({ index, lead = false }: { index: number; lead?: boolean }) {
  const id = useId()
  return (
    <div
      aria-hidden="true"
      className={lead ? 'art' : 'asideArt'}
      dangerouslySetInnerHTML={{ __html: drawings[index].replaceAll('dotsID', 'pattern' + id) }}
    />
  )
}
