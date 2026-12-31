import { ArrowLeftRight, Check, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, type Category, type Habits, type Transaction } from '../../lib/api'
import { relativeDay, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { formatRupiah, parseRupiah } from '../../lib/money'
import { namedCategory, placeKey, recall } from '../../lib/places'
import { newId } from '../../lib/uuid'
import { complete, emptyEntry, type EntryValues } from '../transactions/entry'
import { CategoryChips, EntryFields } from '../transactions/EntryFields'
import { useLeftAfter } from '../home/useLeft'
import { useTransactionChanges } from '../transactions/useTransactionChanges'
import { parseLine } from './parseLine'

const UNDO_MS = 10_000

/** Answers to what the line did not say. Each holds only for the words it was given for. */
type Answers = { amount?: { of: string; value: number }; category?: { of: string; id: string } }

type Props = {
  categories: Category[]
  habits: Habits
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
    <div className="card flex items-center gap-3 !py-2">
      <p role="status" className="min-w-0 flex-1 truncate text-sm">
        {remove.isError ? 'Not taken back. Delete it in Activity.' : `Saved ${entry.merchant}, ${formatRupiah(entry.amount)}, ${relativeDay(entry.date).toLowerCase()}.`}
      </p>
      <button type="button" className="link flex flex-none items-center gap-1.5" disabled={remove.isPending} onClick={() => remove.mutate(entry.id, { onSuccess: onGone })}>
        <Undo2 aria-hidden size={16} />
        Undo
      </button>
    </div>
  )
}

const Question = ({ label, children }: { label: string; children?: ReactNode }) => (
  <div role="group" aria-label={label} className="grid gap-2 rounded-xl bg-[var(--accent-tint)] p-3">
    <p className="text-[13px] font-medium text-[var(--accent-text)]">{label}</p>
    {children}
  </div>
)

/** Typing an entry: one line, a tap on something usual, or every field. */
export function QuickEntry({ categories, habits, onBusy }: Props) {
  const { create } = useTransactionChanges()
  const { money } = useMoney()
  // One id per entry: a retry or a double tap sends the same one.
  const [id, setId] = useState(newId)
  const [text, setText] = useState('')
  const [answers, setAnswers] = useState<Answers>({})
  /** Set by "Again" or "All fields"; it then takes the place of the line. */
  const [fields, setFields] = useState<EntryValues | null>(null)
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

  const leftAfter = useLeftAfter(now)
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

  const shown = [
    values.merchant || null,
    values.amount && `${values.type === 'income' ? '+' : ''}${values.amount}`,
    relativeDay(values.date || now),
    values.source || null,
    values.type === 'moved' ? 'Only moved' : category?.name,
  ].filter(Boolean)

  return (
    <div className="grid min-w-0 gap-3">
      {saved && <Undo entry={saved} onGone={() => setSaved(null)} />}
      <form onSubmit={submit} className="card grid min-w-0 gap-3">
        {!open && (
          <label className="grid gap-1.5">
            <span className="text-[13px] font-medium text-[var(--text-secondary)]">Type it in one line</span>
            <input
              ref={input}
              className="input h-13!"
              placeholder="kopi 25rb gopay"
              autoFocus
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
        {open && <EntryFields categories={categories} values={values} onChange={setFields} />}
        {active && !open && (
          <p aria-live="polite" aria-label="What Snapkas understood" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {values.type === 'moved' && <ArrowLeftRight aria-hidden size={14} className="text-muted" />}
            {shown.map((part, i) => (
              <span key={i} className={i < 2 ? 'font-medium' : 'text-[var(--text-secondary)]'}>
                {part}
                {i < shown.length - 1 && <span className="pl-2 text-muted">·</span>}
              </span>
            ))}
          </p>
        )}
        {after && (
          <p className="text-[13px] text-[var(--text-secondary)]">
            {after.left >= 0 ? `Then ${money(after.left)} is left this month${after.daily === null ? '' : `, ${money(after.daily)} a day`}.` : `That is ${money(-after.left)} more than is left this month.`}
          </p>
        )}
        <div ref={questions} className="contents">
          {active && asksAmount && line.amounts.length > 0 && (
            <Question label={`${line.amounts.map(formatRupiah).join(' or ')}?`}>
              <div className="flex flex-wrap gap-1.5">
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
          <p role="alert" className="text-error text-sm">
            {error}
          </p>
        )}
        {active && (
          <button className="btn btn-primary" disabled={saving}>
            <Check aria-hidden size={18} />
            {saving ? 'Saving…' : 'Save'}
          </button>
        )}
        <button
          type="button"
          className="link justify-self-start text-sm"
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
        <section aria-label="Again" className="grid gap-2">
          <h2 className="text-[13px] font-medium text-[var(--text-secondary)]">Again</h2>
          <div className="flex flex-wrap gap-2">
            {habits.often.map((usual) => {
              const amount = formatRupiah(usual.amount)
              const chosen = fields?.merchant === usual.merchant && fields.type === usual.type
              return (
                <button
                  key={`${usual.type}-${usual.merchant}`}
                  type="button"
                  className="chip h-11! max-w-full"
                  aria-pressed={chosen}
                  onClick={() => {
                    setText('')
                    setError('')
                    setFields({ ...emptyEntry, type: usual.type, amount, merchant: usual.merchant, source: usual.source, category: usual.categoryId })
                  }}
                >
                  <span className="truncate">{usual.merchant}</span>
                  <span className="amount">{amount}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
