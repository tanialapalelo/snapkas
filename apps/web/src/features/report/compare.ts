import type { Stats } from '../../lib/api'
import { addDays, addMonths, dayOfMonth, daysInMonth, monthName, monthRange, monthShort } from '../../lib/dates'
import { rangeOf, type Period } from '../home/periods'

const pad = (n: number) => String(n).padStart(2, '0')

/** The same days of the month before, so a half month is not compared with a whole one. */
export function sameDaysBefore(month: string, day: number) {
  const before = addMonths(month, -1)
  return { from: monthRange(before).from, to: `${before}-${pad(Math.min(day, daysInMonth(before)))}` }
}

/** What a time is compared with: the same part of the one before, or all of it once it is over. */
export function before(period: Period, date: string, now: string): { from: string; to: string; name: string } {
  const range = rangeOf(period, date)
  const current = now <= range.to
  if (period === 'week') {
    return { from: addDays(range.from, -7), to: addDays(current ? now : range.to, -7), name: current ? 'last week by now' : 'the week before' }
  }
  if (period === 'year') {
    const year = String(Number(range.from.slice(0, 4)) - 1)
    const last = current ? now.slice(4).replace('-02-29', '-02-28') : '-12-31'
    return { from: `${year}-01-01`, to: `${year}${last}`, name: year }
  }
  const month = range.from.slice(0, 7)
  const earlier = monthRange(addMonths(month, -1))
  if (!current) return { ...earlier, name: monthName(earlier.from.slice(0, 7)) }
  const same = sameDaysBefore(month, dayOfMonth(now))
  const last = dayOfMonth(same.to)
  return { ...same, name: `${last > 1 ? `1–${last}` : 1} ${monthShort(same.from.slice(0, 7))}` }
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

/** The same before a name: "13% more than". */
export function inWords(share: number): string {
  const size = Math.round(Math.abs(share) * 100)
  if (size === 0) return 'About as much as'
  return `${size}% ${share > 0 ? 'more' : 'less'} than`
}
