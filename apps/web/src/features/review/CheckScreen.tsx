import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { ApiError, findMatches, listCategories, type Category } from '../../lib/api'
import { relativeDay, shortDate } from '../../lib/dates'
import { useDebounced } from '../../lib/useDebounced'
import { Tile } from '../../ui/categoryIcon'
import { LoadFailed } from '../../ui/LoadFailed'
import { Header } from '../../ui/Screen'
import { EntryAmount } from '../transactions/TransactionList'
import { useTransactionChanges } from '../transactions/useTransactionChanges'
import { comparable, planOf, type Planned } from './plan'
import { ReviewRow } from './ReviewRow'
import { usePhotoQueue, type Card } from './usePhotoQueue'

const TYPING_PAUSE_MS = 300

const payments = (count: number) => `${count} ${count === 1 ? 'payment' : 'payments'}`
const items = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`

/** What was filed, once no card is left. */
function Done() {
  const { saved, known } = usePhotoQueue()
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const dates = [...new Set(saved.map((t) => t.date))].sort()
  const days = dates.length > 2 ? `${shortDate(dates[0])} to ${shortDate(dates.at(-1)!)}` : dates.map(shortDate).join(' and ')
  return (
    <div className="screen">
      <Header title={saved.length > 0 ? `${items(saved.length)} added` : 'You are up to date'} />
      <div className="part max-w-xl">
        <p role="status" className="text-row">
          {saved.length > 0 && `Filed on ${days}. `}
          {known > 0 && `${known} ${known === 1 ? 'was' : 'were'} already in Snapkas.`}
        </p>
        {saved.length > 0 && (
          <ul>
            {saved.map((t) => (
              <li key={t.id} className="entry">
                <Tile emoji={categories.data?.find((c) => c.id === t.categoryId)?.emoji} moved={t.type === 'moved'} />
                <span className="entry-name min-w-0 flex-1">{t.merchant}</span>
                <EntryAmount type={t.type} amount={t.amount} />
              </li>
            ))}
          </ul>
        )}
        <Link to="/me" className="btn btn-primary btn-main">
          Back to home
        </Link>
        <Link to="/me/add" className="btn">
          Add more
        </Link>
      </div>
    </div>
  )
}

/** The rows that will not be saved, folded away: having them is normal. */
function NotSaved({ rows, onSave }: { rows: Planned[]; onSave: (id: string) => void }) {
  if (rows.length === 0) return null
  const known = rows.filter((r) => r.state === 'known').length
  const left = rows.length - known
  return (
    <details className="mt-2">
      <summary className="min-h-11 cursor-pointer content-center font-medium text-muted">{[known > 0 && `${known} already in Snapkas`, left > 0 && `${left} left out`].filter(Boolean).join(', ')}</summary>
      <ul>
        {rows.map(({ row, state, match }) => (
          <li key={row.id} className="flex items-center gap-3 py-2 text-muted">
            <span className="min-w-0 flex-1">
              <span className="block truncate">
                {row.values.merchant || 'No place'}, {row.values.amount}
              </span>
              {state === 'known' && match && (
                <span className="entry-meta">
                  {match.saved ? 'Saved as' : 'On an earlier picture as'} {match.with.merchant}, {relativeDay(match.with.date)}
                </span>
              )}
            </span>
            <button type="button" className="btn btn-small flex-none text-ink" aria-label={`Save ${row.values.merchant} too`} onClick={() => onSave(row.id)}>
              Save it too
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** The picture itself, to compare with. A tap opens it whole. */
function Picture({ card, className }: { card: Card; className: string }) {
  if (!card.preview) return <span className={`${className} bg-raised`} />
  return (
    <a href={card.preview} target="_blank" rel="noreferrer" aria-label={`Open ${card.name}`} className={className}>
      <img src={card.preview} alt="" className="size-full rounded-[inherit] object-cover object-top lg:object-contain lg:object-left-top" />
    </a>
  )
}

function Photo({ card, planned, categories, alone, hint }: { card: Card; planned: Planned[]; categories: Category[]; alone: boolean; hint?: string }) {
  const { add, retry, remove, changeRow } = usePhotoQueue()
  const active = planned.filter((r) => r.state === 'save' || r.state === 'missing')
  const others = planned.filter((r) => r.state === 'known' || r.state === 'left')
  const single = card.status !== 'reading' && card.rows.length === 1
  const looks = active.filter((r) => r.look).length

  return (
    // On a phone the rows take the whole width; a laptop has room to keep the
    // picture beside them.
    <article aria-label={card.name} className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-14">
      <div className="flex items-center gap-4 lg:sticky lg:top-8 lg:grid lg:gap-3">
        <Picture card={card} className={`h-18 w-14 flex-none rounded-xl lg:h-[calc(100vh-22rem)] lg:min-h-60 lg:w-full lg:rounded-2xl ${alone ? 'max-lg:hidden' : ''}`} />
        <div className="min-w-0 flex-1">
          {card.status === 'reading' && (
            <p role="status" className="animate-pulse text-row font-semibold">
              Reading the photo…
            </p>
          )}
          {card.status === 'ready' && (
            <>
              {hint ? <p className="text-soft">{hint}</p> : <p className="text-row font-semibold">{payments(card.rows.length)}</p>}
              {card.cut && <p className="text-soft">A payment at the edge is cut off, so it is not here.</p>}
              {card.skipped > 0 && <p className="text-soft">{items(card.skipped)} could not be read. Compare with the picture.</p>}
            </>
          )}
          {card.status === 'failed' && (
            <p role="alert" className="text-row font-semibold">
              {card.again ? `Could not read this photo: ${card.reason}. Try again, or type it in.` : 'No payment found in this picture. Choose another one, or type it in.'}
            </p>
          )}
        </div>
        <button type="button" className="btn btn-small flex-none lg:justify-self-start" aria-label={`Remove ${card.name}`} onClick={() => remove(card.id)}>
          Remove
        </button>
      </div>
      <div className="min-w-0">
        {card.status === 'failed' && (
          <div className="answers pb-3">
            {card.again && (
              <button type="button" className="btn btn-small" onClick={() => retry(card.id)}>
                Try again
              </button>
            )}
            <label className="btn btn-small has-focus-visible:outline-3 has-focus-visible:outline-offset-2">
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
        )}
        <ul>
          {active.map((r, i) => [
            looks > 0 && i === looks && (
              <li key="ready" className="part-h pt-4 pb-1">
                <h2>Ready</h2>
                <span>{active.length - looks}</span>
              </li>
            ),
            <ReviewRow key={r.row.id} planned={r} categories={categories} startOpen={single && r.look} onChange={(change) => changeRow(r.row.id, change)} />,
          ])}
        </ul>
        <NotSaved rows={others} onSave={(id) => changeRow(id, { choice: 'save' })} />
      </div>
    </article>
  )
}

/** Why the number on the button is smaller than the number of rows. */
function leftOver(rows: Planned[]) {
  const missing = rows.filter((r) => r.state === 'missing').length
  const known = rows.filter((r) => r.state === 'known').length
  return [missing > 0 && `${missing} ${missing === 1 ? 'needs' : 'need'} something first.`, known > 0 && `${known} ${known === 1 ? 'is' : 'are'} already in Snapkas.`].filter(Boolean).join(' ')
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

  const alone = cards.length === 1
  const hint = `${looks > 0 ? `${looks} ${looks === 1 ? 'needs' : 'need'} a quick look. ` : ''}${onlySettled ? 'These are all in Snapkas already.' : 'Nothing is saved until you press Save.'}`
  const read = cards.reduce((total, card, i) => total + (card.status === 'ready' ? plan[i].length : 0), 0)
  const title = onlySettled ? 'Nothing new here' : read > 0 ? payments(read) : 'Check'

  return (
    <div className="screen">
      <Header
        title={title}
        before={
          <Link to="/me" className="iconbtn -ml-2.5 lg:ml-0" aria-label="Back">
            <ChevronLeft aria-hidden size={24} />
          </Link>
        }
      >
        {/* The top of the picture looks out of the yellow field, as big as a thumb. */}
        {alone && <Picture card={cards[0]} className="-mt-1 -mb-4.5 h-24 w-20 flex-none rounded-t-xl lg:hidden" />}
      </Header>
      {!alone && <p className="text-soft">{hint}</p>}
      <div className="grid gap-10">
        {cards.map((card, i) => (
          <Photo key={card.id} card={card} planned={plan[i]} categories={categories.data} alone={alone} hint={alone ? hint : undefined} />
        ))}
      </div>
      <div className="action-bar">
        <div className="text-center text-label text-soft empty:hidden lg:text-right">
          {error ? (
            <p role="alert" className="text-error">
              {error}
            </p>
          ) : (
            !onlySettled && leftOver(rows)
          )}
        </div>
        <button type="button" className="btn btn-primary btn-main lg:col-start-2" disabled={saving || comparing || (ready.length === 0 && !onlySettled)} onClick={() => void save()}>
          {saving ? 'Saving…' : onlySettled ? 'Done' : ready.length > 0 ? `Save ${ready.length}` : 'Save'}
        </button>
      </div>
    </div>
  )
}
