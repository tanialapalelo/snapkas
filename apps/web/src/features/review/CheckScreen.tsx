import { Check, ChevronLeft, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useRef } from 'react'
import { Link, Navigate } from 'react-router'
import { listCategories } from '../../lib/api'
import { shortDate } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { LoadFailed } from '../../ui/LoadFailed'
import { Header } from '../../ui/Screen'
import { TransactionForm } from '../transactions/TransactionForm'
import { useTransactionChanges } from '../transactions/useTransactionChanges'
import { usePhotoQueue } from './usePhotoQueue'

/** What was filed, once no card is left. */
function Done() {
  const { saved } = usePhotoQueue()
  const { money } = useMoney()
  const dates = [...new Set(saved.map((t) => t.date))].sort()
  return (
    <div className="screen max-w-lg! justify-items-stretch pt-24 text-center">
      <span className="grid size-18 place-items-center justify-self-center rounded-full bg-accent">
        <Check aria-hidden size={36} />
      </span>
      <h1 className="wide text-2xl font-semibold">
        {saved.length} {saved.length === 1 ? 'item' : 'items'} added
      </h1>
      <p role="status" className="text-[var(--text-secondary)]">
        Filed on {dates.map(shortDate).join(', ')}.
      </p>
      <ul className="card divide-y divide-[var(--border-hairline)] text-left">
        {saved.map((t) => (
          <li key={t.id} className="flex justify-between gap-3 py-2">
            <span className="min-w-0 truncate">{t.merchant}</span>
            <span className={`amount ${t.type === 'income' ? 'text-money-in' : ''}`}>
              {t.type === 'income' ? '+' : '−'}
              {money(t.amount)}
            </span>
          </li>
        ))}
      </ul>
      <Link to="/me" className="btn btn-dark">
        Back to home
      </Link>
      <Link to="/me/add" className="link grid place-items-center">
        Add more
      </Link>
    </div>
  )
}

export function CheckScreen() {
  const { cards, saved, retry, remove, confirmed, edits, keepEdits } = usePhotoQueue()
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const { create } = useTransactionChanges()
  const list = useRef<HTMLDivElement>(null)

  if (cards.length === 0) return saved.length > 0 ? <Done /> : <Navigate to="/me/add" replace />
  if (!categories.data) {
    return <div className="screen">{categories.isError ? <LoadFailed onRetry={() => void categories.refetch()} /> : <p className="text-muted">Loading…</p>}</div>
  }

  const ready = cards.filter((card) => card.status === 'ready')
  const unsure = ready.filter((card) => card.draft.doubtful.length > 0).length

  return (
    <div className="screen">
      <Header
        title={`Check ${cards.length} ${cards.length === 1 ? 'item' : 'items'}`}
        before={
          <Link to="/me" className="iconbtn" aria-label="Back">
            <ChevronLeft aria-hidden size={18} />
          </Link>
        }
      />
      <p className="text-sm text-[var(--text-secondary)]">{unsure > 0 ? `${unsure} ${unsure === 1 ? 'needs' : 'need'} a quick look. ` : ''}Nothing is saved until you confirm.</p>
      <div ref={list} className="grid min-w-0 items-start gap-3 lg:grid-cols-[repeat(auto-fit,minmax(33rem,1fr))] lg:gap-5">
        {cards.map((card) => (
          <article key={card.id} aria-label={card.name} className="card relative grid max-w-4xl grid-cols-[56px_minmax(0,1fr)] gap-3.5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-6">
            {card.preview ? (
              <a href={card.preview} target="_blank" rel="noreferrer" aria-label={`Open ${card.name}`} className="self-start">
                <img src={card.preview} alt="" className="h-25 w-14 rounded-lg border border-[var(--border-hairline)] object-cover lg:h-96 lg:w-full lg:bg-[var(--bg-raised)] lg:object-contain" />
              </a>
            ) : (
              <span className="h-25 w-14 rounded-lg bg-[var(--bg-raised)] lg:h-96 lg:w-full" />
            )}
            <div className="grid min-w-0 gap-2 pr-6">
              {card.status === 'reading' && (
                <p role="status" className="animate-pulse self-center">
                  Reading the photo…
                </p>
              )}
              {card.status === 'failed' && (
                <>
                  <p role="alert" className="text-error">
                    Could not read this photo: {card.reason}. Try again, or type it in.
                  </p>
                  <button type="button" className="link" onClick={() => retry(card.id)}>
                    Try again
                  </button>
                </>
              )}
              {card.status !== 'reading' && (
                <TransactionForm
                  categories={categories.data}
                  initial={card.status === 'ready' ? card.draft : undefined}
                  doubtful={card.status === 'ready' ? card.draft.doubtful : undefined}
                  submitLabel="Confirm"
                  quiet={ready.length > 1}
                  kept={edits(card.id)}
                  onEdit={(values) => keepEdits(card.id, values)}
                  onSave={async (transaction) => {
                    await create(transaction)
                    confirmed(card.id, transaction)
                  }}
                />
              )}
            </div>
            <button type="button" className="absolute top-1 right-1 grid size-11 cursor-pointer place-items-center text-muted" aria-label="Discard" onClick={() => remove(card.id)}>
              <X aria-hidden size={18} />
            </button>
          </article>
        ))}
      </div>
      {ready.length > 1 && (
        <div className="action-bar">
          <button
            type="button"
            className="btn btn-primary w-full lg:w-auto"
            // Each card saves itself; one that needs typing stays behind.
            onClick={() => list.current?.querySelectorAll('form').forEach((form) => form.requestSubmit())}
          >
            <Check aria-hidden size={18} />
            Confirm all {ready.length}
          </button>
        </div>
      )}
    </div>
  )
}
