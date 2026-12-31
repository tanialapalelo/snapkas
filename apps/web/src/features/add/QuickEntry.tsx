import { Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, type Category, type Habits, type Transaction } from '../../lib/api'
import { inSentence, relativeDay, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { formatRupiah, parseRupiah } from '../../lib/money'
import { namedCategory, placeKey, recall } from '../../lib/places'
import { newId } from '../../lib/uuid'
import { complete, emptyEntry, usualValues, type EntryValues } from '../transactions/entry'
import { CategoryChips, EntryFields } from '../transactions/EntryFields'
import { EntryAmount } from '../transactions/TransactionList'
import { Tile } from '../../ui/categoryIcon'
import { useLeftAfter } from '../home/useMonthNow'
import { useTransactionChanges } from '../transactions/useTransactionChanges'
import { parseLine } from './parseLine'

const UNDO_MS = 10_000

/** Answers to what the line did not say. Each holds only for the words it was given for. */
type Answers = { amount?: { of: string; value: number }; category?: { of: string; id: string } }

type Props = {
  categories: Category[]
  habits: Habits
  /** What was picked on Home, to save again. */
  again?: EntryValues
  /** Tells the page whether something is being typed. */
  onBusy: (busy: boolean) => void
}

function Undo({ entry, onGone }: { entry: Transaction; onGone: () => void }) {
  const { remove } = useTransactionChanges()
  useEffect(() => {
    const timer = setTimeout(onGone, UNDO_MS)
    return () => clearTimeout(timer)
  }, [entry.id, onGone])
  return (
    <div className="flex items-center gap-3 rounded-full bg-ink py-1 pr-1 pl-5 text-white">
      <p role="status" className="min-w-0 flex-1 truncate text-label font-medium">
        {remove.isError ? 'Not taken back. Delete it in Activity.' : `Saved ${entry.merchant}, ${formatRupiah(entry.amount)}, ${inSentence(entry.date)}.`}
      </p>
      <button type="button" className="btn btn-small flex-none bg-[var(--on-ink)]!" disabled={remove.isPending} onClick={() => remove.mutate(entry.id, { onSuccess: onGone })}>
        <Undo2 aria-hidden size={16} />
        Undo
      </button>
    </div>
  )
}

const Question = ({ label, children }: { label: string; children?: ReactNode }) => (
  <div role="group" aria-label={label} className="ask">
    <p className="text-row leading-snug font-semibold">{label}</p>
    {children}
  </div>
)

/** Typing an entry: one line, a tap on something usual, or every field. */
export function QuickEntry({ categories, habits, again, onBusy }: Props) {
  const { create } = useTransactionChanges()
  const { money } = useMoney()
  // One id per entry: a retry or a double tap sends the same one.
  const [id, setId] = useState(newId)
  const [text, setText] = useState('')
  const [answers, setAnswers] = useState<Answers>({})
  /** Set by "Again" or "All fields"; it then takes the place of the line. */
  const [fields, setFields] = useState<EntryValues | null>(again ?? null)
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState<Transaction | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const questions = useRef<HTMLDivElement>(null)

  const now = today()
  const line = parseLine(text, now, habits.sources)
  const ofAmount = line.amounts.join()
  const ofPlace = placeKey(line.merchant)
  const values = fields ?? fromLine()

  function fromLine(): EntryValues {
    const amount = line.amount ?? (answers.amount?.of === ofAmount ? answers.amount.value : null)
    const known = recall(habits.places, line.merchant, line.type)
    const type = known?.type ?? line.type
    const answered = answers.category?.of === ofPlace ? answers.category.id : ''
    return {
      ...emptyEntry,
      type,
      amount: amount === null ? '' : formatRupiah(amount),
      merchant: line.merchant,
      source: line.source,
      date: line.date,
      category: type === 'moved' ? '' : answered || known?.categoryId || namedCategory(categories, line.merchant, type),
    }
  }

  const leftAfter = useLeftAfter()
  const spends = values.type === 'expense' && values.amount !== '' && (values.date || now).slice(0, 7) === now.slice(0, 7)
  // Answers "can I buy this?" before anything is saved.
  const after = spends && !open ? leftAfter?.(parseRupiah(values.amount) ?? 0) : undefined
  const active = !!fields || text.trim() !== ''
  useEffect(() => onBusy(active), [active, onBusy])

  const category = categories.find((c) => c.id === values.category && c.type === values.type)
  const asksAmount = !fields && values.amount === ''
  const asksPlace = !fields && !asksAmount && values.merchant === ''
  const asksCategory = !open && !asksAmount && !asksPlace && values.type !== 'moved' && !category

  function reset() {
    setText('')
    setAnswers({})
    setFields(null)
    setOpen(false)
    setError('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy.current || !active) return
    if (!fields && line.badDate) return setError(`${line.badDate} is not a date. Change it, or take it out.`)
    const result = complete(id, values, categories)
    if ('missing' in result) {
      // The question is on the page already: go to its first answer.
      const answer = questions.current?.querySelector('button')
      if (answer) return answer.focus()
      return setError(asksPlace ? 'Add what it was, like "kopi".' : result.missing)
    }
    setError('')
    setSaving(true)
    busy.current = true
    try {
      await create(result.entry)
      setSaved(result.entry)
      setId(newId())
      reset()
      input.current?.focus()
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status < 500 ? `Not saved: ${failure.message}` : 'Not saved. Try again.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return (
    <div className="part gap-6!">
      <form onSubmit={submit} className="part gap-4!">
        {open ? (
          <EntryFields categories={categories} values={values} onChange={setFields} />
        ) : (
          <label className="field-first grid gap-2">
            <span className="font-medium">Type it in one line</span>
            <input
              ref={input}
              className="input h-15! text-lg! font-medium"
              placeholder="kopi 25rb gopay"
              // Something picked on Home only needs Save, so no keyboard comes up.
              autoFocus={!again}
              autoComplete="off"
              autoCapitalize="none"
              enterKeyHint="done"
              maxLength={200}
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setFields(null)
                setError('')
              }}
            />
          </label>
        )}
        {saved && <Undo entry={saved} onGone={() => setSaved(null)} />}
        {active && !open && (
          <div aria-live="polite" aria-label="What Snapkas understood" className="flex items-center gap-3.5">
            <Tile emoji={category?.emoji ?? '✏️'} moved={values.type === 'moved'} />
            <p className="min-w-0 flex-1">
              <span className="entry-name">{values.merchant || 'No place yet'}</span>
              <span className="entry-meta">{[relativeDay(values.date || now), values.source, values.type === 'moved' ? 'Only moved' : category?.name].filter(Boolean).join(', ')}</span>
            </p>
            {values.amount && <EntryAmount type={values.type} amount={parseRupiah(values.amount) ?? 0} checking />}
          </div>
        )}
        <div ref={questions} className="contents">
          {active && asksAmount && line.amounts.length > 0 && (
            <Question label={`${line.amounts.map(formatRupiah).join(' or ')}?`}>
              <div className="flex flex-wrap gap-2">
                {line.amounts.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="chip"
                    onClick={() => {
                      setAnswers({ ...answers, amount: { of: ofAmount, value } })
                      input.current?.focus()
                    }}
                  >
                    {formatRupiah(value)}
                  </button>
                ))}
              </div>
            </Question>
          )}
          {active && asksCategory && (
            <Question label={`Which category is ${values.merchant}?`}>
              <CategoryChips
                options={categories.filter((c) => c.type === values.type)}
                chosen=""
                onChoose={(chosen) => {
                  if (fields) setFields({ ...fields, category: chosen })
                  else setAnswers({ ...answers, category: { of: ofPlace, id: chosen } })
                  input.current?.focus()
                }}
              />
            </Question>
          )}
        </div>
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        {active && (
          <button className="btn btn-primary btn-main" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        )}
        {after && (
          <p className="text-soft">
            {after.left >= 0 ? `Then ${money(after.left)} is left this month${after.daily === null ? '' : `, ${money(after.daily)} a day`}.` : `That is ${money(-after.left)} more than is left this month.`}
          </p>
        )}
        <button
          type="button"
          className="link justify-self-start"
          onClick={() => {
            if (open) return reset()
            setFields(values)
            setOpen(true)
          }}
        >
          {open ? 'Back to one line' : 'All fields'}
        </button>
      </form>
      {habits.often.length > 0 && !open && (
        <section aria-label="Again" className="part">
          <h2>Again</h2>
          <div className="flex flex-wrap gap-2">
            {habits.often.map((usual) => (
              <button
                key={`${usual.type}-${usual.merchant}`}
                type="button"
                className="chip"
                aria-pressed={fields?.merchant === usual.merchant && fields.type === usual.type}
                onClick={() => {
                  setText('')
                  setError('')
                  setFields(usualValues(usual))
                }}
              >
                <span className="truncate">{usual.merchant}</span>
                <span className="amount font-normal">{formatRupiah(usual.amount)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
