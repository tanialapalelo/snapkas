import { useState, type FormEvent } from 'react'
import { ApiError, type Category, type Repeat, type Transaction } from '../../lib/api'
import { addDays, dayLabel, today } from '../../lib/dates'
import { newId } from '../../lib/uuid'
import { Sheet } from '../../ui/Sheet'
import { complete, emptyEntry, valuesOf } from '../transactions/entry'
import { EntryFields } from '../transactions/EntryFields'
import { nextDay, rhythm } from './days'
import { useRepeatChanges } from './useRepeats'

type Props = {
  /** What to repeat. Its id counts only when it repeats already. */
  from?: Omit<Transaction, 'date'> & { starts: string } & Partial<Pick<Repeat, 'every' | 'answered'>>
  categories: Category[]
  onClose: () => void
}

const steps = [
  { every: 'week', label: 'Week' },
  { every: 'month', label: 'Month' },
  { every: 'year', label: 'Year' },
] as const

/** Makes a repeat, from an entry or from nothing, or changes one. */
export function RepeatForm({ from, categories, onClose }: Props) {
  const existing = from?.every !== undefined
  const [id] = useState(() => (existing && from ? from.id : newId()))
  const [values, setValues] = useState(() => (from ? valuesOf({ ...from, date: from.starts }) : { ...emptyEntry, date: today() }))
  const [every, setEvery] = useState<Repeat['every']>(from?.every ?? 'month')
  const [error, setError] = useState('')
  const { save } = useRepeatChanges()

  const starts = values.date || today()
  // An entry of today that is made to repeat has been paid.
  const answeredUpTo = existing && every === from?.every && starts === from.starts ? (from.answered ?? '') : starts
  const dayAfter = addDays(answeredUpTo, 1)
  const next = nextDay({ every, starts }, dayAfter > today() ? dayAfter : today())

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending) return
    const result = complete(id, values, categories)
    if ('missing' in result) return setError(result.missing)
    const { date, ...entry } = result.entry
    try {
      await save.mutateAsync({ ...entry, every, starts: date, today: today() })
      onClose()
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status < 500 ? failure.message : 'Not saved. Try again.')
    }
  }

  return (
    <Sheet title={existing ? `Change ${from?.merchant}` : 'Repeat this'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3" noValidate>
        <EntryFields categories={categories} values={values} onChange={setValues} dateLabel="First time" />
        <div className="grid gap-1.5 border-t border-[var(--border-hairline)] pt-3">
          <span className="text-[13px] text-muted">Every</span>
          <div className="segmented text-xs" role="group" aria-label="Every">
            {steps.map((step) => (
              <button key={step.every} type="button" aria-pressed={every === step.every} onClick={() => setEvery(step.every)}>
                {step.label}
              </button>
            ))}
          </div>
        </div>
        <p className="text-[13px] text-[var(--text-secondary)]">
          {rhythm({ every, starts })}. Snapkas asks you next on {dayLabel(next)}, and saves nothing until you say yes.
        </p>
        {error && (
          <p role="alert" className="text-error text-sm">
            {error}
          </p>
        )}
        <button className="btn btn-primary" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </form>
    </Sheet>
  )
}
