import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { listCategories, listTransactions, type Category, type Transaction } from '../../lib/api'
import { currentMonth } from '../../lib/month'
import { LoadFailed } from '../../ui/LoadFailed'
import { TransactionForm } from './TransactionForm'
import { TransactionList } from './TransactionList'
import { useTransactionChanges } from './useTransactionChanges'

/** The buttons of one row: edit, or delete after asking. */
function RowActions({ transaction, categories }: { transaction: Transaction; categories: Category[] }) {
  const { update, remove } = useTransactionChanges()
  const [mode, setMode] = useState<'closed' | 'editing' | 'deleting'>('closed')
  const button = 'min-h-11 underline'

  if (mode === 'editing') {
    return (
      <div className="grid gap-2 pt-3">
        <TransactionForm
          categories={categories}
          initial={transaction}
          editing={transaction.id}
          submitLabel="Save changes"
          onSave={async (changed) => {
            await update(changed)
            setMode('closed')
          }}
        />
        <button type="button" className={button} onClick={() => setMode('closed')}>
          Cancel
        </button>
      </div>
    )
  }
  return (
    <div className="flex justify-end gap-4 text-sm text-muted">
      {mode === 'deleting' ? (
        <>
          <span className="self-center">{remove.isError ? 'Not deleted.' : 'Delete this?'}</span>
          <button type="button" className={`${button} text-error`} disabled={remove.isPending} onClick={() => remove.mutate(transaction.id)}>
            Yes, delete
          </button>
          <button type="button" className={button} onClick={() => setMode('closed')}>
            Keep
          </button>
        </>
      ) : (
        <>
          <button type="button" className={button} aria-label={`Edit ${transaction.merchant}`} onClick={() => setMode('editing')}>
            Edit
          </button>
          <button type="button" className={button} aria-label={`Delete ${transaction.merchant}`} onClick={() => setMode('deleting')}>
            Delete
          </button>
        </>
      )}
    </div>
  )
}

export function TransactionsScreen() {
  const [params] = useSearchParams()
  const [chosenMonth, setMonth] = useState(() => params.get('month')?.match(/^\d{4}-\d{2}$/)?.[0])
  const month = chosenMonth ?? currentMonth()
  const [page, setPage] = useState(1)
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const list = useQuery({ queryKey: ['transactions', month, page], queryFn: () => listTransactions(month, page) })
  const { create } = useTransactionChanges()

  // A failed refresh keeps what is on screen, including a half-typed edit.
  if ((categories.isError && !categories.data) || (list.isError && !list.data)) {
    return (
      <LoadFailed
        onRetry={() => {
          void categories.refetch()
          void list.refetch()
        }}
      />
    )
  }

  return (
    <div className="grid gap-6">
      <label>
        Month
        <input
          type="month"
          className="h-11 w-full rounded-lg border border-line bg-surface px-3"
          value={month}
          onChange={(event) => {
            if (!event.target.value) return
            setMonth(event.target.value)
            setPage(1)
          }}
        />
      </label>
      {!categories.data || !list.data ? (
        <p className="text-muted">Loading…</p>
      ) : (
        <>
          <TransactionList
            transactions={list.data.transactions}
            categories={categories.data}
            dayTotals={list.data.dayTotals}
            actions={(t) => <RowActions transaction={t} categories={categories.data} />}
          />
          {(page > 1 || list.data.hasMore) && (
            <nav className="flex justify-between">
              <button type="button" className="min-h-11 px-2 underline disabled:opacity-40" disabled={page === 1} onClick={() => setPage(page - 1)}>
                Newer
              </button>
              <button type="button" className="min-h-11 px-2 underline disabled:opacity-40" disabled={!list.data.hasMore} onClick={() => setPage(page + 1)}>
                Older
              </button>
            </nav>
          )}
          <details className="rounded-xl bg-surface p-4">
            <summary className="cursor-pointer font-semibold">Add by hand</summary>
            <div className="pt-3">
              <TransactionForm categories={categories.data} onSave={create} />
            </div>
          </details>
        </>
      )}
    </div>
  )
}
