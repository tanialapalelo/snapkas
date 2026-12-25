import type { ReactNode } from 'react'
import type { Category, Transaction } from '../../lib/api'
import { formatRupiah } from '../../lib/money'
import { dayLabel } from '../../lib/month'

type Props = {
  transactions: Transaction[]
  categories: Category[]
  /** By date. A day can be split over two pages, so the rows cannot tell. */
  dayTotals: Record<string, number>
  /** Extra controls under a row. */
  actions?: (transaction: Transaction) => ReactNode
}

const signed = (t: Transaction) => (t.type === 'income' ? t.amount : -t.amount)

const money = (amount: number) => `${amount > 0 ? '+' : ''}${formatRupiah(amount)}`

/** Rows grouped by day, in the order given, with each day's total. */
export function TransactionList({ transactions, categories, dayTotals, actions }: Props) {
  if (transactions.length === 0) return <p className="text-muted">Nothing saved yet.</p>

  const emojiOf = new Map(categories.map((category) => [category.id, category.emoji]))
  const days = new Map<string, Transaction[]>()
  for (const t of transactions) days.set(t.date, [...(days.get(t.date) ?? []), t])

  return (
    <div className="grid gap-4">
      {[...days].map(([date, rows]) => (
        <section key={date}>
          <h3 className="flex justify-between px-4 pb-1 text-xs text-muted">
            <span>{dayLabel(date)}</span>
            <span className="amount">{money(dayTotals[date] ?? 0)}</span>
          </h3>
          <ul className="divide-y divide-line rounded-xl bg-surface px-4">
            {rows.map((t) => (
              <li key={t.id} className="py-3">
                <div className="flex items-center gap-3">
                  <span aria-hidden>{emojiOf.get(t.categoryId)}</span>
                  <p className="min-w-0 flex-1 truncate">{t.merchant}</p>
                  <span className={`amount ${t.type === 'income' ? 'text-money-in' : ''}`}>{money(signed(t))}</span>
                </div>
                {actions?.(t)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
