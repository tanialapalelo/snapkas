import { useQuery } from '@tanstack/react-query'
import { getHabits, type Habits } from '../../lib/api'

const none: Habits = { places: [], often: [], sources: [], last: '' }

/** What was recorded before. Without it everything still works, with more asking. */
export function useHabits(): Habits {
  return useQuery({ queryKey: ['habits'], queryFn: getHabits }).data ?? none
}
