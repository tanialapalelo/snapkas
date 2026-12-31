import { describe, expect, it } from 'vitest'
import { dayBars, monthBars, monthNow, rangeOf } from './periods'

// 1 December 2026 is a Tuesday.
const now = '2026-12-17'
const month = { spent: 7_842_300, income: 14_250_000 }
const base = { now, month, reserved: 1_450_000, toPay: 0, toCome: 0 }

describe('rangeOf', () => {
  it('runs a week from Monday, across a month', () => {
    expect(rangeOf('week', '2026-12-01')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    expect(rangeOf('month', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
})

describe('monthNow', () => {
  it('keeps goal money out of what is left, so it agrees with the daily amount', () => {
    const view = monthNow(base)
    expect(view).toEqual({ label: 'Left until 31 December', amount: 4_957_700, daily: 354_000, toPay: 0, toCome: 0, setAside: 1_450_000 })
    expect(Math.floor(view.amount / 14 / 1000) * 1000).toBe(view.daily)
  })

  it('says what was spent, not a debt, in a month that has no income yet', () => {
    const view = monthNow({ ...base, month: { spent: 50_000, income: 0 }, toPay: 350_000 })
    expect(view).toEqual({ label: 'Spent in December', amount: 50_000, daily: null, toPay: 350_000, toCome: 0, setAside: 0 })
  })

  it('keeps what is still to be paid out of what is left', () => {
    const before = monthNow(base)
    const after = monthNow({ ...base, toPay: 350_000 })
    expect(before.amount - after.amount).toBe(350_000)
    // Paying it changes nothing: it was counted already.
    expect(monthNow({ ...base, month: { ...month, spent: month.spent + 350_000 } })).toMatchObject({ amount: after.amount, daily: after.daily })
  })

  it('counts the salary of the 25th from the 1st, so its day changes nothing', () => {
    const waiting = monthNow({ ...base, now: '2027-01-01', month: { spent: 53_000, income: 0 }, reserved: 0, toCome: 9_250_000 })
    expect(waiting).toMatchObject({ label: 'Left until 31 January', amount: 9_197_000, toCome: 9_250_000 })
    expect(monthNow({ ...base, now: '2027-01-01', month: { spent: 53_000, income: 9_250_000 }, reserved: 0 }).amount).toBe(waiting.amount)
  })

  it('gives the first day the whole month, and the last day all that is left', () => {
    const fresh = { ...base, month: { spent: 0, income: 3_000_000 }, reserved: 0 }
    expect(monthNow({ ...fresh, now: '2027-01-01' })).toMatchObject({ label: 'Left until 31 January', daily: 100_000 })
    expect(monthNow({ ...fresh, now: '2027-01-31' }).daily).toBe(3_000_000)
  })

  it('never says to spend a negative amount, nor sets aside more than came in', () => {
    const view = monthNow({ ...base, month: { spent: 20_000_000, income: 1_000_000 } })
    expect(view).toMatchObject({ amount: -20_000_000, daily: 0, setAside: 1_000_000 })
  })
})

describe('bars', () => {
  it('fills the days without entries and marks the future', () => {
    const bars = dayBars(rangeOf('month', now), [{ date: '2026-12-02', spent: 5, income: 0 }], now)
    expect(bars).toHaveLength(31)
    expect(bars[1]).toMatchObject({ spent: 5, future: false })
    expect(bars[17].future).toBe(true)
  })

  it('names each of the last seven days, across a year', () => {
    const bars = dayBars({ from: '2026-12-26', to: '2027-01-01' }, [], '2027-01-01')
    expect(bars.map((bar) => bar.label).join(' ')).toBe('Sat Sun Mon Tue Wed Thu Fri')
  })

  it('adds a month up', () => {
    const bars = monthBars('2026', [{ date: '2026-12-02', spent: 5, income: 1 }, { date: '2026-12-09', spent: 6, income: 0 }], now)
    expect(bars[11]).toMatchObject({ key: '2026-12', spent: 11, income: 1, future: false })
  })
})
