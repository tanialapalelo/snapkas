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

  // The photo cards need only the categories. Nothing else may take them away.
  if (!categories.data) {
    if (categories.isError) return <LoadFailed onRetry={() => void categories.refetch()} />
    return <p className="text-muted">Loading…</p>
  }

  const categoryOf = new Map(categories.data.map((category) => [category.id, category]))
  const numbers = summary.data
  const waiting =
    (summary.isError && !summary.data) || (recent.isError && !recent.data) ? (
      <LoadFailed
        onRetry={() => {
          void summary.refetch()
          void recent.refetch()
        }}
      />
    ) : (
      <p className="text-muted">Loading…</p>
    )

  return (
    <div className="grid gap-6">
      {numbers ? (
        <section className="rounded-xl bg-surface p-4">
          <p className="text-muted">Left this month</p>
          <p className={`amount text-4xl font-bold ${numbers.left < 0 ? 'text-error' : ''}`}>{formatRupiah(numbers.left)}</p>
          <dl className="mt-3 flex gap-8">
            <div>
              <dt className="text-xs text-muted">Spent</dt>
              <dd className="amount">{formatRupiah(numbers.spent)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Income</dt>
              <dd className="amount text-money-in">{formatRupiah(numbers.income)}</dd>
            </div>
          </dl>
        </section>
      ) : (
        waiting
      )}

      <PhotoReview categories={categories.data} onSave={create} />

      {numbers && numbers.top.length > 0 && (
        <section>
          <h2 className="pb-2 font-semibold">Top categories</h2>
          <ul className="divide-y divide-line rounded-xl bg-surface px-4">
            {numbers.top.map(({ categoryId, amount }) => (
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

      {recent.data && (
        <section>
          <h2 className="pb-2 font-semibold">Recent</h2>
          <TransactionList
            transactions={recent.data.transactions.slice(0, RECENT)}
            categories={categories.data}
            dayTotals={recent.data.dayTotals}
          />
        </section>
      )}
    </div>
  )
}
