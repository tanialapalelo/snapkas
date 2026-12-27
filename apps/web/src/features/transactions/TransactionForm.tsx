import { ArrowDownLeft, ArrowUpRight, Check, CircleHelp } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, type Category, type Transaction, type TransactionType } from '../../lib/api'
import { today } from '../../lib/dates'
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
  /** Beside a button that saves several forms, this one steps back. */
  quiet?: boolean
  /** What was typed before this form was last closed. */
  kept?: FormValues
  onEdit?: (values: FormValues) => void
}

/** The fields as typed, which may not be a valid transaction yet. */
export type FormValues = {
  type: TransactionType
  amount: string
  merchant: string
  source: string
  date: string
  category: string
  answered: boolean
}

const directions = [
  { type: 'expense' as TransactionType, label: 'Out', icon: ArrowUpRight },
  { type: 'income' as TransactionType, label: 'In', icon: ArrowDownLeft },
]

const value = 'min-w-0 flex-1 bg-transparent py-2 text-right font-medium'

export function TransactionForm({ categories, onSave, initial, editing, doubtful = [], submitLabel = 'Save', quiet, kept, onEdit }: Props) {
  // One id per entry: a retry or a double tap sends the same one.
  const [id, setId] = useState(() => editing ?? newId())
  const [type, setType] = useState<TransactionType>(kept?.type ?? initial?.type ?? 'expense')
  const [amount, setAmount] = useState(kept?.amount ?? (initial ? formatRupiah(initial.amount) : ''))
  const [merchant, setMerchant] = useState(kept?.merchant ?? initial?.merchant ?? '')
  const [source, setSource] = useState(kept?.source ?? initial?.source ?? '')
  // Empty means today, asked on every render: a page left open overnight moves on.
  const [chosenDate, setDate] = useState(kept?.date ?? initial?.date ?? '')
  const date = chosenDate || today()
  const [chosenCategory, setCategory] = useState(kept?.category ?? initial?.categoryId ?? '')
  const [answered, setAnswered] = useState(kept?.answered ?? false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // "Confirm all" submits forms directly, past a disabled button.
  const busy = useRef(false)

  useEffect(() => {
    onEdit?.({ type, amount, merchant, source, date: chosenDate, category: chosenCategory, answered })
  })

  const options = categories.filter((category) => category.type === type)
  const categoryId = options.some((option) => option.id === chosenCategory) ? chosenCategory : ''
  const income = type === 'income'

  /** Marks a doubtful field and says so to screen readers. */
  const check = (name: string) => ({ 'aria-description': doubtful.includes(name) ? 'Please check this' : undefined })
  const underline = (name: string) => (doubtful.includes(name) ? 'underline decoration-[var(--accent-text)] decoration-dotted decoration-2 underline-offset-4' : '')

  const row = (label: string, control: ReactNode) => (
    <label className="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] text-[13px]">
      <span className="text-muted">{label}</span>
      {control}
    </label>
  )

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    const rupiah = parseRupiah(amount)
    if (rupiah === null) return setError('Type an amount like 25.000')
    if (!categoryId) return setError('Choose a category')
    setError('')
    setSaving(true)
    busy.current = true
    try {
      await onSave({ id, type, amount: rupiah, merchant, date, categoryId, source })
      if (!editing) {
        setId(newId())
        setAmount('')
        setMerchant('')
        setSource('')
        setCategory('')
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
      <input
        aria-label="Amount"
        {...check('amount')}
        className={`amount wide w-full bg-transparent text-2xl font-semibold ${income ? 'text-money-in' : ''} ${underline('amount')}`}
        inputMode="numeric"
        placeholder="Rp 0"
        required
        value={amount}
        onChange={(e) => setAmount(typedRupiah(e.target.value))}
      />
      <div className="segmented w-40 text-xs" role="group" aria-label="Direction" {...check('type')}>
        {directions.map(({ type: option, label, icon: Icon }) => (
          <button key={option} type="button" aria-pressed={type === option} onClick={() => setType(option)}>
            <Icon aria-hidden size={13} />
            {label}
          </button>
        ))}
      </div>
      <div className="grid">
        {row(
          income ? 'From' : 'Place',
          <input className={`${value} ${underline('merchant')}`} {...check('merchant')} required maxLength={100} value={merchant} onChange={(e) => setMerchant(e.target.value)} />,
        )}
        {row('Date', <input className={`${value} ${underline('date')}`} {...check('date')} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />)}
        {row(
          'Category',
          <select className={`${value} ${underline('category')}`} {...check('category')} required value={categoryId} onChange={(e) => setCategory(e.target.value)}>
            <option value="" disabled>
              Choose…
            </option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>,
        )}
        {row(income ? 'Into' : 'Paid with', <input className={value} maxLength={100} placeholder="Cash, GoPay, BCA…" value={source} onChange={(e) => setSource(e.target.value)} />)}
      </div>
      {doubtful.includes('category') && !answered && (
        <fieldset className="rounded-xl bg-[var(--accent-tint)] p-3">
          <legend className="sr-only">Which category?</legend>
          <p className="flex items-center gap-1.5 pb-2 text-[13px] font-medium text-[var(--accent-text)]">
            <CircleHelp aria-hidden size={15} />
            Which category is this?
          </p>
          <div className="flex flex-wrap gap-1.5">
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                className="chip"
                aria-pressed={option.id === categoryId}
                onClick={() => {
                  setCategory(option.id)
                  setAnswered(true)
                }}
              >
                {option.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {doubtful.length > 0 && <p className="text-xs text-muted">Please check: {doubtful.join(', ')}.</p>}
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <button className={quiet ? 'btn' : 'btn btn-primary'} disabled={saving}>
        <Check aria-hidden size={18} />
        {saving ? 'Saving…' : submitLabel}
      </button>
    </form>
  )
}
