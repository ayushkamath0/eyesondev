import { useEffect, useId, useRef } from 'react'
import './iris.css'

export type Mood =
  'curious' | 'excited' | 'thoughtful' | 'proud' | 'sleepy' | 'confused' | 'encouraging'

// The eye, scarf and crest carry the silhouette from the navigation mark to the full pose.
export function IrisMark() {
  return (
    <svg width="41" height="39" viewBox="0 0 44 42" aria-hidden="true">
      <path fill="#2457ee" d="M22 6Q24 1 31 1Q33 1 29 7C47 13 46 40 23 40H20C-4 40-4 7 22 6Z" />
      <circle cx="21" cy="23" r="13.6" fill="white" />
      <circle cx="19" cy="22" r="8.6" fill="#101943" />
      <circle cx="21.8" cy="18.5" r="3.2" fill="white" />
      <path d="M31 36q4-4 9-3l-3 4 3 4q-7 0-9-5" fill="#ffb41d" />
    </svg>
  )
}

const poses = {
  curious: [-7, -3, -5],
  excited: [0, -5, -3],
  thoughtful: [9, -4, 8],
  proud: [1, -6, 0],
  sleepy: [0, 9, 8],
  confused: [-5, 4, -12],
  encouraging: [-5, 0, 5],
}
function Arm({ left = false, mood }: { left?: boolean; mood: Mood }) {
  const high = mood === 'excited' || (left ? mood === 'encouraging' : mood === 'curious')
  const hip = mood === 'proud' || (mood === 'encouraging' && !left)
  const palm = mood === 'confused'
  return (
    <g transform={left ? 'translate(240 0) scale(-1 1)' : undefined}>
      {high ? (
        <g className="iris-wave">
          <path
            d="M145 145Q174 162 187 130"
            stroke="var(--iris-deep)"
            strokeWidth="22"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M149 144Q174 156 186 127"
            stroke="var(--iris-blue)"
            strokeWidth="17"
            strokeLinecap="round"
            fill="none"
          />
          <path
            fill="var(--iris-blue)"
            d="M175 132c-4-7-10-12-6-16s10 3 12 4l-3-14c-1-7 8-9 10-2l2 9 3-12c2-7 12-4 10 3l-3 13 7-6c7-5 12 3 6 9l-12 14q-15 12-26-2Z"
          />
          <path
            fill="none"
            d="m189 106 1 9m12-7-3 11"
            stroke="var(--iris-lit)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      ) : hip ? (
        <path
          d="M146 147Q185 158 153 172"
          fill="none"
          stroke="var(--iris-deep)"
          strokeWidth="19"
          strokeLinecap="round"
        />
      ) : palm ? (
        <path
          d="M148 143q19 12 33 3c-3-10 2-13 8-5l11-5c13-6 16 10 4 19q-22 21-55 10Z"
          fill="var(--iris-blue)"
        />
      ) : (
        <path fill="var(--iris-deep)" d="M145 138q21 4 35 33c7 18-14 23-22 6l-20-23Z" />
      )}
    </g>
  )
}

