import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

async function fillAndSave() {
  fireEvent.change(await screen.findByLabelText('Amount'), { target: { value: '25.000' } })
  fireEvent.change(screen.getByLabelText('Place'), { target: { value: 'Kopi' } })
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'c1' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
}

it('shows what is left, and hides the amounts on request', async () => {
  fakeApi({ rows: [kopi, pay] })
  open('/me')
  const summary = within(await screen.findByRole('region', { name: 'Summary' }))
  expect(summary.getByText('Rp 875.000')).toBeTruthy()
  expect(summary.getByText('Left to spend this month')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }))
  expect(screen.queryByText('Rp 875.000')).toBeNull()
  expect(summary.getAllByText('Rp ••••••').length).toBeGreaterThan(0)
})

it('retries a save by hand with the same id, then uses a new one', async () => {
  const { sent } = fakeApi({ failures: 1 })
  open('/me/add?by-hand=')
  await fillAndSave()
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect((await screen.findByRole('status')).textContent).toContain('Saved Kopi')
  await fillAndSave()
  await waitFor(() => expect(sent).toHaveLength(3))
  expect(sent[1].id).toBe(sent[0].id)
  expect(sent[2].id).not.toBe(sent[1].id)
})

it('never files an entry under a category nobody chose', async () => {
  const { sent } = fakeApi()
  open('/me/add?by-hand=')
  expect((await screen.findByLabelText<HTMLSelectElement>('Category')).value).toBe('')
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '25.000' } })
  fireEvent.change(screen.getByLabelText('Place'), { target: { value: 'Kopi' } })
  fireEvent.submit(screen.getByLabelText('Amount').closest('form')!)
  expect((await screen.findByRole('alert')).textContent).toBe('Choose a category')
  expect(sent).toHaveLength(0)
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
  expect(await screen.findByText(`Kept in ${today.slice(0, 4)}`)).toBeTruthy()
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
  expect(await screen.findByText(/saved of Rp 2.000.000 · 25%/)).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByText(/saved of Rp 2.000.000 · 0%/)).toBeTruthy()
})

it('shows the landing page to a visitor, and the app to a signed-in user', async () => {
  fakeApi({ signedIn: false })
  open('/')
  expect((await screen.findByRole('link', { name: 'Sign up' })).getAttribute('href')).toBe('/signup')
  cleanup()

  fakeApi()
  open('/')
  expect(await screen.findByRole('button', { name: 'Log out' })).toBeTruthy()
  expect(window.location.pathname).toBe('/me')
})

it('sends a signed-out visitor to login, and back after logging out', async () => {
  fakeApi({ signedIn: false })
  open('/me')
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'me@example.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a long enough password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Log out' }))
  expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy()
})

it('offers a retry when the API cannot be reached', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  open('/me')
  expect(await screen.findByRole('button', { name: 'Try again' }, { timeout: 10_000 })).toBeTruthy()
}, 15_000)
