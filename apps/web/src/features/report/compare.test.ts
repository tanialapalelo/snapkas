import { expect, it } from 'vitest'
import { change, cumulative, percent, sameDaysBefore } from './compare'

it('compares with the same days of the month before, however short it is', () => {
  expect(sameDaysBefore('2026-03', 31)).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  expect(sameDaysBefore('2027-01', 5)).toEqual({ from: '2026-12-01', to: '2026-12-05' })
})

it('adds the month up day by day', () => {
  const day = (date: string, spent: number) => ({ date, spent, income: 0 })
  expect(cumulative([day('2026-12-02', 10), day('2026-12-04', 5)], 5)).toEqual([0, 10, 10, 15, 15])
})

it('has no percentage against nothing', () => {
  expect(change(5, 0)).toBeNull()
  expect(percent(change(113, 100)!)).toBe('+13%')
  expect(percent(change(50, 100)!)).toBe('-50%')
})
