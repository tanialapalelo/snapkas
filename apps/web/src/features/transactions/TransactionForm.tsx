import { useState, type FormEvent } from 'react'
import { ApiError, type Category, type Transaction, type TransactionType } from '../../lib/api'
import { formatRupiah, parseRupiah, typedRupiah } from '../../lib/money'
import { newId } from '../../lib/uuid'

type Props = {
  categories: Category[]
  /** Rejects when the save failed, so the form keeps what was typed. */
  onSave: (transaction: Transaction) => Promise<unknown>
  /** What a photo said, to check before saving. */
  initial?: Omit<Transaction, 'id'>
  /** The id of the row being edited. A new entry makes its own. */
  editing?: string
  /** Field names the reader was not sure about. */
  doubtful?: string[]
  submitLabel?: string
}

const field = 'h-11 w-full rounded-lg px-3'
const sure = `${field} border border-line bg-surface`
const unsureStyle = `${field} border-2 border-accent bg-accent/20`

function today(): string {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

export function TransactionForm({ categories, onSave, initial, editing, doubtful = [], submitLabel = 'Save' }: Props) {
  // One id per entry: a retry or a double tap sends the same one.
  const [id, setId] = useState(() => editing ?? newId())
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense')
  const [amount, setAmount] = useState(initial ? formatRupiah(initial.amount) : '')
  const [merchant, setMerchant] = useState(initial?.merchant ?? '')
  // Empty means today, asked on every render: a page left open overnight moves on.
  const [chosenDate, setDate] = useState(initial?.date ?? '')
  const date = chosenDate || today()
  const [chosenCategory, setCategory] = useState(initial?.categoryId ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const options = categories.filter((category) => category.type === type)
  const categoryId = options.some((option) => option.id === chosenCategory)
    ? chosenCategory
    : (options[0]?.id ?? '')

  /** Highlights a doubtful field and says so to screen readers. */
  function check(name: string) {
    const unsure = doubtful.includes(name)
    return {
      className: unsure ? unsureStyle : sure,
      'aria-description': unsure ? 'Please check this' : undefined,
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const rupiah = parseRupiah(amount)
    if (rupiah === null) return setError('Type an amount like 25.000')
    setError('')
    setSaving(true)
    try {
      await onSave({ id, type, amount: rupiah, merchant, date, categoryId, source: initial?.source ?? '' })
      if (!editing) {
        setId(newId())
        setAmount('')
        setMerchant('')
      }
    } catch (failure) {
      // The API says why it refused; other failures are worth another try.
      setError(failure instanceof ApiError && failure.status < 500 ? `Not saved: ${failure.message}` : 'Not saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <label>
        Type
        <select {...check('type')} value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </label>
      <label>
        Amount
        <input {...check('amount')} inputMode="numeric" required value={amount} onChange={(e) => setAmount(typedRupiah(e.target.value))} />
      </label>
      <label>
        Merchant
        <input {...check('merchant')} required maxLength={100} value={merchant} onChange={(e) => setMerchant(e.target.value)} />
      </label>
      <label>
        Date
        <input {...check('date')} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label>
        Category
        <select {...check('category')} required value={categoryId} onChange={(e) => setCategory(e.target.value)}>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.emoji} {option.name}
            </option>
          ))}
        </select>
      </label>
      {doubtful.length > 0 && <p className="text-muted">Please check: {doubtful.join(', ')}.</p>}
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <button className="h-13 rounded-full bg-accent font-semibold disabled:opacity-50" disabled={saving || !categoryId}>
        {saving ? 'Saving…' : submitLabel}
      </button>
    </form>
  )
}
