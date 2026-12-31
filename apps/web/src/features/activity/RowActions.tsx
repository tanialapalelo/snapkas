import { useState } from 'react'
import type { Category, Transaction } from '../../lib/api'
import { TransactionForm } from '../transactions/TransactionForm'
import { RepeatForm } from '../repeats/RepeatForm'
import { useTransactionChanges } from '../transactions/useTransactionChanges'

/** The buttons of one row: edit, or delete after asking. */
export function RowActions({ transaction, categories }: { transaction: Transaction; categories: Category[] }) {
  const { update, remove } = useTransactionChanges()
  const [mode, setMode] = useState<'closed' | 'editing' | 'deleting' | 'repeating'>('closed')

  if (mode === 'editing') {
    return (
      <div className="ask my-2 max-w-xl">
        <TransactionForm
          categories={categories}
          editing={transaction}
          onSave={async (changed) => {
            await update(changed)
            setMode('closed')
          }}
        />
        <button type="button" className="btn" onClick={() => setMode('closed')}>
          Cancel
        </button>
      </div>
    )
  }
  return (
    <div className="answers pb-3 pl-15">
      {mode === 'deleting' ? (
        <>
          <span className="self-center pr-2 font-medium">{remove.isError ? 'Not deleted.' : 'Delete this?'}</span>
          <button type="button" className="btn btn-small text-error" disabled={remove.isPending} onClick={() => remove.mutate(transaction.id)}>
            Yes, delete
          </button>
          <button type="button" className="btn btn-small" onClick={() => setMode('closed')}>
            Keep
          </button>
        </>
      ) : (
        <>
          <button type="button" className="btn btn-small" aria-label={`Edit ${transaction.merchant}`} onClick={() => setMode('editing')}>
            Edit
          </button>
          <button type="button" className="btn btn-small" aria-label={`Repeat ${transaction.merchant}`} onClick={() => setMode('repeating')}>
            Repeat
          </button>
          <button type="button" className="btn btn-small" aria-label={`Delete ${transaction.merchant}`} onClick={() => setMode('deleting')}>
            Delete
          </button>
        </>
      )}
      {mode === 'repeating' && <RepeatForm from={{ ...transaction, starts: transaction.date }} categories={categories} onClose={() => setMode('closed')} />}
    </div>
  )
}
