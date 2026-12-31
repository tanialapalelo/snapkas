import { Check } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { ApiError, type Category, type Transaction } from '../../lib/api'
import { complete, valuesOf } from './entry'
import { EntryFields } from './EntryFields'

type Props = {
  categories: Category[]
  /** Rejects when the save failed, so the form keeps what was typed. */
  onSave: (transaction: Transaction) => Promise<unknown>
  editing: Transaction
}

/** Changes one saved entry. */
export function TransactionForm({ categories, onSave, editing }: Props) {
  const [values, setValues] = useState(() => valuesOf(editing))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    const result = complete(editing.id, values, categories)
    if ('missing' in result) return setError(result.missing)
    setError('')
    setSaving(true)
    busy.current = true
    try {
      await onSave(result.entry)
    } catch (failure) {
      // The API says why it refused; other failures are worth another try.
      setError(failure instanceof ApiError && failure.status < 500 ? `Not saved: ${failure.message}` : 'Not saved. Try again.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid min-w-0 content-start gap-2">
      <EntryFields categories={categories} values={values} onChange={setValues} />
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <button className="btn btn-primary" disabled={saving}>
        <Check aria-hidden size={18} />
        {saving ? 'Saving…' : 'Save changes'}
      </button>
    </form>
  )
}
