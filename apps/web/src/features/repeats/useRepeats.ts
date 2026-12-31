import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { answerRepeat, declineRepeat, deleteRepeat, getUpcoming, saveRepeat } from '../../lib/api'
import { today } from '../../lib/dates'

export function useUpcoming() {
  const now = today()
  return useQuery({ queryKey: ['repeats', now], queryFn: () => getUpcoming(now) })
}

export function useRepeatChanges() {
  const client = useQueryClient()
  const refresh = (...keys: string[]) => Promise.all(keys.map((key) => client.invalidateQueries({ queryKey: [key] })))
  const onSuccess = () => refresh('repeats', 'categories')
  return {
    save: useMutation({ mutationFn: saveRepeat, onSuccess }),
    stop: useMutation({ mutationFn: deleteRepeat, onSuccess }),
    decline: useMutation({ mutationFn: declineRepeat, onSuccess }),
    // Also after a refusal: another tab may have answered.
    answer: useMutation({ mutationFn: answerRepeat, onSettled: () => refresh('repeats', 'transactions', 'stats', 'habits', 'matches', 'week', 'categories') }),
  }
}
