import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronLeft, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { ApiError, findMatches, listCategories, type Category } from '../../lib/api'
import { relativeDay, shortDate } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { useDebounced } from '../../lib/useDebounced'
import { LoadFailed } from '../../ui/LoadFailed'
import { Header } from '../../ui/Screen'
import { useTransactionChanges } from '../transactions/useTransactionChanges'
import { comparable, planOf, type Planned } from './plan'
import { ReviewRow } from './ReviewRow'
import { usePhotoQueue, type Card } from './usePhotoQueue'

const TYPING_PAUSE_MS = 300

const items = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`

/** What was filed, once no card is left. */
function Done() {
  const { saved, known } = usePhotoQueue()
  const { money } = useMoney()
  const dates = [...new Set(saved.map((t) => t.date))].sort()
  const days = dates.length > 2 ? `${shortDate(dates[0])} to ${shortDate(dates.at(-1)!)}` : dates.map(shortDate).join(' and ')
  return (
    <div className="screen max-w-lg! justify-items-stretch pt-24 text-center">
      <span className="grid size-18 place-items-center justify-self-center rounded-full bg-accent">
        <Check aria-hidden size={36} />
      </span>
      <h1 className="wide text-2xl font-semibold">{saved.length > 0 ? `${items(saved.length)} added` : 'You are up to date'}</h1>
      <p role="status" className="text-[var(--text-secondary)]">
        {saved.length > 0 && `Filed on ${days}. `}
        {known > 0 && `${known} ${known === 1 ? 'was' : 'were'} already in Snapkas.`}
      </p>
      {saved.length > 0 && (
        <ul className="card divide-y divide-[var(--border-hairline)] text-left">
          {saved.map((t) => (
            <li key={t.id} className={`flex justify-between gap-3 py-2 ${t.type === 'moved' ? 'text-muted' : ''}`}>
              <span className="min-w-0 truncate">{t.merchant}</span>
              <span className={`amount ${t.type === 'income' ? 'text-money-in' : ''}`}>
                {t.type === 'income' ? '+' : t.type === 'moved' ? '' : '−'}
                {money(t.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link to="/me" className="btn btn-dark">
        Back to home
      </Link>
      <Link to="/me/add" className="link grid place-items-center">
        Add more
      </Link>
    </div>
  )
}

/** The rows that will not be saved, folded away: having them is normal. */
function NotSaved({ rows, onSave }: { rows: Planned[]; onSave: (id: string) => void }) {
  if (rows.length === 0) return null
  const known = rows.filter((r) => r.state === 'known').length
  const left = rows.length - known
  return (
    <details className="border-t border-[var(--border-hairline)] pt-1">
      <summary className="flex min-h-11 cursor-pointer items-center text-[13px] text-muted">{[known > 0 && `${known} already in Snapkas`, left > 0 && `${left} left out`].filter(Boolean).join(', ')}</summary>
      <ul className="divide-y divide-[var(--border-hairline)]">
        {rows.map(({ row, state, match }) => (
          <li key={row.id} className="flex items-center gap-3 py-2 text-sm text-muted">
            <span className="min-w-0 flex-1">
              <span className="block truncate">
                {row.values.merchant || 'No place'} · {row.values.amount}
              </span>
              {state === 'known' && match && (
                <span className="block truncate text-xs">
                  {match.saved ? 'Saved as' : 'On an earlier picture as'} {match.with.merchant}, {relativeDay(match.with.date)}
                </span>
              )}
            </span>
            <button type="button" className="link flex-none" aria-label={`Save ${row.values.merchant} too`} onClick={() => onSave(row.id)}>
              Save it too
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}

function Photo({ card, planned, categories }: { card: Card; planned: Planned[]; categories: Category[] }) {
  const { add, retry, remove, changeRow } = usePhotoQueue()
  const active = planned.filter((r) => r.state === 'save' || r.state === 'missing')
  const others = planned.filter((r) => r.state === 'known' || r.state === 'left')
  const single = card.status !== 'reading' && card.rows.length === 1

  return (
    // On a phone the rows take the whole width under the small picture; a wide
    // screen has room to keep the picture beside them.
    <article aria-label={card.name} className="card relative grid max-w-4xl grid-cols-[56px_minmax(0,1fr)] items-start gap-x-3.5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr] lg:gap-x-6">
      {card.preview ? (
        <a href={card.preview} target="_blank" rel="noreferrer" aria-label={`Open ${card.name}`} className="lg:sticky lg:top-7 lg:row-span-2">
          <img src={card.preview} alt="" className="h-18 w-14 rounded-lg border border-[var(--border-hairline)] object-cover object-top lg:h-120 lg:w-full lg:bg-[var(--bg-raised)] lg:object-contain" />
        </a>
      ) : (
        <span className="h-18 w-14 rounded-lg bg-[var(--bg-raised)] lg:row-span-2 lg:h-120 lg:w-full" />
      )}
      <div className="min-h-11 min-w-0 content-center pr-10">
        {card.status === 'reading' && (
          <p role="status" className="animate-pulse">
            Reading the photo…
          </p>
        )}
        {card.status === 'ready' && (
          <div className="text-[13px] text-[var(--text-secondary)]">
            <p>{card.rows.length === 1 ? '1 payment' : `${card.rows.length} payments`} in this picture</p>
            {card.cut && <p>A payment at the edge is cut off, so it is not here.</p>}
            {card.skipped > 0 && <p>{items(card.skipped)} could not be read. Compare with the picture.</p>}
          </div>
        )}
        {card.status === 'failed' && (
          <>
            <p role="alert" className="text-error">
              {card.again ? `Could not read this photo: ${card.reason}. Try again, or type it in.` : 'No payment found in this picture. Choose another one, or type it in.'}
            </p>
            <div className="flex flex-wrap gap-x-4">
              {card.again && (
                <button type="button" className="link" onClick={() => retry(card.id)}>
                  Try again
                </button>
              )}
              <label className="link flex items-center focus-within:outline-2">
                Choose another picture
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(event) => {
                    remove(card.id)
                    add(event.target.files ?? [])
                  }}
                />
              </label>
            </div>
          </>
        )}
      </div>
      <div className="min-w-0 max-lg:col-span-full max-lg:mt-2">
        <ul className="divide-y divide-[var(--border-hairline)]">
          {active.map((r) => (
            <ReviewRow key={r.row.id} planned={r} categories={categories} startOpen={single && r.look} onChange={(change) => changeRow(r.row.id, change)} />
          ))}
        </ul>
        <NotSaved rows={others} onSave={(id) => changeRow(id, { choice: 'save' })} />
      </div>
      <button type="button" className="absolute top-1 right-1 grid size-11 cursor-pointer place-items-center text-muted" aria-label={`Remove ${card.name}`} onClick={() => remove(card.id)}>
        <X aria-hidden size={18} />
      </button>
    </article>
  )
}

/** Why the number on the button is smaller than the number of rows. */
function leftOver(rows: Planned[]) {
  const missing = rows.filter((r) => r.state === 'missing').length
  const known = rows.filter((r) => r.state === 'known').length
  return [missing > 0 && `${missing} ${missing === 1 ? 'needs' : 'need'} something first`, known > 0 && `${known} already in Snapkas`].filter(Boolean).join(' · ')
}

export function CheckScreen() {
  const { cards, saved, known, finished } = usePhotoQueue()
  const client = useQueryClient()
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const { createAll } = useTransactionChanges()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)

  const current = comparable(cards)
  const entries = useDebounced(current, TYPING_PAUSE_MS)
  const matches = useQuery({ queryKey: ['matches', entries], queryFn: () => findMatches(entries), enabled: entries.length > 0, placeholderData: keepPreviousData })

  if (cards.length === 0) return saved.length > 0 || known > 0 ? <Done /> : <Navigate to="/me/add" replace />
  if (!categories.data) {
    return <div className="screen">{categories.isError ? <LoadFailed onRetry={() => void categories.refetch()} /> : <p className="text-muted">Loading…</p>}</div>
  }

  const plan = planOf(cards, matches.data ?? [], categories.data)
  const rows = plan.flat()
  const reading = cards.filter((card) => card.status === 'reading').length
  const ready = rows.filter((r) => r.state === 'save')
  const settled = rows.filter((r) => r.state === 'known' || r.state === 'left')
  const looks = rows.filter((r) => r.look && (r.state === 'save' || r.state === 'missing')).length
  // Before the first comparison the number could still go down.
  const comparing = current.length > 0 && !matches.data && !matches.isError

  async function save() {
    if (busy.current) return
    busy.current = true
    setError('')
    setSaving(true)
    try {
      if (ready.length > 0) {
        const toSave = new Map(ready.map((r) => [r.row.id, { ...r.entry, photo: r.photo, anyway: r.row.choice === 'save' }]))
        await createAll(current.map((entry) => toSave.get(entry.id) ?? { ...entry, leave: true }))
      }
      finished(
        ready.map((r) => r.entry),
        settled.filter((r) => r.state === 'known').map((r) => r.row.id),
        settled.filter((r) => r.state === 'left').map((r) => r.row.id),
      )
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) {
        await client.invalidateQueries({ queryKey: ['matches'] })
        setError('Some of these were saved a moment ago. They are marked now, so press again to save the rest.')
      } else {
        setError(failure instanceof ApiError && failure.status < 500 ? `Not saved: ${failure.message}` : 'Not saved. Nothing is lost, so try again.')
      }
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const onlySettled = ready.length === 0 && reading === 0 && settled.length > 0 && settled.length === rows.length

  return (
    <div className="screen">
      <Header
        title="Check"
        before={
          <Link to="/me" className="iconbtn" aria-label="Back">
            <ChevronLeft aria-hidden size={18} />
          </Link>
        }
      />
      <p className="text-sm text-[var(--text-secondary)]">
        {looks > 0 && `${looks} ${looks === 1 ? 'needs' : 'need'} a quick look. `}
        {onlySettled ? 'Nothing new here. These are all in Snapkas already.' : 'Nothing is saved until you press Save.'}
      </p>
      <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[repeat(auto-fit,minmax(33rem,1fr))] lg:gap-5">
        {cards.map((card, i) => (
          <Photo key={card.id} card={card} planned={plan[i]} categories={categories.data} />
        ))}
      </div>
      <div className="action-bar grid gap-2 lg:justify-items-end">
        {error && (
          <p role="alert" className="text-error text-sm">
            {error}
          </p>
        )}
        {!onlySettled && leftOver(rows) && <p className="text-center text-[13px] text-[var(--text-secondary)]">{leftOver(rows)}</p>}
        <button type="button" className="btn btn-primary w-full lg:w-auto" disabled={saving || comparing || (ready.length === 0 && !onlySettled)} onClick={() => void save()}>
          <Check aria-hidden size={18} />
          {saving ? 'Saving…' : onlySettled ? 'Done' : ready.length > 0 ? `Save ${ready.length}` : 'Save'}
        </button>
      </div>
    </div>
  )
}
