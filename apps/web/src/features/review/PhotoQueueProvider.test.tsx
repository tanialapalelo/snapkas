import { afterEach, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { draft, fakeApi, json } from '../../test/fakeApi'
import type { FormValues } from '../transactions/TransactionForm'
import { PhotoQueueProvider } from './PhotoQueueProvider'
import { usePhotoQueue } from './usePhotoQueue'

vi.mock('../../lib/resizeImage', () => ({ resizeImage: (file: Blob) => Promise.resolve(file) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('fills in a second reading, even when the old empty form reports late', async () => {
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
  fakeApi({ extract: (_init, call) => (call === 1 ? json({ error: 'too many photos' }, 429) : json(draft)) })
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <PhotoQueueProvider>{children}</PhotoQueueProvider>
    </QueryClientProvider>
  )
  const { result } = renderHook(usePhotoQueue, { wrapper })
  act(() => void result.current.add([new File(['x'], 'a.png', { type: 'image/png' })]))
  await waitFor(() => expect(result.current.cards[0].status).toBe('failed'))

  const { id } = result.current.cards[0]
  const empty: FormValues = { type: 'expense', amount: '', merchant: '', source: '', date: '', category: '', answered: false }
  act(() => {
    result.current.retry(id)
    result.current.keepEdits(id, empty)
  })
  await waitFor(() => expect(result.current.cards[0].status).toBe('ready'))
  expect(result.current.edits(id)).toBeUndefined()
})
