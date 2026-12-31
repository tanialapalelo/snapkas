import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { Amounts, Category, Transaction } from '../../lib/api'
import { relativeDay } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { CategoryIcon } from '../../ui/categoryIcon'

type Props = {
  transactions: Transaction[]
  categories: Category[]
  /** By date. A day can be split over two pages, so the rows cannot tell. */
  dayTotals: Record<string, Amounts>
  /** Controls shown under a row once it is tapped. */
  actions?: (transaction: Transaction) => ReactNode
  /** On a wide screen, one table with a column for the category and for the source. */
  table?: boolean
}

/** Rows grouped by day, in the order given, with each day's totals. */
export function TransactionList({ transactions, categories, dayTotals, actions, table }: Props) {
  const { money } = useMoney()
  const [open, setOpen] = useState('')
  if (transactions.length === 0) return <p className="card text-muted">Nothing saved yet.</p>

  const categoryOf = new Map(categories.map((category) => [category.id, category]))
  const days = new Map<string, Transaction[]>()
  for (const t of transactions) days.set(t.date, [...(days.get(t.date) ?? []), t])

  const totalsText = ({ spent, income }: Amounts) => [spent > 0 && `−${money(spent)}`, income > 0 && `+${money(income)}`].filter(Boolean).join(' · ')

  return (
    <div className={table ? 'ledger' : 'grid min-w-0 gap-3'}>
      {[...days].map(([date, rows]) => (
        <section key={date} className="card !py-1">
          <h3 className="flex justify-between gap-3 border-b border-[var(--border-hairline)] pt-3 pb-2 text-[13px] font-medium">
            <span>{relativeDay(date)}</span>
            <span className="amount text-[var(--text-secondary)]">{totalsText(dayTotals[date] ?? { spent: 0, income: 0 })}</span>
          </h3>
          <ul className="divide-y divide-[var(--border-hairline)]">
            {rows.map((t) => {
              const income = t.type === 'income'
              const moved = t.type === 'moved'
              const Arrow = moved ? ArrowLeftRight : income ? ArrowDownLeft : ArrowUpRight
              const category = categoryOf.get(t.categoryId)
              const kind = moved ? 'Only moved' : category?.name
              const content = (
                <>
                  <span className="badge-icon">
                    {moved ? <ArrowLeftRight aria-hidden size={18} strokeWidth={1.5} /> : <CategoryIcon emoji={category?.emoji} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-medium ${moved ? 'text-muted' : ''}`}>{t.merchant}</span>
                    <span className={`block truncate text-xs text-muted ${table ? 'lg:hidden' : ''}`}>{[kind, t.source].filter(Boolean).join(' · ')}</span>
                  </span>
                  {table && (
                    <>
                      <span className="hidden w-1/5 truncate text-sm text-[var(--text-secondary)] lg:block">{kind}</span>
                      <span className="hidden w-1/6 truncate text-sm text-muted lg:block">{t.source}</span>
                    </>
                  )}
                  <span className={`amount flex items-center justify-end gap-1 font-medium ${table ? 'lg:w-40' : ''} ${income ? 'text-money-in' : moved ? 'text-muted' : ''}`}>
                    <Arrow aria-hidden size={14} />
                    {income ? '+' : moved ? '' : '−'}
                    {money(t.amount)}
                  </span>
                </>
              )
              return (
                <li key={t.id} className="py-2.5">
                  {actions ? (
                    <button type="button" className="flex w-full cursor-pointer items-center gap-3 text-left" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? '' : t.id)}>
                      {content}
                    </button>
                  ) : (
                    <div className="flex items-center gap-3">{content}</div>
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
