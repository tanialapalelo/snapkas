import type { Repeat } from '../../lib/api'
import { addDays, addMonths, dayOfMonth, daysInMonth, shortDate, weekday } from '../../lib/dates'

type Rhythm = Pick<Repeat, 'every' | 'starts'>

/** The first day it falls on from a date on. The server keeps the same rule: a missing 31st is the month's last day. */
export function nextDay({ every, starts }: Rhythm, from: string): string {
  if (from <= starts) return starts
  if (every === 'week') return addDays(from, (weekday(starts) - weekday(from) + 7) % 7)
  for (let month = starts.slice(0, 7); ; month = addMonths(month, every === 'year' ? 12 : 1)) {
    const day = `${month}-${String(Math.min(dayOfMonth(starts), daysInMonth(month))).padStart(2, '0')}`
    if (day >= from) return day
  }
}

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const ordinal = (n: number) => `${n}${n > 10 && n < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`

/** "Every month on the 5th". */
export function rhythm({ every, starts }: Rhythm): string {
  if (every === 'week') return `Every ${weekdays[weekday(starts)]}`
  if (every === 'year') return `Every year on ${shortDate(starts)}`
  const day = dayOfMonth(starts)
  if (day <= 28) return `Every month on the ${ordinal(day)}`
  return `Every month on the ${ordinal(day)}, or the last day`
}
