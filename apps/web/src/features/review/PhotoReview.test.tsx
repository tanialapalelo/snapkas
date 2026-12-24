import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { PhotoReview } from './PhotoReview'

vi.mock('../../lib/resizeImage', () => ({ resizeImage: (file: Blob) => Promise.resolve(file) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const categories = [{ id: 'c1', name: 'Food', type: 'expense' as const, emoji: '🍜' }]
const draft = { type: 'expense', amount: 25000, merchant: 'Warung', date: '2026-12-01', categoryId: 'c1', source: 'GoPay', doubtful: ['amount'] }
const photo = (name: string) => new File(['x'], name, { type: 'image/png' })
const read = () => Promise.resolve(new Response(JSON.stringify(draft)))

function setUp() {
  const onSave = vi.fn(() => Promise.resolve())
  render(<PhotoReview categories={categories} onSave={onSave} />)
  return onSave
}

const pick = (...files: File[]) => fireEvent.change(screen.getByLabelText('Add from photos'), { target: { files } })

it('highlights only doubtful fields and confirms the edited values', async () => {
  vi.stubGlobal('fetch', read)
  const onSave = setUp()
  pick(photo('a.png'))

  const amount = await screen.findByLabelText('Amount')
  expect(amount.getAttribute('aria-description')).toBe('Please check this')
  expect(screen.getByLabelText('Merchant').getAttribute('aria-description')).toBeNull()
  expect(onSave).not.toHaveBeenCalled()

  fireEvent.change(amount, { target: { value: '30.000' } })
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ amount: 30000, source: 'GoPay', id: expect.any(String) }))
})

it('turns only the failed photo into an empty manual card', async () => {
  let calls = 0
  vi.stubGlobal('fetch', () => (++calls === 1 ? Promise.reject(new Error('offline')) : read()))
  setUp()
  pick(photo('broken.png'), photo('good.png'))

  const broken = within(screen.getByRole('article', { name: 'broken.png' }))
  const good = within(screen.getByRole('article', { name: 'good.png' }))
  expect(await broken.findByRole('alert')).toBeTruthy()
  expect(broken.getByLabelText<HTMLInputElement>('Amount').value).toBe('')
  expect((await good.findByLabelText<HTMLInputElement>('Amount')).value).toBe('Rp 25.000')
})

it('adds a card for a pasted or dropped image, not for text or other files', () => {
  vi.stubGlobal('fetch', read)
  setUp()
  fireEvent.paste(window, { clipboardData: { files: [] } })
  fireEvent.drop(window, { dataTransfer: { files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] } })
  expect(screen.queryByRole('article')).toBeNull()

  fireEvent.paste(window, { clipboardData: { files: [photo('pasted.png')] } })
  fireEvent.drop(window, { dataTransfer: { files: [photo('dropped.png')] } })
  expect(screen.getAllByRole('article')).toHaveLength(2)
})
