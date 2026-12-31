import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { useSearchParams } from 'react-router'
import { listCategories, listTransactions, type TransactionType } from '../../lib/api'
import { addMonths, monthRange, monthTitle, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { CategoryIcon } from '../../ui/categoryIcon'
import { LoadFailed } from '../../ui/LoadFailed'
import { EyeButton, Header, Stepper } from '../../ui/Screen'
import { sum } from '../home/periods'
import { TransactionList } from '../transactions/TransactionList'
import { RowActions } from './RowActions'

type Filter = { type?: TransactionType; category?: string }

export function ActivityScreen() {
  const [params] = useSearchParams()
  const [chosenMonth, setMonth] = useState(() => params.get('month')?.match(/^\d{4}-\d{2}$/)?.[0])
  const month = chosenMonth ?? today().slice(0, 7)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>({})
  const [page, setPage] = useState(1)
  const { money } = useMoney()

  const search = { ...monthRange(month), q: useDeferredValue(query.trim()), ...filter, page }
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const list = useQuery({
    queryKey: ['transactions', search],
    queryFn: () => listTransactions(search),
    // Typing must not blank the list between two letters.
    placeholderData: keepPreviousData,
  })

  /** Every change of what is shown starts again at the first page. */
  function show(change: () => void) {
    change()
    setPage(1)
  }

  const chip = (label: string, next: Filter, icon?: React.ReactNode) => (
    <button key={label} type="button" className="chip" aria-pressed={filter.type === next.type && filter.category === next.category} onClick={() => show(() => setFilter(next))}>
      {icon}
      <span className="max-w-48 truncate">{label}</span>
    </button>
  )

  const totals = list.data ? sum(Object.values(list.data.dayTotals)) : null
  // A failed refresh keeps what is on screen, including a half-typed edit.
  const failed = (categories.isError && !categories.data) || (list.isError && !list.data)

  return (
    <div className="screen">
      <Header title="Activity" below={<Stepper title={monthTitle(month)} unit="month" later={month < today().slice(0, 7)} onStep={(by) => show(() => setMonth(addMonths(month, by)))} />}>
        <EyeButton />
      </Header>
      <div className="part gap-3!">
        <label className="input flex items-center gap-3">
          <Search aria-hidden size={20} className="flex-none text-muted" />
          <input
            type="search"
            aria-label="Search shops or amounts"
            placeholder="Search shops or amounts"
            className="min-w-0 flex-1 bg-transparent outline-none"
            maxLength={100}
            value={query}
            onChange={(e) => show(() => setQuery(e.target.value))}
          />
        </label>
        <div className="scroller" role="group" aria-label="Filter">
          {chip('All', {})}
          {chip('Spent', { type: 'expense' })}
          {chip('Income', { type: 'income' })}
          {chip('Moved', { type: 'moved' })}
          {categories.data?.map((c) => chip(c.name, { category: c.id }, <CategoryIcon emoji={c.emoji} />))}
        </div>
      </div>
      {failed ? (
        <LoadFailed
          onRetry={() => {
            void categories.refetch()
            void list.refetch()
          }}
        />
      ) : !categories.data || !list.data || !totals ? (
        <p className="text-muted">Loading…</p>
      ) : (
        <>
          <p>
            Spent <b className="amount">{money(totals.spent)}</b>. Income <b className="amount">{money(totals.income)}</b>.
          </p>
          {list.data.transactions.length === 0 && (query || filter.type || filter.category) ? (
            <p className="text-muted">Nothing matches.</p>
          ) : (
            <TransactionList transactions={list.data.transactions} categories={categories.data} dayTotals={list.data.dayTotals} actions={(t) => <RowActions transaction={t} categories={categories.data} />} />
          )}
          {(page > 1 || list.data.hasMore) && (
            <nav className="flex justify-between" aria-label="Pages">
              <button type="button" className="btn" disabled={page === 1} onClick={() => setPage(page - 1)}>
                Newer
              </button>
              <button type="button" className="btn" disabled={!list.data.hasMore} onClick={() => setPage(page + 1)}>
                Older
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
