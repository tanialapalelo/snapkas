import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../../App'
import { addDays } from '../../lib/dates'
import { fakeApi, today } from '../../test/fakeApi'

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const kopi = (date: string) => ({ id: date, type: 'expense', amount: 25000, merchant: 'Kopi', date, categoryId: 'c1', source: 'GoPay' })
function open() {
  window.history.pushState({}, '', '/me')
  render(<App />)
}
const card = () => screen.queryByRole('region', { name: 'Catch up' })

it('offers to catch up after three quiet days, until it is closed', async () => {
  fakeApi({ rows: [kopi(addDays(today, -4))] })
  open()
  await waitFor(() => expect(card()?.textContent).toMatch(/Nothing since \w+day\. Send a screenshot/))
  fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
  expect(card()).toBeNull()

  // Also after opening the page again.
  cleanup()
  open()
  await screen.findByRole('region', { name: 'This week' })
  expect(card()).toBeNull()

  // The next gap is a new one.
  cleanup()
  fakeApi({ rows: [kopi(addDays(today, -4)), { ...kopi(addDays(today, -5)), id: 'x' }].slice(1) })
  open()
  await waitFor(() => expect(card()).not.toBeNull())
})

it('says nothing about a gap of three days, or to a new account', async () => {
  for (const rows of [[kopi(addDays(today, -3))], []]) {
    fakeApi({ rows })
    open()
    await screen.findByRole('region', { name: 'This week' })
    expect(card()).toBeNull()
    cleanup()
  }
})

it('tells three facts about the week', async () => {
  const salary = { ...kopi(today), type: 'income', amount: 9_000_000, categoryId: 'c3' }
  fakeApi({ rows: [salary], week: { spent: 412000, difference: { categoryId: 'c1', spent: 300000, usual: 210000 } } })
  open()
  const week = await screen.findByRole('region', { name: 'This week' })
  expect([...week.querySelectorAll('li')].map((li) => li.textContent?.replace(/\u00a0/g, ' '))).toEqual([
    'You spent Rp 412.000.',
    'Food & drink: Rp 90.000 more than in a normal week by now.',
    expect.stringMatching(/^Rp [\d.]+ (a day is left until the month ends|is left for today, the last day of the month)\.$/),
  ])
})
