import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createTransaction, listCategories, listTransactions } from '../../lib/api'
import { LoadFailed } from '../../ui/LoadFailed'
import { PhotoReview } from '../review/PhotoReview'
import { TransactionForm } from './TransactionForm'
import { TransactionList } from './TransactionList'

export function TransactionsScreen() {
  const queryClient = useQueryClient()
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const transactions = useQuery({ queryKey: ['transactions'], queryFn: listTransactions })
  const create = useMutation({
    mutationFn: createTransaction,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['transactions'] }),
  })

  if (categories.isError || transactions.isError) {
    return (
      <LoadFailed
        onRetry={() => {
          void categories.refetch()
          void transactions.refetch()
        }}
      />
    )
  }
  if (!categories.data || !transactions.data) return <p className="text-muted">Loading…</p>

  return (
    <div className="grid gap-8">
      <PhotoReview categories={categories.data} onSave={create.mutateAsync} />
      <TransactionForm categories={categories.data} onSave={create.mutateAsync} />
      <TransactionList transactions={transactions.data} categories={categories.data} />
    </div>
  )
}
