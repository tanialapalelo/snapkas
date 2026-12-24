import { useState, type FormEvent } from 'react'
import type { Category, Transaction, TransactionType } from '../../lib/api'
import { parseRupiah } from '../../lib/money'
import { newId } from '../../lib/uuid'

type Props = {
  categories: Category[]
  /** Rejects when the save failed, so the form keeps what was typed. */
  onSave: (transaction: Transaction) => Promise<unknown>
}

const field = 'h-11 w-full rounded-lg border border-line bg-surface px-3'

function today(): string {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

export function AddTransactionForm({ categories, onSave }: Props) {
  // One id per entry: a retry or a double tap sends the same one.
  const [id, setId] = useState(newId)
  const [type, setType] = useState<TransactionType>('expense')
  const [amount, setAmount] = useState('')
  const [merchant, setMerchant] = useState('')
  const [date, setDate] = useState(today)
  const [chosenCategory, setCategory] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const options = categories.filter((category) => category.type === type)
  const categoryId = options.some((option) => option.id === chosenCategory)
    ? chosenCategory
    : (options[0]?.id ?? '')

  async function submit(event: FormEvent) {
    event.preventDefault()
    const rupiah = parseRupiah(amount)
    if (rupiah === null) return setError('Type an amount like 25.000')
    setError('')
    setSaving(true)
    try {
      await onSave({ id, type, amount: rupiah, merchant, date, categoryId, source: '' })
      setId(newId())
      setAmount('')
      setMerchant('')
    } catch {
      setError('Not saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <label>
        Type
        <select className={field} value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </label>
      <label>
        Amount
        <input className={field} inputMode="numeric" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label>
        Merchant
        <input className={field} required maxLength={100} value={merchant} onChange={(e) => setMerchant(e.target.value)} />
      </label>
      <label>
        Date
        <input className={field} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label>
        Category
        <select className={field} required value={categoryId} onChange={(e) => setCategory(e.target.value)}>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.emoji} {option.name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <button className="h-13 rounded-full bg-accent font-semibold disabled:opacity-50" disabled={saving || !categoryId}>
        {saving ? 'Saving…' : 'Save'}
      </button>
    </form>
  )
}
