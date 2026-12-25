import { expect, it } from 'vitest'
import { paceOf, reservedFor } from './pace'

const goal = {
  id: 'g',
  name: 'Trip',
  target: 15_000_000,
  due: '2027-06',
  saved: 6_300_000,
  months: ['07', '08', '09', '10', '11'].map((m) => ({ month: `2026-${m}`, amount: 1_260_000 })),
}

it('matches the design: needed, average and a month late', () => {
  expect(paceOf(goal, '2026-12')).toEqual({
    needed: 1_450_000,
    average: 1_260_000,
    thisMonth: 0,
    done: false,
    finish: '2027-07',
    late: true,
  })
})

it('keeps this month’s share the same after putting some of it in', () => {
  const paid = { ...goal, saved: goal.saved + 500_000, months: [...goal.months, { month: '2026-12', amount: 500_000 }] }
  expect(paceOf(paid, '2026-12').needed).toBe(1_450_000)
})

it('reserves nothing without a due month, or once reached', () => {
  expect(reservedFor([{ ...goal, due: '' }, { ...goal, saved: goal.target }], '2026-12')).toBe(0)
  expect(paceOf({ ...goal, months: [], saved: 0 }, '2026-12').average).toBeNull()
})

it('asks for everything left when the due month is here or past', () => {
  expect(paceOf({ ...goal, due: '2026-10' }, '2026-12').needed).toBe(8_700_000)
})
