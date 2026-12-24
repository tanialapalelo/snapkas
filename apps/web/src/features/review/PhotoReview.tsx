import type { ChangeEvent } from 'react'
import type { Category, Transaction } from '../../lib/api'
import { TransactionForm } from '../transactions/TransactionForm'
import { usePhotoQueue } from './usePhotoQueue'

type Props = {
  categories: Category[]
  onSave: (transaction: Transaction) => Promise<unknown>
}

export function PhotoReview({ categories, onSave }: Props) {
  const { cards, add, remove } = usePhotoQueue()

  function pick(event: ChangeEvent<HTMLInputElement>) {
    add(event.target.files ?? [])
    event.target.value = ''
  }

  return (
    <section className="grid gap-3">
      <label className="grid h-13 cursor-pointer place-items-center rounded-full border border-line bg-surface font-semibold focus-within:outline-2">
        Add from photos
        <input type="file" accept="image/*" multiple className="sr-only" onChange={pick} />
      </label>
      <p className="text-center text-xs text-muted">You can also drop or paste screenshots.</p>
      {cards.map((card) => (
        <article key={card.id} aria-label={card.name} className="grid gap-3 rounded-xl bg-surface p-4">
          <h2 className="truncate font-semibold">{card.name}</h2>
          {card.status === 'reading' && <p role="status">Reading the photo…</p>}
          {card.status === 'failed' && (
            <p role="alert" className="text-error">
              Could not read this photo. Type it in instead.
            </p>
          )}
          {card.status !== 'reading' && (
            <TransactionForm
              categories={categories}
              initial={card.status === 'ready' ? card.draft : undefined}
              doubtful={card.status === 'ready' ? card.draft.doubtful : undefined}
              submitLabel="Confirm"
              onSave={async (transaction) => {
                await onSave(transaction)
                remove(card.id)
              }}
            />
          )}
          <button type="button" className="text-muted underline" onClick={() => remove(card.id)}>
            Discard
          </button>
        </article>
      ))}
    </section>
  )
}
