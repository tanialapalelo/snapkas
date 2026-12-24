import { useQuery } from '@tanstack/react-query'
import { getSummary, listCategories, listTransactions } from '../../lib/api'
import { formatRupiah } from '../../lib/money'
import { currentMonth } from '../../lib/month'
import { LoadFailed } from '../../ui/LoadFailed'
import { PhotoReview } from '../review/PhotoReview'
import { TransactionList } from '../transactions/TransactionList'
import { useTransactionChanges } from '../transactions/useTransactionChanges'

const RECENT = 5

export function DashboardScreen() {
  const month = currentMonth()
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const summary = useQuery({ queryKey: ['summary', month], queryFn: () => getSummary(month) })
  const recent = useQuery({ queryKey: ['transactions', month, 1], queryFn: () => listTransactions(month) })
  const { create } = useTransactionChanges()

  if (categories.isError || summary.isError || recent.isError) {
    return (
      <LoadFailed
        onRetry={() => {
          void categories.refetch()
          void summary.refetch()
          void recent.refetch()
        }}
      />
    )
  }
  if (!categories.data || !summary.data || !recent.data) return <p className="text-muted">Loading…</p>

  const categoryOf = new Map(categories.data.map((category) => [category.id, category]))
  const { left, spent, income, top } = summary.data

  return (
    <div className="grid gap-6">
      <section className="rounded-xl bg-surface p-4">
        <p className="text-muted">Left this month</p>
        <p className={`amount text-4xl font-bold ${left < 0 ? 'text-error' : ''}`}>{formatRupiah(left)}</p>
        <dl className="mt-3 flex gap-8">
          <div>
            <dt className="text-xs text-muted">Spent</dt>
            <dd className="amount">{formatRupiah(spent)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Income</dt>
            <dd className="amount text-money-in">{formatRupiah(income)}</dd>
          </div>
        </dl>
      </section>

      <PhotoReview categories={categories.data} onSave={create} />

      {top.length > 0 && (
        <section>
          <h2 className="pb-2 font-semibold">Top categories</h2>
          <ul className="divide-y divide-line rounded-xl bg-surface px-4">
            {top.map(({ categoryId, amount }) => (
              <li key={categoryId} className="flex justify-between gap-3 py-3">
                <span>
                  {categoryOf.get(categoryId)?.emoji} {categoryOf.get(categoryId)?.name}
                </span>
                <span className="amount">{formatRupiah(amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="pb-2 font-semibold">Recent</h2>
        <TransactionList transactions={recent.data.transactions.slice(0, RECENT)} categories={categories.data} />
      </section>
    </div>
  )
}
