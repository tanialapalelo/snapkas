import type { Amounts, Stats } from '../../lib/api'
import { addDays, dayLabel, dayOfMonth, daysInMonth, monthName, monthRange, monthShort, monthTitle, weekday } from '../../lib/dates'

export type Period = 'week' | 'month' | 'year'

export function rangeOf(period: Period, date: string): { from: string; to: string } {
  if (period === 'month') return monthRange(date.slice(0, 7))
  if (period === 'year') return { from: `${date.slice(0, 4)}-01-01`, to: `${date.slice(0, 4)}-12-31` }
  const monday = addDays(date, -weekday(date))
  return { from: monday, to: addDays(monday, 6) }
}

export function sum(days: Amounts[]): Amounts {
  return days.reduce((total, day) => ({ spent: total.spent + day.spent, income: total.income + day.income }), { spent: 0, income: 0 })
}

export type Bar = Amounts & {
  key: string
  /** Under the bar; empty for most days of a month. */
  label: string
  name: string
  future: boolean
}

/** One bar for each month of a year. */
export function monthBars(year: string, days: Stats['days'], now: string): Bar[] {
  return Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`
    return {
      key: month,
      label: monthShort(month)[0],
      name: monthTitle(month),
      future: month > now.slice(0, 7),
      ...sum(days.filter((day) => day.date.startsWith(month))),
    }
  })
}

/** One bar for each day, also for a day without entries. */
export function dayBars({ from, to }: { from: string; to: string }, days: Stats['days'], now: string): Bar[] {
  const byDate = new Map(days.map((day) => [day.date, day]))
  const long = addDays(from, 7) <= to
  const bars: Bar[] = []
  for (let key = from; key <= to; key = addDays(key, 1)) {
    const number = dayOfMonth(key)
    bars.push({
      key,
      label: long ? (number % 7 === 1 ? String(number) : '') : dayLabel(key).slice(0, 3),
      name: dayLabel(key),
      future: key > now,
      spent: byDate.get(key)?.spent ?? 0,
      income: byDate.get(key)?.income ?? 0,
    })
  }
  return bars
}

export const roundDown = (amount: number) => Math.floor(amount / 1000) * 1000

export type MonthNow = {
  label: string
  /** The big number: what is left, or what was spent while there is no income yet. May be negative. */
  amount: number
  /** What can be spent on each day that is left, or null while there is no income. */
  daily: number | null
  /** Rent and the like, taken off already because it is still to be paid. */
  toPay: number
  /** Salary and the like, counted already though it is still to come in. */
  toCome: number
  /** Income taken off already because goals need it this month. */
  setAside: number
}

type Input = {
  now: string
  /** Everything of this month so far. */
  month: Amounts
  /** Income promised to savings goals this month. */
  reserved: number
  toPay: number
  toCome: number
}

/** The one number of Snapkas: what this month still has to give. */
export function monthNow({ now, month, reserved, toPay, toCome }: Input): MonthNow {
  const id = now.slice(0, 7)
  // A month pays for itself, so a salary on the 25th counts from the 1st.
  // Without income "left" would be a number below zero that says nothing.
  const income = month.income + toCome
  if (income === 0) return { label: `Spent in ${monthName(id)}`, amount: month.spent, daily: null, toPay, toCome, setAside: 0 }
  // A goal cannot take more than came in.
  const setAside = Math.min(reserved, income)
  const left = income - setAside - month.spent - toPay
  const days = Math.max(1, daysInMonth(id) - dayOfMonth(now))
  return { label: `Left until ${daysInMonth(id)} ${monthName(id)}`, amount: left, daily: roundDown(Math.max(0, left) / days), toPay, toCome, setAside }
}