export function Iris({ mood = 'curious', className = '' }: { mood?: Mood; className?: string }) {
  const id = useId()
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return
    let visible = false
    const update = () => el.classList.toggle('awake', visible && !document.hidden)
    const watch = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      update()
    })
    watch.observe(el)
    document.addEventListener('visibilitychange', update)
    return () => {
      watch.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  const [x, y, angle] = poses[mood]
  const hop = mood === 'excited',
    proud = mood === 'proud',
    thinking = mood === 'thoughtful'
  const eye =
    mood === 'sleepy'
      ? 'M49 72Q115 110 184 72V145H49Z'
      : mood === 'confused'
        ? 'M53 79Q100 34 182 51V140H53Z'
        : thinking
          ? 'M50 50Q105 43 179 36V145H50Z'
          : proud
            ? 'M50 14H183V125Q114 83 50 125Z'
            : hop
              ? 'M50 14H183V124Q114 97 50 124Z'
              : 'M55 12H174V139H55Z'
  return (
    <svg
      className={'iris ' + mood + ' ' + className}
      data-mood={mood}
      ref={ref}
      viewBox="0 0 240 224"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={id + 'round'}>
          <ellipse cx="115" cy="78" rx="48" ry="46" />
        </clipPath>
        <clipPath id={id + 'lid'}>
          <path d={eye} />
        </clipPath>
      </defs>
      <g className="iris-body" key={mood}>
        <g fill="var(--iris-deep)">
          <path
            transform={hop ? 'rotate(31 103 175)' : undefined}
            d="M84 163h31l-4 41q-1 8-10 8H80q-15-2-8-14l10-6Z"
          />
          <path
            transform={hop ? 'rotate(-35 138 175)' : undefined}
            d="M122 163h31l3 32q20 7 11 16h-33q-7 0-7-8Z"
          />
          <path d="M151 131q31-6 54 14l-16 5 9 13q-31-6-47-20Z" fill="var(--iris-gold)" />
          <path d="M154 131q21 6 44 32l-34-15Z" fill="#ed861c" />
        </g>
        <Arm mood={mood} left />
        <Arm mood={mood} />
        <path
          fill="var(--iris-blue)"
          d="M87 128Q73 154 77 177C81 196 153 198 158 176Q158 147 145 129Z"
        />
        <path
          d="M87 134Q62 195 132 190q29-2 26-23-9 14-33 14-30 0-26-45Z"
          fill="var(--iris-shade)"
        />
        <path d="M80 129q-4 6 2 12l25 22q6 4 12-2l32-25 1-12Z" fill="#e98a17" />
        <path d="M79 128q5 14 33 29 14-16 38-21l-1-11Z" fill="var(--iris-gold)" />
        <g transform={`rotate(${angle} 120 100) translate(0 ${proud ? -5 : 0})`}>
          <g className="iris-head">
            <path
              fill="var(--iris-blue)"
              d="M117 14Q128 1 147 2Q151 3 140 16C177 21 193 48 191 88C190 124 167 141 118 141C70 141 42 125 43 85C44 40 72 14 117 14Z"
            />
            <path
              fill="var(--iris-shade)"
              d="M44 75q0 55 72 56 65 1 74-56 10 66-71 66-84 0-75-66Z"
            />
            <path
              d="M62 50Q74 28 104 24"
              stroke="var(--iris-lit)"
              strokeWidth="6"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="56" cy="61" r="3.2" fill="var(--iris-lit)" />
            <g className="iris-blink">
              <g clipPath={`url(#${id}round)`}>
                <g clipPath={`url(#${id}lid)`}>
                  <ellipse cx="115" cy="78" rx="48" ry="46" fill="#fffefa" />
                  <path d="M60 91C65 24 164 24 170 91V14H60Z" fill="#e1edff" />
                  <g transform={`translate(${x} ${y})`}>
                    <g className="iris-gaze">
                      <circle cx="115" cy="78" r={hop ? 35 : 32} fill="#101941" />
                      <path d="M91 92q24 20 48-1-23 31-48 1" fill="#3055bd" />
                      <circle cx="126" cy="64" r="10.4" fill="white" />
                      <circle cx="103" cy="88" r="4.8" fill="white" />
                      {hop && (
                        <path
                          fill="#ffe878"
                          d="M105 53Q107 68 119 69Q106 70 105 84Q103 71 91 69Q104 67 105 53Z"
                        />
                      )}
                    </g>
                  </g>
                </g>
                <path d={eye} fill="none" stroke="var(--iris-deep)" strokeWidth="5" />
              </g>
            </g>
            <path
              d="m55 101-3 6m10-5-3 7m111-9-3 6m10-6-3 6"
              fill="none"
              stroke="#8cbfff"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            {mood === 'confused' && (
              <path
                d="M90 48q16-17 36-14"
                stroke="var(--iris-deep)"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
              />
            )}
          </g>
        </g>
        {thinking && (
          <path
            d="M151 176q-18-8-20-28c-2-11 3-13 9-13l2-8q6-12 13-2l-1 9c11-1 14 17 4 20l8 15q1 15-15 7"
            fill="var(--iris-blue)"
            stroke="var(--iris-shade)"
            strokeWidth="3"
          />
        )}
        {proud && (
          <path
            d="m113 146 4 7 8 1-6 6 2 8-8-4-8 4 1-8-6-6 9-1Z"
            stroke="#ba6512"
            strokeWidth="2"
            fill="#ffe872"
          />
        )}
      </g>
      {(hop || proud) && (
        <g className="iris-stars" fill="var(--iris-gold)">
          <path d="M36 23Q39 42 53 43Q39 46 36 63Q32 45 19 43Q33 41 36 23M201 46Q203 64 217 65Q203 67 201 83Q199 68 186 65Q199 63 201 46" />
          <circle cx="208" cy="29" r="5" />
          <circle cx="21" cy="74" r="4" />
        </g>
      )}
      {mood === 'confused' && (
        <path
          d="M192 44q1-10 11-9 12 1 11 11 0 7-11 12l-1 5m-1 10v1"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="6"
          strokeLinecap="round"
        />
      )}
      {thinking && (
        <g fill="var(--accent)">
          <circle cx="201" cy="48" r="3" />
          <circle cx="210" cy="36" r="5" />
          <circle cx="222" cy="20" r="7" />
        </g>
      )}
      {mood === 'sleepy' && (
        <path
          d="M197 59h10l-10 12h10m0-40h17l-17 19h17"
          stroke="var(--accent)"
          strokeWidth="4"
          fill="none"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}
