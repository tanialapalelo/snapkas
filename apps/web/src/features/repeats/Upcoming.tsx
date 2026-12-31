import { useRef, useState, type FormEvent } from 'react'
import { ApiError, type Due, type Repeat, type Transaction, type Upcoming as Data } from '../../lib/api'
import { relativeDay, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { parseRupiah, typedRupiah } from '../../lib/money'
import { newId } from '../../lib/uuid'
import { useRepeatChanges } from './useRepeats'

/** More than this would push the month's numbers off a phone. */
const SHOWN = 2

const asks: Record<Repeat['type'], string> = { expense: 'Paid?', income: 'Is it in?', moved: 'Moved?' }

const failed = (error: Error | null) => error && (error instanceof ApiError && error.status < 500 ? `Not saved: ${error.message}` : 'Not saved. Try again.')

const Problem = ({ error }: { error: Error | null }) =>
  error && (
    <p role="alert" className="text-error text-sm">
      {failed(error)}
    </p>
  )

/** One payment that should be there today. Nothing is saved without an answer. */
function DueCard({ due, repeat }: { due: Due; repeat: Repeat }) {
  const { money } = useMoney()
  const { answer } = useRepeatChanges()
  // One id for this day: a double press sends the same one.
  const [id] = useState(newId)
  const [other, setOther] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)

  // Two presses can come before the buttons are drawn as disabled.
  const busy = useRef(false)

  function send(entry?: Transaction) {
    if (busy.current) return
    busy.current = true
    answer.mutate({ repeatId: repeat.id, day: due.date, entry }, { onError: () => (busy.current = false) })
  }
  const paid = (amount: number) =>
    send({ id, type: repeat.type, amount, merchant: repeat.merchant, date: due.date, categoryId: repeat.categoryId, source: repeat.source })

  function submit(event: FormEvent) {
    event.preventDefault()
    const amount = parseRupiah(other ?? '')
    setInvalid(amount === null)
    if (amount !== null) paid(amount)
  }

  return (
    <section aria-label={repeat.merchant} className="card grid gap-3">
      <div>
        <p className="font-medium">
          <span className="break-words">{repeat.merchant}</span> <span className="amount">{money(repeat.amount)}</span>. {due.recorded ? 'Is it this one?' : asks[repeat.type]}
        </p>
        <p className="text-[13px] text-[var(--text-secondary)]">
          {due.recorded ? `${due.recorded.merchant}, ${relativeDay(due.recorded.date).toLowerCase()}, is in Snapkas already.` : due.date === today() ? 'For today' : `For ${relativeDay(due.date).toLowerCase()}`}
        </p>
      </div>
      {other !== null ? (
        <form onSubmit={submit} className="flex flex-wrap gap-2">
          <input
            aria-label={`Amount of ${repeat.merchant}`}
            aria-invalid={invalid}
            className="input amount h-11! min-w-32 flex-1"
            inputMode="numeric"
            placeholder="Rp 0"
            autoFocus
            value={other}
            onChange={(event) => setOther(typedRupiah(event.target.value))}
          />
          <button className="btn btn-small btn-dark" disabled={answer.isPending}>
            Save
          </button>
          <button type="button" className="btn btn-small" onClick={() => setOther(null)}>
            Back
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-small btn-dark" disabled={answer.isPending} onClick={() => (due.recorded ? send() : paid(repeat.amount))}>
            {due.recorded ? "Yes, that's it" : 'Yes'}
          </button>
          {due.recorded ? (
            <button type="button" className="btn btn-small" disabled={answer.isPending} onClick={() => paid(repeat.amount)}>
              No, save it too
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-small" disabled={answer.isPending} onClick={() => setOther('')}>
                Other amount
              </button>
              <button type="button" className="btn btn-small" disabled={answer.isPending} onClick={() => send()}>
                Not this time
              </button>
            </>
          )}
        </div>
      )}
      <Problem error={answer.error} />
    </section>
  )
}

/** Asked once: a no is remembered. */
function Suggestion({ suggestion }: { suggestion: Repeat }) {
  const { money } = useMoney()
  const { save, decline } = useRepeatChanges()
  const [id] = useState(newId)
  const busy = save.isPending || decline.isPending
  return (
    <section aria-label="Does this repeat?" className="card grid gap-3">
      <div>
        <p className="font-medium">
          Does <span className="break-words">{suggestion.merchant}</span> come back every month?
        </p>
        <p className="text-[13px] text-[var(--text-secondary)]">
          It came three months in a row, about {money(suggestion.amount)}. Snapkas can ask you on the day.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-small btn-dark" disabled={busy} onClick={() => save.mutate({ ...suggestion, id, today: today() })}>
          Yes, ask me
        </button>
        <button type="button" className="btn btn-small" disabled={busy} onClick={() => decline.mutate(suggestion.merchant)}>
          No
        </button>
      </div>
      <Problem error={save.error ?? decline.error} />
    </section>
  )
}

/** What waits for an answer on Home: the payments of today first, then a question. */
export function Upcoming({ upcoming: { due, repeats, suggestion } }: { upcoming: Data }) {
  const [all, setAll] = useState(false)
  const open = due.flatMap((d) => {
    const repeat = repeats.find((r) => r.id === d.repeatId)
    return repeat ? [{ due: d, repeat }] : []
  })
  const shown = all ? open : open.slice(0, SHOWN)
  if (open.length === 0 && !suggestion) return null
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {shown.map((item) => (
        <DueCard key={`${item.due.repeatId}-${item.due.date}`} {...item} />
      ))}
      {shown.length < open.length && (
        <button type="button" className="link justify-self-start text-sm" onClick={() => setAll(true)}>
          {open.length - shown.length} more to answer
        </button>
      )}
      {open.length === 0 && suggestion && <Suggestion key={suggestion.merchant} suggestion={suggestion} />}
    </div>
  )
}
