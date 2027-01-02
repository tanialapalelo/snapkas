import { afterEach, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { fakeApi, draft, json, reading } from '../../test/fakeApi'
import { PhotoQueueProvider } from './PhotoQueueProvider'
import { usePhotoQueue, type Row } from './usePhotoQueue'

vi.mock('../../lib/resizeImage', () => ({ resizeImage: (file: Blob) => Promise.resolve(file) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('replaces what was typed over a failed photo by a second reading', async () => {
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
  fakeApi({ extract: (_init, call) => (call === 1 ? json({ error: 'too many photos' }, 429) : reading(draft)) })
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
  const row = () => (result.current.cards[0] as { rows: Row[] }).rows[0]
  act(() => result.current.changeRow(row().id, { values: { ...row().values, amount: 'Rp 1' } }))
  expect(row().values.amount).toBe('Rp 1')
  act(() => result.current.retry(id))
  await waitFor(() => expect(result.current.cards[0].status).toBe('ready'))
  expect(row().values.amount).toBe('Rp 25.000')
})

it('forgets a photo once none of its rows is left', async () => {
  URL.createObjectURL = () => 'blob:photo'
  const freed: string[] = []
  URL.revokeObjectURL = (url) => void freed.push(url)
  fakeApi({ extract: () => reading(draft, { ...draft, amount: 30000 }) })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>
      <PhotoQueueProvider>{children}</PhotoQueueProvider>
    </QueryClientProvider>
  )
  const { result } = renderHook(usePhotoQueue, { wrapper })
  act(() => void result.current.add([new File(['x'], 'a.png', { type: 'image/png' })]))
  await waitFor(() => expect(result.current.cards[0].status).toBe('ready'))
  const [first, second] = (result.current.cards[0] as { rows: Row[] }).rows

  act(() => result.current.finished([], [first.id], []))
  expect((result.current.cards[0] as { rows: Row[] }).rows.map((row) => !!row.done)).toEqual([true, false])
  expect(freed).toHaveLength(0)
  act(() => result.current.finished([], [], [second.id]))
  expect(result.current.cards).toHaveLength(0)
  expect(result.current.known).toBe(1)
  expect(freed).toEqual(['blob:photo'])
})

it('asks before the page is left with rows that are not saved', async () => {
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
  fakeApi({ extract: () => reading(draft) })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>
      <PhotoQueueProvider>{children}</PhotoQueueProvider>
    </QueryClientProvider>
  )
  const { result } = renderHook(usePhotoQueue, { wrapper })
  /** False when the browser would ask first. */
  const leaves = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  expect(leaves()).toBe(true)
  act(() => void result.current.add([new File(['x'], 'a.png', { type: 'image/png' })]))
  await waitFor(() => expect(result.current.cards[0].status).toBe('ready'))
  expect(leaves()).toBe(false)
  act(() => result.current.clear())
  expect(leaves()).toBe(true)
})
