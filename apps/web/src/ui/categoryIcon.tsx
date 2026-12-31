import { ArrowLeftRight } from 'lucide-react'

/** The emoji the user gave a category. Its name stands beside it, so it says nothing to a screen reader. */
export function CategoryIcon({ emoji }: { emoji?: string }) {
  return (
    <span aria-hidden className="leading-none">
      {emoji ?? '📦'}
    </span>
  )
}

/** The square in front of an entry. */
export function Tile({ emoji, moved }: { emoji?: string; moved?: boolean }) {
  return <span className="tile">{moved ? <ArrowLeftRight aria-hidden size={20} /> : <CategoryIcon emoji={emoji} />}</span>
}
