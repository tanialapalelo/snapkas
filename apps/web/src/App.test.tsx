import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from './App'
import { fakeApi, today } from './test/fakeApi'

// Mid-month: on the last day "a day until the month ends" equals what is left.
vi.hoisted(() => vi.setSystemTime('2026-12-15T12:00:00'))

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

function open(path: string) {
  window.history.pushState({}, '', path)
  render(<App />)
}

const kopi = { id: 'k1', type: 'expense', amount: 25000, merchant: 'Kopi', date: today, categoryId: 'c1', source: 'GoPay' }
const pay = { id: 'p1', type: 'income', amount: 900000, merchant: 'Studio', date: today, categoryId: 'c3', source: 'BCA' }

it('shows what is left, and hides the amounts on request', async () => {
  fakeApi({ rows: [kopi, { ...kopi, id: 'k2' }, pay] })
  open('/me')
  const summary = await screen.findByRole('region', { name: 'Summary' })
  expect(summary.textContent).toContain('Left until 31 DecemberRp 850.000')
  expect(summary.textContent).toMatch(/Rp\s53\.000 a day is left\./)

  fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }))
  expect(summary.textContent).toContain('Rp ••••••')
  expect(document.body.textContent).not.toMatch(/850\.000|25\.000|53\.000/)
})

it('edits a row, and deletes only after asking', async () => {
  const { sent } = fakeApi({ rows: [kopi] })
  open('/me/activity')
  fireEvent.click(await screen.findByRole('button', { name: /Kopi/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Edit Kopi' }))
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '40.000' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(sent).toMatchObject([{ id: 'k1', amount: 40000, source: 'GoPay' }]))

  fireEvent.click(await screen.findByRole('button', { name: 'Delete Kopi' }))
  expect(screen.getByText('Kopi')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))
  expect(await screen.findByText('Nothing saved yet.')).toBeTruthy()
})

it('asks the API for what is searched and filtered', async () => {
  const { searches } = fakeApi({ rows: [kopi] })
  open('/me/activity')
  fireEvent.change(await screen.findByLabelText('Search shops or amounts'), { target: { value: 'kopi' } })
  fireEvent.click(screen.getByRole('button', { name: 'Income' }))
  await waitFor(() => expect(searches.at(-1)?.get('type')).toBe('income'))
  expect(searches.at(-1)?.get('q')).toBe('kopi')
})

it('reports the month, and writes a summary only when asked', async () => {
  fakeApi({ rows: [kopi, pay] })
  open('/me/report')
  expect(await screen.findByText('By category')).toBeTruthy()
  expect(screen.queryByText('You spent less than last month.')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Write a summary' }))
  expect(await screen.findByText('You spent less than last month.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'year' }))
  expect((await screen.findByRole('region', { name: 'Total' })).textContent).toMatch(/Spent in 2026Rp 25\.000Rp\s900\.000 came in, and Rp\s875\.000 of it was kept\./)
})

it('goes back to a time that is over, and reads one day of it', async () => {
  fakeApi({ rows: [{ ...kopi, date: '2026-11-10' }] })
  open('/me/report')
  fireEvent.click(await screen.findByRole('button', { name: 'Previous month' }))
  expect(await screen.findByText('Spent in November')).toBeTruthy()
  // Claude writes about the present only.
  expect(screen.queryByText('Summary')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Tue 10 Nov, spent/ }))
  expect(screen.getByRole('link', { name: 'See the entries' }).getAttribute('href')).toBe('/me/activity?month=2026-11')
  fireEvent.keyDown(screen.getByRole('button', { name: /^Tue 10 Nov/ }), { key: 'ArrowRight' })
  expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Wed 11 Nov/)
  fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
  expect(await screen.findByText('Spent in December so far')).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Next month' }).disabled).toBe(true)
})

it('creates a goal, adds money to it and takes it back', async () => {
  fakeApi()
  open('/me/goals')
  fireEvent.click(await screen.findByRole('button', { name: 'Create your first goal' }))
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Trip' } })
  fireEvent.change(screen.getByLabelText('Target'), { target: { value: '2.000.000' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save goal' }))

  fireEvent.click(await screen.findByRole('button', { name: 'Add money' }))
  fireEvent.click(screen.getByRole('button', { name: 'Add to goal' }))
  expect(await screen.findByText(/saved of Rp 2.000.000, 25%/)).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByText(/saved of Rp 2.000.000, 0%/)).toBeTruthy()
})

it('shows the landing page to a visitor, and the app to a signed-in user', async () => {
  fakeApi({ signedIn: false })
  open('/')
  expect((await screen.findByRole('link', { name: 'Sign up' })).getAttribute('href')).toBe('/signup')
  cleanup()

  fakeApi()
  open('/')
  expect(await screen.findByRole('link', { name: 'Settings' })).toBeTruthy()
  expect(window.location.pathname).toBe('/me')
})

it('sends a signed-out visitor to login, and back after logging out', async () => {
  fakeApi({ signedIn: false })
  open('/me')
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'me@example.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a long enough password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  fireEvent.click(await screen.findByRole('link', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Log out' }))
  expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy()
})

it('offers a retry when the API cannot be reached', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  open('/me')
  expect(await screen.findByRole('button', { name: 'Try again' }, { timeout: 10_000 })).toBeTruthy()
}, 15_000)
