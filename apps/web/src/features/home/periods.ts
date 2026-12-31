import type { Amounts, Stats } from '../../lib/api'
import { addDays, dayLabel, dayOfMonth, daysInMonth, monthRange, monthShort, monthTitle, parseDate, shortDate, weekday } from '../../lib/dates'

export type Period = 'day' | 'week' | 'month' | 'year'

export function rangeOf(period: Period, date: string): { from: string; to: string } {
  if (period === 'month') return monthRange(date.slice(0, 7))
  if (period === 'year') return { from: `${date.slice(0, 4)}-01-01`, to: `${date.slice(0, 4)}-12-31` }
  // The day view draws the week it belongs to.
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

export function barsOf(period: Period, date: string, days: Stats['days'], now: string): Bar[] {
  const { from, to } = rangeOf(period, date)
  if (period === 'year') {
    return Array.from({ length: 12 }, (_, i) => {
      const month = `${from.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`
      return {
        key: month,
        label: monthShort(month)[0],
        name: monthTitle(month),
        future: month > now.slice(0, 7),
        ...sum(days.filter((day) => day.date.startsWith(month))),
      }
    })
  }
  const byDate = new Map(days.map((day) => [day.date, day]))
  const bars: Bar[] = []
  for (let key = from; key <= to; key = addDays(key, 1)) {
    const number = dayOfMonth(key)
    bars.push({
      key,
      label: period === 'month' ? (number % 7 === 1 ? String(number) : '') : dayLabel(key).slice(0, 3),
      name: dayLabel(key),
      future: key > now,
      spent: byDate.get(key)?.spent ?? 0,
      income: byDate.get(key)?.income ?? 0,
    })
  }
  return bars
}

export type Overview = {
  title: string
  label: string
  /** The big number. May be negative. */
  headline: number
  /** Income kept out of the headline because goals need it this month. */
  setAside?: number
  /** Rent and the like, kept out of the headline because it is still to be paid. */
  toPay?: number
  /** How much of the room is used, and how far the period is, both 0..1 and up. */
  runway: { used: number; passed: number; unit: Period } | null
  careful: boolean
  advice: { kind: 'no-income' } | { kind: 'daily'; amount: number } | { kind: 'within' | 'over'; room: number } | { kind: 'kept'; share: number }
}

type Input = {
  period: Period
  date: string
  now: string
  /** Totals of the selected range. */
  range: Amounts
  /** Totals of the month the selected date is in: it decides the daily room. */
  month: Amounts
  /** Income already promised to savings goals this month. */
  reserved: number
  /** What comes back and is still to be paid this month. */
  toPay?: number
}

export const roundDown = (amount: number) => Math.floor(amount / 1000) * 1000

/** The numbers above the fold, for one period. */
export function overview({ period, date, now, range, month, reserved, toPay = 0 }: Input): Overview {
  if (period === 'year') {
    const year = date.slice(0, 4)
    const kept = range.income - range.spent
    const start = parseDate(`${year}-01-01`).getTime()
    const passed = year < now.slice(0, 4) ? 1 : (parseDate(now).getTime() - start) / (365 * 86_400_000)
    return {
      title: year === now.slice(0, 4) ? `${year} so far` : year,
      label: `Kept in ${year}`,
      headline: kept,
      runway: range.income > 0 ? { used: range.spent / range.income, passed, unit: period } : null,
      careful: kept < 0,
      advice: range.income > 0 ? { kind: 'kept', share: kept / range.income } : { kind: 'no-income' },
    }
  }

  const id = date.slice(0, 7)
  const length = daysInMonth(id)
  const room = Math.max(0, month.income - reserved)
  const daily = roundDown(room / length)

  if (period === 'month') {
    const elapsed = id < now.slice(0, 7) ? length : id > now.slice(0, 7) ? 0 : dayOfMonth(now)
    const remaining = Math.max(1, length - elapsed)
    const current = id === now.slice(0, 7)
    // A past month shows what was really left; this one, what can still be spent.
    const setAside = current ? month.income - room : 0
    const waiting = current ? toPay : 0
    const pace = elapsed > 0 ? (month.spent / elapsed) * length : 0
    if (month.income === 0) {
      // Without income "left" would be a number below zero that says nothing.
      return {
        title: monthTitle(id),
        label: current ? 'Spent this month' : 'Spent that month',
        headline: month.spent,
        toPay: waiting,
        runway: null,
        careful: false,
        advice: { kind: 'no-income' },
      }
    }
    return {
      title: monthTitle(id),
      label: current ? 'Left to spend this month' : 'Left that month',
      headline: month.income - setAside - month.spent - waiting,
      setAside,
      toPay: waiting,
      runway: room > 0 ? { used: month.spent / room, passed: elapsed / length, unit: period } : null,
      careful: pace > room || month.spent + waiting > room,
      // Income that is all promised to goals still leaves advice: spend nothing.
      advice: { kind: 'daily', amount: roundDown(Math.max(0, room - month.spent - waiting) / remaining) },
    }
  }

  const days = period === 'week' ? 7 : 1
  const allowed = daily * days
  const { from, to } = rangeOf(period === 'week' ? 'week' : 'day', date)
  const passed = period === 'day' ? 1 : now > to ? 1 : (weekday(now) + 1) / 7
  return {
    title: period === 'week' ? `${shortDate(from)} – ${shortDate(to)}` : dayLabel(date),
    label: allowed > 0 ? `Room left ${period === 'week' ? 'this week' : date === now ? 'today' : 'that day'}` : 'Spent',
    headline: allowed > 0 ? allowed - range.spent : range.spent,
    runway: allowed > 0 ? { used: range.spent / allowed, passed, unit: period } : null,
    careful: allowed > 0 && range.spent > allowed,
    advice: allowed > 0 ? { kind: range.spent > allowed ? 'over' : 'within', room: allowed } : { kind: 'no-income' },
  }
}
