import { useState, type FormEvent } from 'react'
import { ApiError, type Category } from '../../lib/api'
import { formatRupiah, parseRupiah, typedRupiah } from '../../lib/money'
import { newId } from '../../lib/uuid'
import { Sheet } from '../../ui/Sheet'
import { useCategoryChanges } from './useCategoryChanges'

const ideas = ['🍜', '🛒', '🛵', '🏠', '💡', '💊', '🎬', '🎁', '👶', '🐈', '✈️', '📚']

type Props = {
  category?: Category
  type: Category['type']
  categories: Category[]
  onClose: () => void
}

/** Makes a category, or changes, merges or deletes one. */
export function CategoryForm({ category, type, categories, onClose }: Props) {
  const [id] = useState(() => category?.id ?? newId())
  const [name, setName] = useState(category?.name ?? '')
  const [emoji, setEmoji] = useState(category?.emoji ?? '')
  const [limit, setLimit] = useState(category?.limit ? formatRupiah(category.limit) : '')
  const [into, setInto] = useState('')
  const [error, setError] = useState('')
  const { save, merge, remove } = useCategoryChanges()
  const busy = save.isPending || merge.isPending || remove.isPending
  const others = categories.filter((c) => c.type === type && c.id !== id)

  async function run(send: () => Promise<unknown>) {
    if (busy) return
    setError('')
    try {
      await send()
      onClose()
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status < 500 ? failure.message.replace(/^invalid category: /, '') : 'Not saved. Try again.')
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const most = limit ? parseRupiah(limit) : 0
    if (most === null) return setError('Type a limit like 1.500.000, or leave it empty.')
    if (!emoji) return setError('Pick an emoji.')
    void run(() => save.mutateAsync({ id, name, type, emoji, limit: most }))
  }

  return (
    <Sheet title={category ? `Change ${category.name}` : `New ${type === 'income' ? 'income' : 'spending'} category`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3">
        <div className="grid grid-cols-[minmax(0,1fr)_4.5rem] gap-2">
          <label className="grid gap-1 text-[13px]">
            Name
            <input className="input" required maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="grid gap-1 text-[13px]">
            Emoji
            <input className="input text-center" maxLength={12} value={emoji} onChange={(event) => setEmoji(event.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Emoji ideas">
          {ideas.map((idea) => (
            <button key={idea} type="button" className="chip px-2.5! text-base" aria-pressed={emoji === idea} onClick={() => setEmoji(idea)}>
              {idea}
            </button>
          ))}
        </div>
        {type === 'expense' && (
          <label className="grid gap-1 text-[13px]">
            Limit for a month (optional)
            <input className="input amount" inputMode="numeric" placeholder="No limit" value={limit} onChange={(event) => setLimit(typedRupiah(event.target.value))} />
            <span className="text-xs text-muted">The Report shows how much of it is used. Snapkas never warns you.</span>
          </label>
        )}
        {error && (
          <p role="alert" className="text-error text-sm">
            {error}
          </p>
        )}
        <button className="btn btn-primary" disabled={busy}>
          Save
        </button>
      </form>
      {category && others.length > 0 && (
        <section aria-label="Merge or delete" className="mt-5 grid gap-2 border-t border-[var(--border-hairline)] pt-4 text-[13px]">
          <label className="grid gap-1">
            Put everything of {category.name} into
            <select className="input" value={into} onChange={(event) => setInto(event.target.value)}>
              <option value="">Choose…</option>
              {others.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" disabled={busy || !into} onClick={() => void run(() => merge.mutateAsync({ from: category.id, into }))}>
              Merge
            </button>
            {!category.inUse && (
              <button type="button" className="btn text-error" disabled={busy} onClick={() => void run(() => remove.mutateAsync(category.id))}>
                Delete
              </button>
            )}
          </div>
          <p className="text-muted">
            {category.inUse
              ? `${category.name} has entries, so it can only be merged. This cannot be undone.`
              : 'Nothing uses it, so it can be deleted.'}
          </p>
        </section>
      )}
    </Sheet>
  )
}
