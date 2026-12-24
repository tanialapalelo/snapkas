import { useMutation } from '@tanstack/react-query'
import { useState, type ChangeEvent } from 'react'
import { extractPhoto, type Category, type Transaction } from '../../lib/api'
import { resizeImage } from '../../lib/resizeImage'
import { TransactionForm } from '../transactions/TransactionForm'

type Props = {
  categories: Category[]
  onSave: (transaction: Transaction) => Promise<unknown>
}

export function PhotoReview({ categories, onSave }: Props) {
  const read = useMutation({ mutationFn: async (file: File) => extractPhoto(await resizeImage(file)) })
  // A new card per photo, so nothing of the last one stays in the form.
  const [card, setCard] = useState(0)

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setCard((n) => n + 1)
    read.mutate(file)
  }

  return (
    <section className="grid gap-3">
      <label className="grid h-13 cursor-pointer place-items-center rounded-full border border-line bg-surface font-semibold focus-within:outline-2">
        Add from a photo
        <input type="file" accept="image/*" className="sr-only" disabled={read.isPending} onChange={pick} />
      </label>
      {read.isPending && <p role="status">Reading the photo…</p>}
      {read.isError && (
        <p role="alert" className="text-error">
          Could not read that photo. Try another, or type it in below.
        </p>
      )}
      {read.data && (
        <div className="grid gap-3 rounded-xl bg-surface p-4">
          <h2 className="font-semibold">Check, then confirm</h2>
          <TransactionForm
            key={card}
            categories={categories}
            initial={read.data}
            doubtful={read.data.doubtful}
            submitLabel="Confirm"
            onSave={async (transaction) => {
              await onSave(transaction)
              read.reset()
            }}
          />
          <button type="button" className="text-muted underline" onClick={() => read.reset()}>
            Discard
          </button>
        </div>
      )}
    </section>
  )
}
