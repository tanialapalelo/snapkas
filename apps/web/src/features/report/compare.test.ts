import { expect, it } from 'vitest'
import { before, change, cumulative, inWords, percent, sameDaysBefore } from './compare'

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

it('compares a time that is not over with the same part of the one before', () => {
  const now = '2027-01-06' // a Wednesday
  expect(before('week', now, now)).toEqual({ from: '2026-12-28', to: '2026-12-30', name: 'last week by now' })
  expect(before('month', now, now)).toEqual({ from: '2026-12-01', to: '2026-12-06', name: '1–6 Dec' })
  expect(before('month', '2027-01-01', '2027-01-01').name).toBe('1 Dec')
  expect(before('year', now, now)).toEqual({ from: '2026-01-01', to: '2026-01-06', name: '2026' })
})

it('compares a time that is over with the whole one before', () => {
  const now = '2027-01-06'
  expect(before('week', '2026-12-24', now)).toEqual({ from: '2026-12-14', to: '2026-12-20', name: 'the week before' })
  expect(before('month', '2026-12-24', now)).toEqual({ from: '2026-11-01', to: '2026-11-30', name: 'November' })
  expect(before('year', '2026-12-24', now)).toEqual({ from: '2025-01-01', to: '2025-12-31', name: '2025' })
})

it('says a change in words', () => {
  expect([0.13, -0.5, 0.001].map(inWords)).toEqual(['13% more than', '50% less than', 'About as much as'])
})
