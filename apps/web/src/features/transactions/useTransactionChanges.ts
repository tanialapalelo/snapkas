import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createTransaction, createTransactions, deleteTransaction, updateTransaction } from '../../lib/api'

/** Every change refreshes each screen that shows money. */
export function useTransactionChanges() {
  const client = useQueryClient()
  const onSuccess = () =>
    Promise.all(['transactions', 'stats', 'matches', 'habits', 'repeats', 'week', 'categories'].map((key) => client.invalidateQueries({ queryKey: [key] })))

  return {
    create: useMutation({ mutationFn: createTransaction, onSuccess }).mutateAsync,
    createAll: useMutation({ mutationFn: createTransactions, onSuccess }).mutateAsync,
    update: useMutation({ mutationFn: updateTransaction, onSuccess }).mutateAsync,
    remove: useMutation({ mutationFn: deleteTransaction, onSuccess }),
  }
}
