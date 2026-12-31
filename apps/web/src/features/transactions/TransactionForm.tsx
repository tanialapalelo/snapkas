import { Check } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { ApiError, type Category, type Transaction } from '../../lib/api'
import { newId } from '../../lib/uuid'
import { complete, emptyEntry, valuesOf } from './entry'
import { EntryFields } from './EntryFields'

type Props = {
  categories: Category[]
  /** Rejects when the save failed, so the form keeps what was typed. */
  onSave: (transaction: Transaction) => Promise<unknown>
  /** The row being edited. A new entry makes its own id. */
  editing?: Transaction
  submitLabel?: string
}

/** One entry with a button of its own: typing it by hand, or changing a saved one. */
export function TransactionForm({ categories, onSave, editing, submitLabel = 'Save' }: Props) {
  // One id per entry: a retry or a double tap sends the same one.
  const [id, setId] = useState(() => editing?.id ?? newId())
  const [values, setValues] = useState(() => (editing ? valuesOf(editing) : emptyEntry))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    const result = complete(id, values, categories)
    if ('missing' in result) return setError(result.missing)
    setError('')
    setSaving(true)
    busy.current = true
    try {
      await onSave(result.entry)
      if (!editing) {
        setId(newId())
        // Several entries by hand are often of the same day and direction.
        setValues({ ...emptyEntry, type: values.type, date: values.date })
      }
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
        {saving ? 'Saving…' : submitLabel}
      </button>
    </form>
  )
}
