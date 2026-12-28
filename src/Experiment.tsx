import { useEffect, useRef, useState, useId } from 'react'
import { concepts } from './curriculum'
import { experiments, model } from './models'
import { Iris } from './Iris'
import { Icon } from './icons'
import './experiment.css'

function Bars({ id, n }: { id: number; n: number }) {
  const { value } = model(id, n)
  const times = [8, 14, n]
  const color = 'var(--accent)'
  return (
    <svg className="model" aria-hidden="true" viewBox="0 0 300 74">
      {id === 0
        ? Array.from({ length: n }, (_, i) => (
            <g key={i}>
              <rect
                x={(i * 300) / n + 2}
                y="15"
                width={300 / n - 4}
                height="42"
                rx="8"
                fill={color}
              />
              <text x={((i + 0.5) * 300) / n} y="41" fill="var(--reverse)">
                {value}s
              </text>
            </g>
          ))
        : id === 1
          ? Array.from({ length: 3 }, (_, i) => (
              <g key={i}>
                <rect
                  x={i * 100 + 2}
                  y="5"
                  width="96"
                  height="64"
                  fill="none"
                  stroke="var(--edge)"
                  strokeDasharray={i >= value ? '4 4' : undefined}
                  rx="9"
                />
                {Array.from({ length: 6 }, (_, j) => (
                  <rect
                    key={j}
                    x={i * 100 + 12 + (j % 3) * 27}
                    y={14 + Math.floor(j / 3) * 26}
                    width="22"
                    height="20"
                    rx="5"
                    fill={i * 6 + j < n ? color : 'var(--line)'}
                  />
                ))}
              </g>
            ))
          : id < 4
            ? times.map((ms, i) => (
                <g key={i}>
                  <rect
                    x="3"
                    y={i * 25 + 3}
                    width={ms * 8}
                    height="18"
                    rx="5"
                    fill={
                      (
                        id === 3
                          ? ms === value
                          : ms === Math.min(...times) || ms === Math.max(...times)
                      )
                        ? color
                        : 'var(--edge)'
                    }
                  />
                  <text textAnchor="start" x={ms * 8 + 10} y={i * 25 + 17}>
                    {ms} ms
                  </text>
                </g>
              ))
            : ['Before', 'After'].map((name, i) => (
                <g key={name}>
                  <text x="4" y={23 + i * 36} textAnchor="start">
                    {name}
                  </text>
                  {Array.from({ length: 5 }, (_, j) => (
                    <g key={j}>
                      <rect
                        x={69 + j * 46}
                        y={4 + i * 36}
                        width="41"
                        height="28"
                        rx="5"
                        fill={j < n ? 'var(--line)' : i ? 'var(--ok)' : color}
                      />
                      <text
                        x={89 + j * 46}
                        y={23 + i * 36}
                        fill={j < n ? 'var(--ink)' : 'var(--reverse)'}
                      >
                        {j < n ? '=' : i ? '+' : '−'}
                      </text>
                    </g>
                  ))}
                </g>
              ))}
    </svg>
  )
}

export function PlayModel({ id }: { id: number }) {
  const demo = experiments[id]
  const [n, change] = useState(demo.start)
  const { value, formula } = model(id, n)
  return (
    <div className="play-model">
      <Bars id={id} n={n} />
      <label>
        {demo.variable} <b>{n}</b>
        <input
          type="range"
          min={demo.min}
          max={demo.max}
          value={n}
          aria-label={demo.variable}
          onChange={(e) => change(+e.target.value)}
        />
      </label>
      <output>
        {formula} ={' '}
        <strong>
          {value} {demo.unit}
        </strong>
      </output>
      <p>{demo.explain}</p>
    </div>
  )
}

export function Experiment({
  id,
  launch,
  cta,
  compact = false,
}: {
  id: number
  launch?: () => void
  cta?: string
  compact?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [shown, display] = useState(false)
  useEffect(() => {
    if (shown) dialog.current?.showModal()
  }, [shown])
  const title = useId()
  const [guess, answer] = useState<number>()
  const demo = experiments[id]
  const solution = model(id, demo.start).value
  const win = guess === solution
  return (
    <>
      <button
        type="button"
        className={compact ? 'try link' : 'bubble'}
        aria-haspopup="dialog"
        onClick={() => {
          answer(undefined)
          display(true)
        }}
      >
        {compact ? 'Try a visual warm-up' : 'Warm up with Iris'} <Icon name="right" size={17} />
      </button>
      {shown && (
        <dialog
          ref={dialog}
          aria-labelledby={title}
          className="experiment"
          onClose={() => display(false)}
        >
          <div className="split">
            <span className="label">Warm-up · {concepts[id].name}</span>
            <button
              type="button"
              className="close-experiment"
              aria-label="Close warm-up"
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </div>
          <div className="prediction">
            <Iris mood={guess === undefined ? 'thoughtful' : win ? 'excited' : 'encouraging'} />
            <h2 id={title}>{demo.prompt}</h2>
          </div>
          <div className="options" role="group" aria-label="Your prediction">
            {demo.choices.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={guess === v}
                aria-disabled={guess !== undefined}
                data-state={
                  guess === undefined
                    ? undefined
                    : v === solution
                      ? 'right'
                      : v === guess
                        ? 'try'
                        : undefined
                }
                onClick={() => {
                  if (guess === undefined) answer(v)
                }}
              >
                {v}
                {guess !== undefined && v === solution ? ' ✓' : ''}
              </button>
            ))}
          </div>
          <p role="status">
            {guess === undefined
              ? 'Make a prediction. This won’t affect your progress.'
              : (win ? 'You got it! ' : 'Let’s break it down. ') +
                'The answer is ' +
                solution +
                ' ' +
                demo.unit +
                '. Move the slider to explore.'}
          </p>
          {guess !== undefined && (
            <>
              <PlayModel id={id} />
              <div className="split">
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    answer(undefined)
                    dialog.current?.querySelector<HTMLButtonElement>('.options button')?.focus()
                  }}
                >
                  Try again
                </button>
                <button
                  type="button"
                  className="action"
                  onClick={() => {
                    dialog.current?.close()
                    launch?.()
                  }}
                >
                  {cta ?? 'Back to the brief'} →
                </button>
              </div>
            </>
          )}
        </dialog>
      )}
    </>
  )
}
