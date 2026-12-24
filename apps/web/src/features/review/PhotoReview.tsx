import type { ChangeEvent } from 'react'
import { Link } from 'react-router'
import type { Category, Transaction } from '../../lib/api'
import { dayLabel } from '../../lib/month'
import { TransactionForm } from '../transactions/TransactionForm'
import { useDropAndPaste, usePhotoQueue } from './usePhotoQueue'

type Props = {
  categories: Category[]
  onSave: (transaction: Transaction) => Promise<unknown>
}

const picker =
  'grid h-13 cursor-pointer place-items-center rounded-full border border-line bg-surface font-semibold focus-within:outline-2'

export function PhotoReview({ categories, onSave }: Props) {
  const { cards, add, retry, remove, saved, confirmed } = usePhotoQueue()
  useDropAndPaste(add)

  function pick(event: ChangeEvent<HTMLInputElement>) {
    add(event.target.files ?? [])
    event.target.value = ''
  }

  return (
    <section className="grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        <label className={picker}>
          Take a photo
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} />
        </label>
        <label className={picker}>
          Add from photos
          <input type="file" accept="image/*" multiple className="sr-only" onChange={pick} />
        </label>
      </div>
      <p className="text-center text-xs text-muted">You can also drop or paste screenshots.</p>
      {saved && (
        <p role="status" className="text-center">
          Saved {saved.merchant}, {dayLabel(saved.date)}.{' '}
          <Link className="underline" to={`/me/transactions?month=${saved.date.slice(0, 7)}`}>
            See it
          </Link>
        </p>
      )}
      {cards.map((card) => (
        <article key={card.id} aria-label={card.name} className="grid gap-3 rounded-xl bg-surface p-4">
          <h2 className="truncate font-semibold">{card.name}</h2>
          {card.status === 'reading' && <p role="status">Reading the photo…</p>}
          {card.status === 'failed' && (
            <>
              <p role="alert" className="text-error">
                Could not read this photo: {card.reason}. Try again, or type it in.
              </p>
              <button type="button" className="min-h-11 underline" onClick={() => retry(card.id)}>
                Try again
              </button>
            </>
          )}
          {card.status !== 'reading' && (
            <TransactionForm
              categories={categories}
              initial={card.status === 'ready' ? card.draft : undefined}
              doubtful={card.status === 'ready' ? card.draft.doubtful : undefined}
              submitLabel="Confirm"
              onSave={async (transaction) => {
                await onSave(transaction)
                confirmed(card.id, transaction)
              }}
            />
          )}
          <button type="button" className="mt-2 min-h-11 text-muted underline" onClick={() => remove(card.id)}>
            Discard
          </button>
        </article>
      ))}
    </section>
  )
}
