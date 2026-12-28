function DeskLamp() {
  return (
    <svg
      viewBox="0 0 190 158"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
    >
      <path d="M6 145H182M38 151H76M105 151H128" strokeWidth="1" />
      <path d="M110 144q3-11 26-12l-6-17h19l-5 17q23 1 26 12Z" fill="currentColor" />
      <path d="m135 117 27-65-46-29 5-7 51 32-30 72Z" fill="var(--paper)" />
      <path d="m126 31 29 22-26 58M151 75l-4-16 6-2 2 10" strokeWidth="1.4" />
      <circle cx="167" cy="51" r="7" fill="var(--brass)" />
      <circle cx="139" cy="116" r="7" fill="var(--brass)" />
      <g className="shade" transform="rotate(27 95 38)">
        <path d="M87 22V10h16v12" fill="currentColor" />
        <path d="M64 53Q64 18 95 18T126 53Z" fill="var(--brass)" stroke="var(--plate)" />
        <path d="M72 44q2-12 14-19" stroke="var(--linen)" strokeWidth="3" />
        <ellipse cx="95" cy="53" rx="31" ry="5" fill="var(--plate)" />
        <path d="M86 54a9 9 0 0 0 18 0" fill="var(--linen)" stroke="var(--plate)" />
        <path d="M80 66 75 73M95 70v10M110 66l5 7" stroke="var(--accent)" />
      </g>
      <path d="M15 130H95v14H15q-9-7 0-14Z" fill="var(--brass)" stroke="var(--plate)" />
      <path d="M27 130h69l3-12H27q-7 6 0 12Z" fill="var(--paper)" />
      <path d="M33 122h57M34 126h39M20 135h46M20 139h36" stroke="var(--muted)" strokeWidth="1" />
      <path d="M20 116q19-14 41-1 16-14 42-6l-5 8H25Z" fill="var(--paper)" />
      <path d="m60 115-9-12-13-2M75 137v13l6-5 6 5v-13" fill="currentColor" />
    </svg>
  )
}
export function StudioScene() {
  return (
    <div className="still-life" aria-hidden="true">
      <DeskLamp />
    </div>
  )
}
export function Companion({ mood = 'ready' }: { mood?: 'ready' | 'curious' | 'joy' }) {
  return (
    <span className={'companion ' + mood} aria-hidden="true">
      <DeskLamp />
    </span>
  )
}
