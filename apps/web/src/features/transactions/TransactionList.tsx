import { useState, type ReactNode } from 'react'
import type { Amounts, Category, Transaction } from '../../lib/api'
import { relativeDay } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { formatPlain } from '../../lib/money'
import { Tile } from '../../ui/categoryIcon'

type Props = {
  transactions: Transaction[]
  categories: Category[]
  /** By date. A day can be split over two pages, so the rows cannot tell. */
  dayTotals: Record<string, Amounts>
  /** Controls shown under a row once it is tapped. */
  actions?: (transaction: Transaction) => ReactNode
  /** Puts days beside each other where there is room. */
  sideBySide?: boolean
}

/** The amount of an entry. Every line is rupiah, so the Rp is left out. An entry that is being checked is never hidden. */
export function EntryAmount({ type, amount, checking }: Pick<Transaction, 'type' | 'amount'> & { checking?: boolean }) {
  const { plain } = useMoney()
  const sign = { expense: '−', income: '+', moved: '' }[type]
  return (
    <span className={`entry-amount amount ${type === 'income' ? 'text-money-in' : type === 'moved' ? 'text-muted' : ''}`}>
      {sign}
      {checking ? formatPlain(amount) : plain(amount)}
    </span>
  )
}

/** Rows grouped by day, in the order given, with what each day took. */
export function TransactionList({ transactions, categories, dayTotals, actions, sideBySide }: Props) {
  const { plain } = useMoney()
  const [open, setOpen] = useState('')
  if (transactions.length === 0) return <p className="text-muted">Nothing saved yet.</p>

  const categoryOf = new Map(categories.map((category) => [category.id, category]))
  const days = new Map<string, Transaction[]>()
  for (const t of transactions) days.set(t.date, [...(days.get(t.date) ?? []), t])

  return (
    <div className={`days ${sideBySide ? 'two' : ''}`}>
      {[...days].map(([date, rows]) => (
        <section key={date} className="part gap-1!">
          <div className="part-h">
            <h2>{relativeDay(date)}</h2>
            {dayTotals[date]?.spent > 0 && <span className="amount">{plain(dayTotals[date].spent)}</span>}
          </div>
          <ul>
            {rows.map((t) => {
              const moved = t.type === 'moved'
              const category = categoryOf.get(t.categoryId)
              const content = (
                <>
                  <Tile emoji={category?.emoji} moved={moved} />
                  <span className="min-w-0 flex-1">
                    <span className="entry-name">{t.merchant}</span>
                    <span className="entry-meta">{[moved ? 'Only moved' : category?.name, t.source].filter(Boolean).join(', ')}</span>
                  </span>
                  <EntryAmount type={t.type} amount={t.amount} />
                </>
              )
              return (
                <li key={t.id}>
                  {actions ? (
                    <button type="button" className="entry cursor-pointer" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? '' : t.id)}>
                      {content}
                    </button>
                  ) : (
                    <div className="entry">{content}</div>
                  )}
                  {actions && open === t.id && actions(t)}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
