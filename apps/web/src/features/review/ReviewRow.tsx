import { ArrowLeftRight, CircleHelp } from 'lucide-react'
import { useId, useState } from 'react'
import type { Category, Transaction } from '../../lib/api'
import { relativeDay, today } from '../../lib/dates'
import { CategoryChips, EntryFields } from '../transactions/EntryFields'
import type { Planned } from './plan'
import type { Row } from './usePhotoQueue'

type Props = {
  planned: Planned
  categories: Category[]
  onChange: (change: Partial<Omit<Row, 'id'>>) => void
  /** Shows the fields at once, for a photo with one row that needs a look. */
  startOpen?: boolean
}

const fieldNames: Record<string, string> = { type: 'direction', amount: 'amount', merchant: 'place', date: 'date', source: 'wallet' }

/** One side of "Maybe the same?". */
function Side({ title, entry }: { title: string; entry: Pick<Transaction, 'merchant' | 'date' | 'source'> }) {
  return (
    <div className="min-w-0 rounded-lg bg-surface p-2">
      <p className="text-xs text-muted">{title}</p>
      <p className="truncate font-medium">{entry.merchant || 'No place'}</p>
      <p className="truncate text-xs text-[var(--text-secondary)]">{[relativeDay(entry.date), entry.source].filter(Boolean).join(' · ')}</p>
    </div>
  )
}

/** One payment of a picture: a line to read, and its fields after a tap. */
export function ReviewRow({ planned, categories, onChange, startOpen = false }: Props) {
  const [open, setOpen] = useState(startOpen)
  const panel = useId()
  const { row, match, state } = planned
  const { values, doubtful } = row
  const moved = values.type === 'moved'
  const category = categories.find((c) => c.id === values.category && c.type === values.type)
  const options = categories.filter((c) => c.type === values.type)
  const asksCategory = !moved && !values.answered && (!category || doubtful.includes('category'))
  const unsure = doubtful.filter((name) => name in fieldNames).map((name) => fieldNames[name])
  const asksMatch = !!match && !match.same && !row.choice

  return (
    <li className="grid min-w-0 gap-2 py-2.5">
      <button type="button" className="flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-3 text-left" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{values.merchant || 'No place yet'}</span>
          <span className="block truncate text-xs text-muted">
            {[relativeDay(values.date || today()), moved ? 'Only moved' : (category?.name ?? 'No category')].join(' · ')}
          </span>
        </span>
        <span className={`amount flex items-center gap-1 text-sm font-medium ${values.type === 'income' ? 'text-money-in' : moved ? 'text-muted' : ''}`}>
          {moved && <ArrowLeftRight aria-label="Moved" size={14} />}
          {values.type === 'income' ? '+' : moved ? '' : '−'}
          {values.amount || 'Rp 0'}
        </span>
      </button>

      {!open && unsure.length > 0 && <p className="text-xs text-[var(--accent-text)]">Please check the {unsure.join(' and the ')}.</p>}
      {!open && state === 'missing' && category && <p className="text-xs text-[var(--accent-text)]">{planned.missing}.</p>}

      {!open && asksCategory && (
        <div role="group" aria-label={`Category of ${values.merchant}`} className="grid gap-2 rounded-xl bg-[var(--accent-tint)] p-3">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent-text)]">
            <CircleHelp aria-hidden size={15} />
            Which category is this?
          </p>
          <CategoryChips options={options} chosen={category?.id ?? ''} onChoose={(id) => onChange({ values: { ...values, category: id, answered: true } })} />
        </div>
      )}

      {asksMatch && (
        <div role="group" aria-label={`Is ${values.merchant} saved already?`} className="grid gap-2 rounded-xl bg-[var(--accent-tint)] p-3 text-sm">
          <p className="text-[13px] font-medium text-[var(--accent-text)]">Maybe the same? The amounts are equal.</p>
          <div className="grid grid-cols-2 gap-2">
            <Side title="In this picture" entry={{ ...values, date: values.date || today() }} />
            <Side title={match.saved ? 'Already saved' : 'In an earlier picture'} entry={match.with} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="chip" onClick={() => onChange({ choice: 'save' })}>
              Different, save it
            </button>
            <button type="button" className="chip" onClick={() => onChange({ choice: 'leave' })}>
              Same, leave it out
            </button>
          </div>
        </div>
      )}

      <div id={panel} hidden={!open}>
        {open && (
          <div className="grid gap-2 border-t border-[var(--border-hairline)] pt-3">
            <EntryFields categories={categories} values={values} doubtful={doubtful} onChange={(next) => onChange({ values: next })} />
            {unsure.length > 0 && <p className="text-xs text-muted">Please check the {unsure.join(' and the ')}.</p>}
            <button type="button" className="link justify-self-start" onClick={() => onChange({ choice: 'leave' })}>
              Leave this one out
            </button>
          </div>
        )}
      </div>
    </li>
  )
}
