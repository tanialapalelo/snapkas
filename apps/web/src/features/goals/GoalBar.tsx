/** Ten blocks, one for each tenth saved. */
export function GoalBar({ share }: { share: number }) {
  return (
    <div role="progressbar" aria-label="Saved" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(share * 100)} className="grid grid-cols-10 gap-[3px]">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={`h-5 rounded-[3px] ${i < Math.round(share * 10) ? 'bg-ink' : 'bg-[var(--bg-raised)]'}`} />
      ))}
    </div>
  )
}
