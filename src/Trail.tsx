import { Iris, type Mood } from './Iris'

// The separate planes let the existing animated character sit behind the keyboard.
export function Trail({ mood = 'curious' }: { mood?: Mood }) {
  return (
    <div className="trail" aria-hidden="true">
      <svg className="land" viewBox="0 0 480 296" fill="none">
        <path
          fill="var(--sheet-blue)"
          d="M55 164Q58 77 163 59C263 39 297 14 385 75Q454 120 412 200L298 240 110 228Z"
        />
        <path
          stroke="var(--soft-ink)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray="4 6"
          d="M49 115q6-38 51-33c52 5 35-44 17-29-12 15 17 25 36-11"
        />
        <g transform="translate(136 22) rotate(-11)">
          <path fill="#234cd0" d="M0 10 76 0 32 42 25 23Z" />
          <path fill="#739fff" d="M0 10 76 0 25 23Z" />
          <path fill="#18387d" d="M25 23 76 0 36 27 32 42Z" />
          <path fill="#4076f7" d="M35 26 76 0 58 43Z" />
        </g>
        <path fill="var(--desk-shade)" d="m17 220 214-18 226 32-176 42L47 247Z" />
        <path fill="var(--board)" d="m24 218 200-26 228 31-175 38Z" />
        <path fill="#172c57" d="m24 218 253 43v6L24 224Z" />
        <path fill="#385391" d="m277 261 175-38v6l-175 38Z" />
        <g transform="translate(51 122)">
          <path stroke="#2c5d55" strokeWidth="3" d="m45 56-9-62m9 61 25-38M45 55 17 26" />
          <path
            fill="#639b82"
            d="M38 14Q6-10 32-46 52-21 38 14M32 43Q-3 42-5 7 28 6 32 43M53 42q-1-47 35-47-1 33-35 47"
          />
          <path
            fill="#305d54"
            d="M38 14 32-46Q52-21 38 14M32 43-5 7Q28 6 32 43M53 42 88-5Q87 28 53 42"
          />
          <path fill="#c47039" d="M16 49h58l-10 44q-18 6-38 0Z" />
          <path fill="#efae64" d="M16 49h32l-4 46-18-2Z" />
          <path fill="#f3bd7f" d="M13 45h64v11H13Z" />
        </g>
        <g transform="translate(319 135) rotate(5)">
          {['#1d47be', '#bd6c37', '#29486b'].map((c, i) => (
            <g key={c} transform={'translate(' + [12, 5, 16][i] + ' ' + (56 - i * 19) + ')'}>
              <path fill={c} d="M0 0h93v20H0z" />
              <path fill="#fff4d9" d="M2 3h70v14H2Z" />
              <path stroke="#cfbda4" d="M2 10h68" />
              <path stroke="#ffdfa9" strokeWidth="3" d="M80 4v12m6-12v12" />
            </g>
          ))}
        </g>
        <path fill="#fff9ef" d="m331 218 54-5 31 8-52 9Z" />
        <g transform="translate(356 108)">
          <path fill="none" stroke="#cf792c" strokeWidth="7" d="M40 12q25-4 15 14-5 9-18 6" />
          <path fill="#ffbc54" d="M0 4h44l-4 39Q22 48 5 43Z" />
          <path fill="#e58a2d" d="M33 4h11l-4 39-11 2Z" />
          <ellipse cx="22" cy="4" rx="22" ry="5" fill="#fff0cb" />
          <ellipse cx="22" cy="5" rx="18" ry="3" fill="#734426" />
          <path
            className="steam"
            stroke="var(--muted)"
            strokeWidth="2"
            strokeLinecap="round"
            d="M15-8c6-10-9-13-3-23m15 20c8-14-11-14 0-31"
          />
        </g>
        <path
          stroke="var(--accent)"
          strokeWidth="2.6"
          strokeLinecap="round"
          d="m145 101 9 7m1-25 8 14m161-47-6 11m29-1-13 8"
        />
      </svg>
      <Iris mood={mood} />
      <svg viewBox="0 0 480 296" className="keyboard" fill="none">
        <g transform="translate(129 146)">
          <path fill="#15254b" d="m5 4 128 4 21 81 46-5-1 5-55 10L22 89Z" />
          <path fill="#4e6797" d="m22 85 131-11 47 10-56 10Z" />
          <path fill="#243e73" d="M2 5Q1 1 7 1l116 5q5 1 6 5l16 84L22 87Z" />
          <path fill="#375692" d="M6 4 123 9l19 83Z" />
          <path
            stroke="#e8efff"
            strokeWidth="3.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            d="m62 39-8 8 11 7m20-15 11 9-8 7m-12-20-4 22"
          />
        </g>
        <path fill="#efad45" d="m333 234 46-8 7 3-47 9-12-1Z" />
        <path fill="#15254b" d="m326 237 7-3 6 4Z" />
      </svg>
    </div>
  )
}
