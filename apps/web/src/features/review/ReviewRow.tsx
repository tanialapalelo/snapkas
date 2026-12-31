import { ChevronUp } from 'lucide-react'
import { useId, useState } from 'react'
import type { Category, Transaction } from '../../lib/api'
import { relativeDay, today } from '../../lib/dates'
import { parseRupiah } from '../../lib/money'
import { Tile } from '../../ui/categoryIcon'
import { CategoryChips, EntryFields } from '../transactions/EntryFields'
import { EntryAmount } from '../transactions/TransactionList'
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
    <div className="min-w-0 rounded-2xl bg-surface p-3">
      <p className="text-label text-muted">{title}</p>
      <p className="truncate font-semibold">{entry.merchant || 'No place'}</p>
      <p className="truncate text-label text-muted">{[relativeDay(entry.date), entry.source].filter(Boolean).join(', ')}</p>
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

  const asks = !open && (asksCategory || asksMatch)

  return (
    <li className={asks || open ? 'ask my-2' : ''}>
      <button type="button" className={`entry cursor-pointer ${asks || open ? 'p-0!' : ''}`} aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        {!asks && !open && <Tile emoji={category?.emoji ?? '❔'} moved={moved} />}
        <span className="min-w-0 flex-1">
          <span className="entry-name">{values.merchant || 'No place yet'}</span>
          <span className="entry-meta">{[relativeDay(values.date || today()), moved ? 'Only moved' : category?.name].filter(Boolean).join(', ')}</span>
        </span>
        {open ? <ChevronUp aria-label="Close" size={22} /> : <EntryAmount type={values.type} amount={parseRupiah(values.amount) ?? 0} checking />}
      </button>

      {!open && unsure.length > 0 && <p className={asks ? 'text-hint' : 'pb-2 pl-15 text-label text-hint'}>Please check the {unsure.join(' and the ')}.</p>}
      {!open && state === 'missing' && category && <p className={asks ? 'text-hint' : 'pb-2 pl-15 text-label text-hint'}>{planned.missing}.</p>}

      {!open && asksCategory && (
        <div role="group" aria-label={`Category of ${values.merchant}`} className="grid gap-3">
          <p>Which category is this?</p>
          <CategoryChips options={options} chosen={category?.id ?? ''} onChoose={(id) => onChange({ values: { ...values, category: id, answered: true } })} />
        </div>
      )}

      {!open && asksMatch && (
        <div role="group" aria-label={`Is ${values.merchant} saved already?`} className="grid gap-3">
          <p>Maybe the same? The amounts are equal.</p>
          <div className="grid grid-cols-2 gap-2">
            <Side title="In this picture" entry={{ ...values, date: values.date || today() }} />
            <Side title={match.saved ? 'Already saved' : 'In an earlier picture'} entry={match.with} />
          </div>
          <div className="answers">
            <button type="button" className="btn btn-small" onClick={() => onChange({ choice: 'save' })}>
              Different, save it
            </button>
            <button type="button" className="btn btn-small" onClick={() => onChange({ choice: 'leave' })}>
              Same, leave it out
            </button>
          </div>
        </div>
      )}

      <div id={panel} hidden={!open}>
        {open && (
          <div className="grid gap-3">
            <EntryFields categories={categories} values={values} doubtful={doubtful} onChange={(next) => onChange({ values: next })} />
            {unsure.length > 0 && <p className="text-label text-hint">Please check the {unsure.join(' and the ')}.</p>}
            <button type="button" className="link justify-self-start" onClick={() => onChange({ choice: 'leave' })}>
              Leave this one out
            </button>
          </div>
        )}
      </div>
    </li>
  )
}
