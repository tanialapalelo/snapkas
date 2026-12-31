import { expect, it } from 'vitest'
import { nextDay, rhythm } from './days'

it.each([
  ['the day itself', 'month', '2026-12-31', '2026-12-31', '2026-12-31'],
  ['a month without a 31st', 'month', '2026-12-31', '2027-02-01', '2027-02-28'],
  ['the 31st again after it', 'month', '2026-12-31', '2027-03-01', '2027-03-31'],
  ['a leap day', 'year', '2024-02-29', '2024-03-01', '2025-02-28'],
  ['over the year', 'week', '2026-12-28', '2026-12-29', '2027-01-04'],
  ['the same weekday', 'week', '2026-12-28', '2027-01-11', '2027-01-11'],
  ['a start that is still to come', 'month', '2027-01-05', '2026-12-31', '2027-01-05'],
] as const)('finds the next day: %s', (_, every, starts, from, want) => expect(nextDay({ every, starts }, from)).toBe(want))

it('says when it comes back', () => {
  expect(rhythm({ every: 'month', starts: '2026-12-01' })).toBe('Every month on the 1st')
  expect(rhythm({ every: 'month', starts: '2026-12-12' })).toBe('Every month on the 12th')
  expect(rhythm({ every: 'month', starts: '2026-12-31' })).toBe('Every month on the 31st, or the last day')
  expect(rhythm({ every: 'week', starts: '2026-12-31' })).toBe('Every Thursday')
  expect(rhythm({ every: 'year', starts: '2026-12-31' })).toBe('Every year on 31 Dec')
})
