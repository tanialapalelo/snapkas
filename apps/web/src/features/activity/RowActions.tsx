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
      <div className="grid max-w-xl gap-1 pt-3">
        <TransactionForm
          categories={categories}
          editing={transaction}
          onSave={async (changed) => {
            await update(changed)
            setMode('closed')
          }}
        />
        <button type="button" className="link" onClick={() => setMode('closed')}>
          Cancel
        </button>
      </div>
    )
  }
  return (
    <div className="flex justify-end gap-4 text-sm">
      {mode === 'deleting' ? (
        <>
          <span className="self-center">{remove.isError ? 'Not deleted.' : 'Delete this?'}</span>
          <button type="button" className="link !text-error" disabled={remove.isPending} onClick={() => remove.mutate(transaction.id)}>
            Yes, delete
          </button>
          <button type="button" className="link" onClick={() => setMode('closed')}>
            Keep
          </button>
        </>
      ) : (
        <>
          <button type="button" className="link" aria-label={`Edit ${transaction.merchant}`} onClick={() => setMode('editing')}>
            Edit
          </button>
          <button type="button" className="link" aria-label={`Repeat ${transaction.merchant}`} onClick={() => setMode('repeating')}>
            Repeat
          </button>
          <button type="button" className="link" aria-label={`Delete ${transaction.merchant}`} onClick={() => setMode('deleting')}>
            Delete
          </button>
        </>
      )}
      {mode === 'repeating' && <RepeatForm from={{ ...transaction, starts: transaction.date }} categories={categories} onClose={() => setMode('closed')} />}
    </div>
  )
}
