import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '../../App'
import { fakeApi, today } from '../../test/fakeApi'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const kopi = { id: 't1', type: 'expense', amount: 25000, merchant: 'Kopi', date: today, categoryId: 'c1', source: 'GoPay' }
const button = (name: string) => screen.findByRole('button', { name })
function open(path = '/me/settings') {
  window.history.pushState({}, '', path)
  render(<App />)
}
const names = () => within(screen.getByRole('region', { name: 'Categories' })).getAllByRole('button', { name: /^Change/ }).map((b) => b.getAttribute('aria-label'))

it('renames one, gives it an emoji and a limit', async () => {
  const { categoryCalls } = fakeApi()
  open()
  fireEvent.click(await button('Change Food & drink'))
  const sheet = screen.getByRole('dialog', { name: 'Change Food & drink' })
  fireEvent.change(within(sheet).getByLabelText('Name'), { target: { value: 'Makan' } })
  fireEvent.click(within(sheet).getByRole('button', { name: '🛒' }))
  fireEvent.change(within(sheet).getByLabelText(/Limit for a month/), { target: { value: '1500000' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
  expect((await button('Change Makan')).textContent).toMatch(/🛒Makan.*Rp.1\.500\.000 a month/)
  expect(categoryCalls).toEqual([{ method: 'PUT', id: 'c1', body: { name: 'Makan', type: 'expense', emoji: '🛒', limit: 1500000 } }])
})

it('changes the order', async () => {
  const { categoryCalls } = fakeApi()
  open()
  fireEvent.click(await button('Move Shopping up'))
  await waitFor(() => expect(names()).toEqual(['Change Shopping', 'Change Food & drink', 'Change Salary']))
  expect(categoryCalls[0].body).toEqual({ ids: ['c2', 'c1', 'c3'] })
  expect((screen.getByRole('button', { name: 'Move Shopping up' }) as HTMLButtonElement).disabled).toBe(true)
})

it('merges one that has entries, and deletes only one that has none', async () => {
  const { categoryCalls } = fakeApi({ rows: [kopi] })
  open()
  fireEvent.click(await button('Change Shopping'))
  expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy()
  fireEvent.keyDown(window, { code: 'Escape' })

  fireEvent.click(await button('Change Food & drink'))
  const sheet = screen.getByRole('dialog')
  expect(within(sheet).queryByRole('button', { name: 'Delete' })).toBeNull()
  expect((within(sheet).getByRole('button', { name: 'Merge' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(within(sheet).getByLabelText(/Put everything/), { target: { value: 'c2' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'Merge' }))
  await waitFor(() => expect(names()).toEqual(['Change Shopping', 'Change Salary']))
  expect(categoryCalls).toEqual([{ method: 'POST', id: 'c1', body: { into: 'c2' } }])
})

it('shows how much of a limit is used in the report', async () => {
  fakeApi({ rows: [kopi], limits: { c1: 100000 } })
  open('/me/report')
  expect(await screen.findByText(/Rp.75\.000 left of Rp.100\.000/)).toBeTruthy()
})
