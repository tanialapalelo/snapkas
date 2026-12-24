import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PhotoReview } from './PhotoReview'

vi.mock('../../lib/resizeImage', () => ({ resizeImage: (file: Blob) => Promise.resolve(file) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const categories = [{ id: 'c1', name: 'Food', type: 'expense' as const, emoji: '🍜' }]
const draft = { type: 'expense', amount: 25000, merchant: 'Warung', date: '2026-12-01', categoryId: 'c1', source: 'GoPay', doubtful: ['amount'] }

it('highlights only doubtful fields and confirms the edited values', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify(draft))))
  const onSave = vi.fn(() => Promise.resolve())
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PhotoReview categories={categories} onSave={onSave} />
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('Add from a photo'), { target: { files: [new File(['x'], 'a.jpg')] } })

  const amount = await screen.findByLabelText('Amount')
  expect(amount.getAttribute('aria-description')).toBe('Please check this')
  expect(screen.getByLabelText('Merchant').getAttribute('aria-description')).toBeNull()
  expect(onSave).not.toHaveBeenCalled()

  fireEvent.change(amount, { target: { value: '30.000' } })
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  await waitFor(() => expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull())
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ amount: 30000, source: 'GoPay', id: expect.any(String) }))
})
