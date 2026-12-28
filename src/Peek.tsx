import { useId, useState } from 'react'
import { Icon } from './icons'
import { Experiment } from './Experiment'
import { journeys } from './lessons'
import type { Story } from './rank'

// Context stays attached to the story. Only the three source-linked lessons get a practice link.
export function Peek({ story, title }: { story: Story; title: string }) {
  const [open, toggle] = useState(false)
  const id = useId()
  const lesson = journeys.findIndex((j) => j.url === story.url)
  const text = story.impact || story.project?.pitch || story.summary
  if (!text) return null
  const caption = open
    ? 'Close context'
    : story.impact
      ? 'Why it matters'
      : story.project
        ? 'What to build'
        : 'In brief'
  return (
    <>
      <button
        className="peek"
        aria-expanded={open}
        aria-controls={id}
        aria-label={caption + ' · ' + title}
        onClick={() => toggle(!open)}
      >
        {caption}
        <span className="peek-icon" aria-hidden="true">
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2"
          >
            <path d="M2 8h12" />
            {!open && <path d="M8 2v12" />}
          </svg>
        </span>
      </button>
      <div className="peek-copy" id={id} hidden={!open}>
        <b>
          <Icon name="book" size={16} />{' '}
          {story.impact ? 'Why it matters' : story.project ? 'What to build' : 'In brief'}
        </b>
        <p>{text}</p>
        {lesson >= 0 && <Experiment id={lesson * 2 + 1} compact />}
      </div>
    </>
  )
}
