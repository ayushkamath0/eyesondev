import { useId } from 'react'
type Mood = 'ready' | 'joy' | 'curious'
// Pip's shade pivots around the brass pin. The small companion uses the same drawing as the desk.
function Pip({ mood }: { mood: Mood }) {
  return (
    <g stroke="#312440" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M229 249L282 170 209 100" fill="none" strokeWidth="16" />
      <path d="M229 249L282 170 209 100" fill="none" stroke="#9664d0" strokeWidth="10" />
      <path d="M230 245L280 169 211 102" fill="none" stroke="#e3c5ff" strokeWidth="3" />
      <circle cx="282" cy="170" r="14" fill="#b18bf0" />
      <circle cx="282" cy="170" r="6" fill="#ffbe66" />
      <path
        d="M174 262Q177 237 221 237H246Q280 239 285 260L284 268Q236 279 175 269Z"
        fill="#ee8a49"
      />
      <path d="M174 261Q178 236 226 236Q274 235 285 260Q237 271 174 261" fill="#ffc567" />
      <path d="M188 254Q192 248 201 246" stroke="#fff2bc" strokeWidth="5" />
      <path d="M214 236v-12q3-6 25-3v16q-6 6-25-1" fill="#9774de" />
      <path d="M253 247v-5q1-5 11-2v6q-4 4-11 1" fill="#65b5a3" strokeWidth="2" />
      <g className={'shade ' + mood}>
        <g transform="rotate(-16 174 113)">
          <rect x="148" y="34" width="40" height="32" rx="9" fill="#ed8943" />
          <path d="M155 39h18" stroke="#ffdb8a" strokeWidth="4" />
          <path d="M140 54Q168 42 196 55Q213 64 230 127H105Q121 64 140 54" fill="#ffbc50" />
          <path d="M186 52Q207 58 228 126H210Q208 76 186 52" fill="#f79043" stroke="none" />
          <path
            d="M127 87Q131 74 140 67M124 97l-1 3"
            fill="none"
            stroke="#fff1b0"
            strokeWidth="6"
          />
          <path
            d="M102 126Q158 112 231 124Q240 126 237 141Q169 161 99 141Q94 132 102 126"
            fill="#ffce6a"
          />
          <ellipse cx="168" cy="141" rx="69" ry="13" fill="#ffe5a2" />
          <path d="M142 140Q166 133 193 140Q192 164 168 165Q146 165 142 140" fill="#fff8cd" />
          <g stroke="#38203d" strokeWidth="4" fill="none">
            {mood === 'joy' ? (
              <path d="M136 94q5-12 11 0m29 0q5-12 11 0" />
            ) : (
              <g className="blink">
                <path d="M142 86v9m39-9v9" strokeWidth="6" />
              </g>
            )}
            {mood === 'curious' ? (
              <path d="M156 103q4-5 10 0m9-27l10-3" />
            ) : (
              <path d="M154 98q7 12 15 0" strokeWidth="3.5" />
            )}
          </g>
          <g fill="#f78661" stroke="none">
            <ellipse cx="134" cy="103" rx="8" ry="4" />
            <ellipse cx="190" cy="103" rx="8" ry="4" />
          </g>
        </g>
      </g>
    </g>
  )
}
export function Companion({ mood = 'ready' }: { mood?: Mood }) {
  return (
    <svg className="companion" viewBox="64 3 255 292" aria-hidden="true">
      <Pip mood={mood} />
    </svg>
  )
}
export function StudioScene() {
  const id = useId()
  return (
    <svg
      className="still-life"
      aria-hidden="true"
      viewBox="0 0 480 350"
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <linearGradient id={id + 'sky'} x2="0" y2="1">
          <stop stopColor="var(--sky)" />
          <stop offset="1" stopColor="var(--horizon)" />
        </linearGradient>
        <linearGradient id={id + 'glow'} x2=".38" y2="1">
          <stop stopColor="#fff8b8" stopOpacity=".95" />
          <stop offset="1" stopColor="#ffd366" stopOpacity=".12" />
        </linearGradient>
        <linearGradient id={id + 'wood'}>
          <stop stopColor="var(--wood)" stopOpacity="0" />
          <stop offset=".26" stopColor="var(--wood)" />
        </linearGradient>
        <clipPath id={id + 'view'}>
          <path d="M250 235V89a102 102 0 0 1 204 0v146Z" />
        </clipPath>
      </defs>
      <g strokeLinejoin="round" strokeLinecap="round">
        <g clipPath={'url(#' + id + 'view)'}>
          <rect y="-15" width="480" height="265" fill={'url(#' + id + 'sky)'} />
          <circle cx="395" cy="73" r="34" fill="#ffebbc" opacity=".32" />
          <circle cx="395" cy="73" r="24" fill="#fff7cf" />
          <path d="M250 188L280 177Q353 96 421 142L472 158V260H250" fill="var(--hills)" />
          <path d="M245 182L283 148 321 166 371 155 409 167 460 135V252H245" fill="var(--far)" />
          <g fill="var(--city)">
            <path d="M258 245V160h22v-25h25v48h22v-27h28v48h17v-19h32v-44h30v10h29v93Z" />
            <path d="M407 144v-9h9v-12h4v12h10v9Z" />
          </g>
          {[283, 293, 333, 344, 409, 420, 440].map((x, i) => (
            <path
              key={x}
              d={`M${x} ${i < 2 ? 146 : i < 4 ? 166 : 157}v5m0 10v5m0 10v5`}
              stroke="#ffe4a6"
              opacity={i % 3 === 0 ? 1 : 0.42}
              strokeWidth="5"
            />
          ))}
          <g stroke="var(--trim)" strokeWidth="6">
            <path d="M352 0V245M250 111H465" />
          </g>
          <g fill="#fff8d9">
            <path d="M275 80q6-19 19-10q15-31 38 9Z" />
            <path d="M386 103q7-11 14-5q11-20 26 5Z" />
          </g>
        </g>
        <path
          d="M250 235V89a102 102 0 0 1 204 0v146Z"
          fill="none"
          stroke="var(--trim)"
          strokeWidth="9"
        />
        <path d="M243 232h219" stroke="var(--trim)" strokeWidth="15" />
        <path d="M0 247L480 234V350H0Z" fill={'url(#' + id + 'wood)'} />
        <path
          d="M80 245L480 234M324 321l145-6M380 333l48-2M35 338l88-4M308 294l155-6"
          stroke="var(--drawing)"
          opacity=".36"
          strokeWidth="2"
        />
        <g stroke="#392643" strokeWidth="2.7">
          <ellipse cx="344" cy="277" rx="124" ry="14" fill="#452c5d" opacity=".21" stroke="none" />
          <path d="M311 252l96-6 28 9v20l-103 7-27-11v-17Z" fill="#7357ad" />
          <path d="M333 264l99-7v14l-99 7Z" fill="#f4d6ad" />
          <path d="M298 231l87-5 40 8-95 11-32-6Z" fill="#b6ca71" />
          <path d="M298 231v18l32 12 95-7v-20l-95 8Z" fill="#8dba88" />
          <path d="M331 245l91-8v13l-91 8Z" fill="#fff2d4" />
          <path d="M398 241v22l9-5 5 4v-23" fill="#ef7048" />
          <path
            d="M376 208Q367 171 349 156M377 213Q382 170 405 155M378 210Q402 192 423 192"
            fill="none"
          />
          <path
            d="M367 185Q337 189 331 150Q370 153 367 185M381 183Q372 151 412 142Q417 173 381 183M395 198Q411 173 438 191Q425 215 395 198M375 176Q346 143 372 124Q389 134 375 176"
            fill="#61977e"
          />
          <path d="M348 198h55l-8 33q-16 7-39 1Z" fill="#d56b45" />
          <rect x="344" y="193" width="62" height="12" rx="4" fill="#ffa56c" />
          <path d="M360 210l3 15" stroke="#ffd399" strokeWidth="4" />
          <path d="M76 281l116-12 64 27-119 22-61-24Z" fill="#8061ba" />
          <path d="M76 278l116-12 64 28-119 19-61-24Z" fill="#ffe3bc" />
          <path
            d="M76 276Q120 261 161 274Q174 260 206 262L261 287Q229 287 210 301Q160 294 138 308Z"
            fill="#fff9e3"
          />
          <path
            d="M161 274l49 27m-81-23 20-1m-11 8 24-2m-11 10 20-3m18-15 18-4m-9 9 18-3"
            fill="none"
            strokeWidth="1.8"
            stroke="#ac83a1"
          />
          <path d="M57 292l59 26-3 7-59-26-7-8Z" fill="#ff9548" />
          <path d="M57 293l-3 6-7-8Z" fill="#f9e4af" />
        </g>
        <path d="M125 169L193 149 213 303Q134 329 32 286Z" fill={'url(#' + id + 'glow)'} />
        <g transform="translate(9 27)">
          <Pip mood="ready" />
        </g>
        <g stroke="#35233e" strokeWidth="3">
          <ellipse cx="338" cy="313" rx="56" ry="9" opacity=".24" fill="#503069" stroke="none" />
          <path d="M357 265q38-18 23 16-5 10-23 9" fill="none" strokeWidth="14" />
          <path d="M357 265q38-18 23 16-5 10-23 9" stroke="#ff9961" fill="none" strokeWidth="8" />
          <path d="M299 255q0 52 14 54 23 7 41-1 10-7 9-52" fill="#f79064" />
          <ellipse cx="331" cy="255" rx="32" ry="8" fill="#fff1cb" />
          <ellipse cx="331" cy="257" rx="25" ry="4" fill="#744040" strokeWidth="1" />
          <path d="M309 270l3 17" stroke="#ffd396" strokeWidth="4" />
          <path d="M335 294q-22-13-11-18 6-2 10 4 4-8 10-4 8 6-9 18" stroke="none" fill="#fff4cb" />
          <g className="steam" fill="none" stroke="#fff9e9" strokeWidth="4">
            <path d="M326 238q-15-12-3-24t-2-21M338 239q-7-10 1-19" />
          </g>
        </g>
        <g fill="#ffbd55" stroke="#7f4d42" strokeWidth="1.5">
          {[
            [80, 100],
            [236, 50],
            [96, 205],
            [60, 153],
            [203, 237],
          ].map(([x, y], i) => (
            <path
              key={x}
              transform={`translate(${x} ${y}) scale(${i % 2 ? 0.62 : 1})`}
              d="M0-12Q1-1 9 0Q1 1 0 12Q-1 1-9 0Q-1-1 0-12"
            />
          ))}
        </g>
      </g>
    </svg>
  )
}
