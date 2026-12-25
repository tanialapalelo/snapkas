import type { Stats } from '../../lib/api'
import { addMonths, dayOfMonth, daysInMonth, monthRange } from '../../lib/dates'

const pad = (n: number) => String(n).padStart(2, '0')

/** The same days of the month before, so a half month is not compared with a whole one. */
export function sameDaysBefore(month: string, day: number) {
  const before = addMonths(month, -1)
  return { from: monthRange(before).from, to: `${before}-${pad(Math.min(day, daysInMonth(before)))}` }
}

/** What had been spent by the end of each of the first `days` days. */
export function cumulative(stats: Stats['days'], days: number): number[] {
  const spent = new Map(stats.map((d) => [dayOfMonth(d.date), d.spent]))
  let total = 0
  return Array.from({ length: days }, (_, i) => (total += spent.get(i + 1) ?? 0))
}

/** +0.13 is 13% more. Null when there was nothing to compare with. */
export const change = (now: number, before: number) => (before > 0 ? (now - before) / before : null)

export const percent = (share: number) => `${share > 0 ? '+' : ''}${Math.round(share * 100)}%`
