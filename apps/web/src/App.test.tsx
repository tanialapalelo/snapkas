import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from './App'

beforeEach(() => window.history.pushState({}, '', '/me/transactions'))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const food = { id: 'c1', name: 'Food', type: 'expense', emoji: '🍜' }
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

/** A fake API. The first `failures` saves answer 500. */
function fakeApi({ failures = 0, signedIn = true } = {}) {
  const sent: { id: string; amount: number }[] = []
  const saved: { id: string }[] = []
  const today = new Date().toLocaleDateString('sv-SE')
  let user = signedIn ? { id: 'u1', email: 'me@example.com' } : null
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    if (url === '/api/me') return user ? json(user) : json({ error: 'not signed in' }, 401)
    if (url === '/api/auth/login') return json((user = { id: 'u1', email: 'me@example.com' }))
    if (url === '/api/auth/logout') {
      user = null
      return json({})
    }
    if (url === '/api/categories') return json([food])
    if (init?.method === 'DELETE') {
      saved.splice(0, saved.length, ...saved.filter((t) => !url.endsWith(t.id)))
      return json({})
    }
    if (init?.method !== 'POST') return json({ transactions: saved.map((t) => ({ ...t, date: today })), hasMore: false, dayTotals: saved.length ? { [today]: -25000 } : {} })
    const body = JSON.parse(String(init.body))
    sent.push(body)
    if (sent.length <= failures) return json({}, 500)
    saved.push(body)
    return json(body, 201)
  })
  return sent
}

async function fillAndSave() {
  fireEvent.change(await screen.findByLabelText('Amount'), { target: { value: '25.000' } })
  fireEvent.change(screen.getByLabelText('Merchant'), { target: { value: 'Kopi' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
}

it('saves a transaction and lists it', async () => {
  const sent = fakeApi()
  render(<App />)
  await fillAndSave()
  expect(await screen.findByText('−Rp 25.000', { selector: 'li span' })).toBeTruthy()
  expect(sent).toMatchObject([{ amount: 25000, merchant: 'Kopi', categoryId: 'c1' }])
})

it('retries with the same id, then uses a new one for the next entry', async () => {
  const sent = fakeApi({ failures: 1 })
  render(<App />)
  await fillAndSave()
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await screen.findByText('−Rp 25.000', { selector: 'li span' })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy())
  await fillAndSave()
  await waitFor(() => expect(sent).toHaveLength(3))
  expect(sent[1].id).toBe(sent[0].id)
  expect(sent[2].id).not.toBe(sent[1].id)
})

it('deletes only after asking', async () => {
  fakeApi()
  render(<App />)
  await fillAndSave()
  fireEvent.click(await screen.findByRole('button', { name: 'Delete Kopi' }))
  expect(screen.getByText('Kopi')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))
  expect(await screen.findByText('Nothing saved yet.')).toBeTruthy()
})

it('shows the landing page to a visitor, and the app to a signed-in user', async () => {
  window.history.pushState({}, '', '/')
  fakeApi({ signedIn: false })
  render(<App />)
  expect((await screen.findByRole('link', { name: 'Sign up' })).getAttribute('href')).toBe('/signup')
  cleanup()

  window.history.pushState({}, '', '/')
  fakeApi()
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Log out' })).toBeTruthy()
  expect(window.location.pathname).toBe('/me')
})

it('sends a signed-out visitor to login, and back after logging out', async () => {
  fakeApi({ signedIn: false })
  render(<App />)
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'me@example.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a long enough password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Log out' }))
  expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy()
})

it('offers a retry when the API cannot be reached', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Try again' }, { timeout: 10_000 })).toBeTruthy()
}, 15_000)
