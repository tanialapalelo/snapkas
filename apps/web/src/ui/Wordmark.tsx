export function Wordmark() {
  return (
    <p className="wide flex items-center gap-2 text-lg font-semibold">
      <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
        <path d="M8 12h8" stroke="var(--accent-pressed)" strokeWidth="2.5" />
      </svg>
      Snapkas
    </p>
  )
}
