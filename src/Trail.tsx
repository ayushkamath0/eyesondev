import { Iris, type Mood } from './Iris'

function Pine({ x, y, h }: { x: number; y: number; h: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${h / 100})`}>
      <path fill="var(--trunk)" d="M-2-50H3L5 0H-4Z" />
      <path
        fill="var(--pine)"
        d="M0-100-16-63-10-65-26-36-18-39-34-13Q-8-4 33-14L17-39 24-36 10-65 16-63Z"
      />
      <path
        fill="var(--needles)"
        d="M0-100 1-66-10-61 1-62 1-37-20-28 1-32 1-9Q-12-8-34-13L-18-39-26-36-10-65-16-63Z"
      />
    </g>
  )
}
function Flower({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 12V0m0 10-6-4" stroke="var(--pine)" strokeWidth="2" />
      <path fill="#fffef6" d="M0-3c3-8 9-2 4 2 8-2 7 7 0 5 4 8-7 7-6 0-8 6-10-5-3-5-6-4 2-9 5-2Z" />
      <circle r="3" fill="#ffc438" />
    </g>
  )
}
// Registration is shared between the landscape and the foreground character at any scale.
export function Trail({ mood = 'curious' }: { mood?: Mood }) {
  return (
    <div className="trail" aria-hidden="true">
      <svg className="land" viewBox="0 0 680 380" fill="none">
        <g className="day-sky">
          <circle cx="572" cy="84" r="64" fill="#fff1b6" />
          <circle cx="572" cy="84" r="48" fill="#ffcf52" />
          <g fill="#fff" opacity=".91">
            <path d="M444 112q-4-9 21-14 7-33 41-23 23-30 47 4 36-5 38 19 48 2 42 14Z" />
            <path d="M72 145q4-14 28-12 4-27 36-22 32-47 65 5 32-9 41 17 32-3 38 12Z" />
            <path d="M251 74q3-11 27-10 9-21 28-14 12-33 46-18 15 8 17 26 35-4 38 16Z" />
          </g>
          <path
            d="M166 52q12-1 17 10 3-11 17-12m-57 25q8-1 11 5 3-7 11-9m284-42q10 1 14 8 2-9 10-10"
            stroke="#477599"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
        <g className="night-sky">
          <path fill="#ffe7a7" d="M593 35a53 53 0 1 0 31 86 50 50 0 0 1-31-86" />
          {Array.from({ length: 33 }, (_, i) => (
            <circle
              key={i}
              cx={150 + ((i * 199) % 523)}
              cy={10 + ((i * 47) % 149)}
              r={1 + (i % 3) * 0.6}
              fill="#ebf5ff"
            />
          ))}
        </g>
        <path d="M92 299 211 174 250 199 327 129 434 218 524 167 655 237V328Z" fill="var(--far)" />
        <path d="m233 273 80-36 74-71 53 51 120-104 26 28 28 10 66 78v83Z" fill="var(--ridge)" />
        <path
          d="M473 188l87-75 26 28 28 10 35 42-44-23-13 9-32-27-25 26 2-19Z"
          fill="var(--snow)"
        />
        <path d="M560 113 539 176 490 227 588 205 598 166Z" fill="var(--snow)" opacity=".28" />
        <path
          d="M28 369Q120 197 240 252 395 310 513 229 629 154 680 172V380H28Z"
          fill="var(--hills)"
        />
        <path d="M73 380q102-80 237-89c168-20 211-75 370-54v143Z" fill="var(--meadow)" />
        <path
          d="M680 250Q518 255 556 285T368 346"
          stroke="var(--path)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <g>
          {[
            [610, 267, 87],
            [655, 278, 156],
            [686, 277, 99],
            [199, 283, 66],
            [156, 289, 44],
            [260, 288, 83],
          ].map(([x, y, h]) => (
            <Pine key={x} x={x} y={y} h={h} />
          ))}
        </g>
        <path d="M0 380q111-85 289-91 170-33 287 7 68 19 140-8v92Z" fill="var(--grass)" />
        <path d="M0 380Q170 316 331 339 459 355 680 298V380Z" fill="var(--hill)" />
        <path d="M122 380Q210 328 380 322q-62 19-96 58Z" fill="var(--path)" />
        <ellipse cx="407" cy="329" rx="119" ry="13" fill="var(--shadow)" />
        <g fill="var(--pine)">
          <path d="M675 380H521q-5-31 28-34-4-38 24-33 23 2 24 23-2-57 37-48 7-26 46-26v118Z" />
          <path d="M0 380q6-36 40-29 4-16 9-16 27-27 46-3 35-13 38 15 24 5 21 33Z" />
        </g>
        <g stroke="var(--needles)" strokeLinecap="round" strokeWidth="4">
          <path d="M89 376q6-42-48-68m61 68q14-63 43-77m427 76q20-32 9-62m49 61q-9-33 41-67" />
        </g>
        <g fill="var(--leaves)">
          <path d="M74 341q-36-3-38-38 36 6 38 38m9 9q-15-21-2-45 16 24 2 45m17 22q-10-36 14-48 4 22-14 48m21-33q-4-29 28-46-2 27-28 46m-13 17q6-20 46-21-10 23-46 21" />
          <path d="M550 380q-14-29-51-33 12 33 51 33m31 0q-34-16-32-50 32 15 32 50m9-12q-4-38 27-58 5 33-27 58m35-5q18-40 54-36-17 34-54 36m18-29q-3-40 31-54-2 42-31 54" />
        </g>
        {[
          [147, 361],
          [179, 323],
          [527, 312],
          [613, 355],
          [86, 340],
          [293, 356],
          [308, 341],
          [664, 357],
        ].map(([x, y]) => (
          <Flower key={x} x={x} y={y} />
        ))}
        <path
          stroke="var(--pine)"
          strokeWidth="3"
          strokeLinecap="round"
          d="m210 310-3-7m9 7 3-9m239 61 1-6m6 8 5-6m-87-3-3-8m-51 22-3-8m-164-53-3-6m395-7 2-7m-8 8-4-7"
        />
        <path
          d="M237 173q2 14 13 16-11 2-13 17-3-15-14-17 11-2 14-16m251-99q1 8 10 10-9 2-10 10-1-8-10-10 9-2 10-10"
          fill="#fff"
        />
      </svg>
      <Iris mood={mood} />
    </div>
  )
}
