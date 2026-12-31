import { describe, expect, it } from 'vitest'
import { barsOf, overview, rangeOf } from './periods'

// 1 December 2026 is a Tuesday.
const now = '2026-12-17'
const month = { spent: 7_842_300, income: 14_250_000 }
const base = { date: now, now, month, range: month, reserved: 1_450_000 }

describe('rangeOf', () => {
  it('runs a week from Monday, across a month', () => {
    expect(rangeOf('week', '2026-12-01')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    expect(rangeOf('month', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
})

describe('overview', () => {
  it('matches the design: left, room used and the daily amount', () => {
    const view = overview({ ...base, period: 'month' })
    expect(view.headline).toBe(4_957_700)
    expect(Math.round((view.runway?.used ?? 0) * 100)).toBe(61)
    expect(Math.round((view.runway?.passed ?? 0) * 100)).toBe(55)
    expect(view.careful).toBe(true)
    expect(view.advice).toEqual({ kind: 'daily', amount: 354_000 })
  })

  it('keeps goal money out of what is left, so it agrees with the daily amount', () => {
    const view = overview({ ...base, period: 'month' })
    expect(view.setAside).toBe(1_450_000)
    expect(Math.floor(view.headline / 14 / 1000) * 1000).toBe(354_000)
    const past = overview({ ...base, period: 'month', date: '2026-11-30' })
    expect(past).toMatchObject({ label: 'Left that month', headline: 6_407_700, setAside: 0 })
  })

  it('has no room to talk about before any income', () => {
    const empty = { spent: 50_000, income: 0 }
    const view = overview({ ...base, period: 'day', month: empty, range: empty, reserved: 0 })
    expect(view).toMatchObject({ label: 'Spent', headline: 50_000, runway: null, advice: { kind: 'no-income' } })
  })

  it('says what was spent, not a debt, in a month that has no income yet', () => {
    const empty = { spent: 50_000, income: 0 }
    const view = overview({ ...base, period: 'month', month: empty, range: empty, toPay: 350_000 })
    expect(view).toMatchObject({ label: 'Spent this month', headline: 50_000, toPay: 350_000, careful: false, advice: { kind: 'no-income' } })
  })

  it('keeps what is still to be paid out of what is left', () => {
    const before = overview({ ...base, period: 'month' })
    const after = overview({ ...base, period: 'month', toPay: 350_000 })
    expect(before.headline - after.headline).toBe(350_000)
    // Paying it changes nothing: it was counted already.
    const paid = overview({ ...base, period: 'month', month: { ...base.month, spent: base.month.spent + 350_000 } })
    expect(paid.headline).toBe(after.headline)
    expect(paid.advice).toEqual(after.advice)
  })

  it('never advises a negative amount', () => {
    const over = { spent: 20_000_000, income: 1_000_000 }
    expect(overview({ ...base, period: 'month', month: over, range: over }).advice).toEqual({ kind: 'daily', amount: 0 })
  })
})

describe('barsOf', () => {
  it('fills the days without entries and marks the future', () => {
    const bars = barsOf('month', now, [{ date: '2026-12-02', spent: 5, income: 0 }], now)
    expect(bars).toHaveLength(31)
    expect(bars[1]).toMatchObject({ spent: 5, future: false })
    expect(bars[17].future).toBe(true)
  })
})
