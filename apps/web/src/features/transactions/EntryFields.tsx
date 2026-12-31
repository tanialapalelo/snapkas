import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CircleHelp } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Category, TransactionType } from '../../lib/api'
import { today } from '../../lib/dates'
import { typedRupiah } from '../../lib/money'
import type { EntryValues } from './entry'

type Props = {
  categories: Category[]
  values: EntryValues
  onChange: (values: EntryValues) => void
  /** Field names the reader was not sure about. */
  doubtful?: string[]
  /** What the date is called. */
  dateLabel?: string
}

const directions: { type: TransactionType; label: string; icon: typeof ArrowUpRight }[] = [
  { type: 'expense', label: 'Out', icon: ArrowUpRight },
  { type: 'income', label: 'In', icon: ArrowDownLeft },
  { type: 'moved', label: 'Moved', icon: ArrowLeftRight },
]

/** What the two names of an entry are called, by its direction. */
const names: Record<TransactionType, { merchant: string; source: string }> = {
  expense: { merchant: 'Place', source: 'Paid with' },
  income: { merchant: 'From', source: 'Into' },
  moved: { merchant: 'What', source: 'Seen in' },
}

const field = 'min-w-0 flex-1 bg-transparent py-2 text-right font-medium'

/** The fields of one entry. Whoever shows them keeps the values. */
export function EntryFields({ categories, values, onChange, doubtful = [], dateLabel = 'Date' }: Props) {
  const set = (change: Partial<EntryValues>) => onChange({ ...values, ...change })
  const options = categories.filter((category) => category.type === values.type)
  const known = options.some((option) => option.id === values.category)
  const asksCategory = values.type !== 'moved' && doubtful.includes('category') && !values.answered

  /** Marks a doubtful field and says so to screen readers. */
  const check = (name: string) => ({ 'aria-description': doubtful.includes(name) ? 'Please check this' : undefined })
  const underline = (name: string) => (doubtful.includes(name) ? 'underline decoration-[var(--accent-text)] decoration-dotted decoration-2 underline-offset-4' : '')

  const row = (label: string, control: ReactNode) => (
    <label className="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] text-[13px]">
      <span className="text-muted">{label}</span>
      {control}
    </label>
  )

  return (
    <>
      <input
        aria-label="Amount"
        {...check('amount')}
        className={`amount wide w-full bg-transparent text-2xl font-semibold ${values.type === 'income' ? 'text-money-in' : ''} ${underline('amount')}`}
        inputMode="numeric"
        placeholder="Rp 0"
        required
        value={values.amount}
        onChange={(e) => set({ amount: typedRupiah(e.target.value) })}
      />
      <div className="segmented max-w-64 text-xs" role="group" aria-label="Direction" {...check('type')}>
        {directions.map(({ type, label, icon: Icon }) => (
          <button key={type} type="button" aria-pressed={values.type === type} onClick={() => set({ type })}>
            <Icon aria-hidden size={13} />
            {label}
          </button>
        ))}
      </div>
      {values.type === 'moved' && <p className="text-xs text-muted">Money between your own accounts. It counts as neither spent nor income.</p>}
      <div className="grid">
        {row(
          names[values.type].merchant,
          <input className={`${field} ${underline('merchant')}`} {...check('merchant')} required maxLength={100} value={values.merchant} onChange={(e) => set({ merchant: e.target.value })} />,
        )}
        {row(dateLabel, <input className={`${field} ${underline('date')}`} {...check('date')} type="date" required value={values.date || today()} onChange={(e) => set({ date: e.target.value })} />)}
        {values.type !== 'moved' &&
          row(
            'Category',
            <select className={`${field} ${underline('category')}`} {...check('category')} required value={known ? values.category : ''} onChange={(e) => set({ category: e.target.value, answered: true })}>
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
        {row(
          names[values.type].source,
          <input className={field} maxLength={100} placeholder="Cash, GoPay, BCA…" value={values.source} onChange={(e) => set({ source: e.target.value })} />,
        )}
      </div>
      {asksCategory && (
        <fieldset className="rounded-xl bg-[var(--accent-tint)] p-3">
          <legend className="sr-only">Which category?</legend>
          <p className="flex items-center gap-1.5 pb-2 text-[13px] font-medium text-[var(--accent-text)]">
            <CircleHelp aria-hidden size={15} />
            Which category is this?
          </p>
          <CategoryChips options={options} chosen={values.category} onChoose={(category) => set({ category, answered: true })} />
        </fieldset>
      )}
    </>
  )
}

export function CategoryChips({ options, chosen, onChoose }: { options: Category[]; chosen: string; onChoose: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button key={option.id} type="button" className="chip" aria-pressed={option.id === chosen} onClick={() => onChoose(option.id)}>
          {option.name}
        </button>
      ))}
    </div>
  )
}
