import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDeposit, deleteGoal, listGoals, saveGoal, undoDeposit } from '../../lib/api'

export const useGoals = () => useQuery({ queryKey: ['goals'], queryFn: listGoals })

export function useGoalChanges() {
  const client = useQueryClient()
  const onSuccess = () => client.invalidateQueries({ queryKey: ['goals'] })

  return {
    save: useMutation({ mutationFn: saveGoal, onSuccess }).mutateAsync,
    deposit: useMutation({ mutationFn: addDeposit, onSuccess }).mutateAsync,
    undo: useMutation({ mutationFn: undoDeposit, onSuccess }),
    remove: useMutation({ mutationFn: deleteGoal, onSuccess }),
  }
}
