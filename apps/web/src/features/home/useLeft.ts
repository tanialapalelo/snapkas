import { useQuery } from '@tanstack/react-query'
import { getStats } from '../../lib/api'
import { dayOfMonth, daysInMonth, monthRange } from '../../lib/dates'
import { reservedFor } from '../goals/pace'
import { useGoals } from '../goals/useGoals'
import { useUpcoming } from '../repeats/useRepeats'
import { overview, roundDown, sum } from './periods'

/** What this month would leave after spending an amount, or null when that is not known. */
export function useLeftAfter(now: string): ((amount: number) => { left: number; daily: number | null }) | null {
  const month = monthRange(now.slice(0, 7))
  const stats = useQuery({ queryKey: ['stats', month.from, month.to], queryFn: () => getStats(month.from, month.to) })
  const goals = useGoals()
  const upcoming = useUpcoming()
  if (!stats.data || !goals.data || !upcoming.data) return null
  const totals = sum(stats.data.days)
  // Without income there is nothing to measure against.
  if (totals.income === 0) return null
  const { headline } = overview({ period: 'month', date: now, now, range: totals, month: totals, reserved: reservedFor(goals.data, now.slice(0, 7)), toPay: upcoming.data.toPay })
  const days = daysInMonth(now.slice(0, 7)) - dayOfMonth(now)
  return (amount) => ({ left: headline - amount, daily: days > 0 ? roundDown(Math.max(0, headline - amount) / days) : null })
}
