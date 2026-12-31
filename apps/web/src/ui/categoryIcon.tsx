/** The emoji the user gave a category. Its name stands beside it, so it says nothing to a screen reader. */
export function CategoryIcon({ emoji, small }: { emoji?: string; small?: boolean }) {
  return (
    <span aria-hidden className={`leading-none ${small ? 'text-sm' : 'text-lg'}`}>
      {emoji ?? '📦'}
    </span>
  )
}
