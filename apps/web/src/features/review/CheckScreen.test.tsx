import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '../../App'
import { draft, fakeApi, json } from '../../test/fakeApi'

vi.mock('../../lib/resizeImage', () => ({ resizeImage: (file: Blob) => Promise.resolve(file) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const photo = (name: string) => new File(['x'], name, { type: 'image/png' })

// jsdom's Blob has no bytes for an object URL.
beforeEach(() => {
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
})

async function pick(...files: File[]) {
  window.history.pushState({}, '', '/me/add')
  render(<App />)
  fireEvent.change(await screen.findByLabelText('Add from photos'), { target: { files } })
}

it('marks only the doubtful fields, asks about the category, and confirms the edits', async () => {
  const { sent } = fakeApi()
  await pick(photo('a.png'))

  const amount = await screen.findByLabelText<HTMLInputElement>('Amount')
  expect(amount.getAttribute('aria-description')).toBe('Please check this')
  expect(screen.getByLabelText('Place').getAttribute('aria-description')).toBeNull()

  // A digit typed after the filled amount, as on a phone keypad with no dot.
  fireEvent.change(amount, { target: { value: 'Rp 25.0000' } })
  expect(amount.value).toBe('Rp 250.000')
  fireEvent.change(amount, { target: { value: '30.000' } })
  fireEvent.click(within(screen.getByRole('group', { name: 'Which category?' })).getByRole('button', { name: 'Shopping' }))
  expect(screen.queryByRole('group', { name: 'Which category?' })).toBeNull()
  expect(sent).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  expect(await screen.findByRole('heading', { name: '1 item added' })).toBeTruthy()
  expect(sent).toMatchObject([{ amount: 30000, categoryId: 'c2', source: 'GoPay', merchant: 'Warung' }])
})

it('turns only the failed photo into an empty card, and confirms the rest at once', async () => {
  const { sent } = fakeApi({ extract: (_init, call) => (call === 1 ? Promise.reject(new Error('offline')) : json(draft)) })
  await pick(photo('broken.png'), photo('one.png'), photo('two.png'))

  const broken = within(await screen.findByRole('article', { name: 'broken.png' }))
  expect(await broken.findByRole('alert')).toBeTruthy()
  expect(broken.getByLabelText<HTMLInputElement>('Amount').value).toBe('')

  fireEvent.click(await screen.findByRole('button', { name: 'Confirm all 2' }))
  await waitFor(() => expect(sent).toHaveLength(2))
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1))
  expect(screen.getByRole('article', { name: 'broken.png' })).toBeTruthy()
})

it('reads a failed photo again, and stops the upload of a discarded one', async () => {
  const signals: AbortSignal[] = []
  fakeApi({
    extract: (init, call) => {
      signals.push(init.signal!)
      if (call === 1) return json({ error: 'too many photos' }, 429)
      return call === 2 ? json(draft) : new Promise(() => {})
    },
  })
  await pick(photo('a.png'))
  expect((await screen.findByRole('alert')).textContent).toContain('too many photos')
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect((await screen.findByLabelText<HTMLInputElement>('Place')).value).toBe('Warung')

  fireEvent.paste(window, { clipboardData: { files: [photo('b.png')] } })
  await waitFor(() => expect(signals).toHaveLength(3))
  fireEvent.click(within(screen.getByRole('article', { name: 'b.png' })).getByRole('button', { name: 'Discard' }))
  expect(signals[2].aborted).toBe(true)
})

it('takes images only, ten at most', async () => {
  fakeApi({ extract: () => new Promise(() => {}) })
  await pick(new File(['x'], 'a.pdf', { type: 'application/pdf' }))
  expect(screen.queryByRole('article')).toBeNull()

  fireEvent.drop(window, { dataTransfer: { files: Array.from({ length: 12 }, (_, i) => photo(`${i}.png`)) } })
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(10))
})

it('keeps a correction across screens, and saves a double confirm once', async () => {
  const { sent } = fakeApi()
  await pick(photo('a.png'))
  fireEvent.change(await screen.findByLabelText('Amount'), { target: { value: '30.000' } })
  fireEvent.click(screen.getByRole('link', { name: 'Back' }))
  fireEvent.click(await screen.findByRole('link', { name: '1 photo waiting to be checked' }))
  expect((await screen.findByLabelText<HTMLInputElement>('Amount')).value).toBe('Rp 30.000')

  const form = screen.getByRole('article').querySelector('form')!
  fireEvent.submit(form)
  fireEvent.submit(form)
  expect(await screen.findByRole('heading', { name: '1 item added' })).toBeTruthy()
  expect(sent).toHaveLength(1)
})
