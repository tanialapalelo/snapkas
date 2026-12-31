import { useQuery } from '@tanstack/react-query'
import { getStats } from '../../lib/api'
import { dayOfMonth, daysInMonth, monthRange, today } from '../../lib/dates'
import { paceOf, reservedFor } from '../goals/pace'
import { useGoals } from '../goals/useGoals'
import { useUpcoming } from '../repeats/useRepeats'
import { monthNow, roundDown, sum, type MonthNow } from './periods'

/** Where this month stands. Goals or repeats that fail to load must not take the number away. */
export function useMonthNow(): { month?: MonthNow & { goal?: string }; failed: boolean; retry: () => void } {
  const now = today()
  const { from, to } = monthRange(now.slice(0, 7))
  const stats = useQuery({ queryKey: ['stats', from, to], queryFn: () => getStats(from, to) })
  const goals = useGoals()
  const upcoming = useUpcoming()
  // Without waiting for these two the number would jump.
  const ready = stats.data && (goals.data || goals.isError) && (upcoming.data || upcoming.isError)
  return {
    month: ready
      ? {
          ...monthNow({ now, month: sum(stats.data.days), reserved: reservedFor(goals.data ?? [], now.slice(0, 7)), toPay: upcoming.data?.toPay ?? 0, toCome: upcoming.data?.toCome ?? 0 }),
          // The goal that still asks for money, not a finished one.
          goal: goals.data?.find((goal) => paceOf(goal, now.slice(0, 7)).needed)?.name,
        }
      : undefined,
    failed: stats.isError && !stats.data,
    retry: () => void stats.refetch(),
  }
}

/** What the month would leave after spending an amount, or null when that is not known. */
export function useLeftAfter(): ((amount: number) => { left: number; daily: number | null }) | null {
  const { month } = useMonthNow()
  if (!month || month.daily === null) return null
  const now = today()
  const days = daysInMonth(now.slice(0, 7)) - dayOfMonth(now)
  return (amount) => ({ left: month.amount - amount, daily: days > 0 ? roundDown(Math.max(0, month.amount - amount) / days) : null })
}
