import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { PhotoQueueProvider } from '../review/PhotoQueueProvider'
import { DashboardScreen } from './DashboardScreen'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)))

it('shows the numbers, with a negative left, and an empty month', async () => {
  vi.stubGlobal('fetch', (url: string) => {
    if (url.startsWith('/api/summary')) {
      return json({ spent: 50000, income: 20000, left: -30000, top: [{ categoryId: 'c1', amount: 50000 }] })
    }
    if (url.startsWith('/api/transactions')) return json({ transactions: [], hasMore: false, dayTotals: {} })
    return json([{ id: 'c1', name: 'Food', type: 'expense', emoji: '🍜' }])
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <PhotoQueueProvider>
          <DashboardScreen />
        </PhotoQueueProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  expect(await screen.findByText('−Rp 30.000')).toBeTruthy()
  expect(screen.getByText('Rp 20.000')).toBeTruthy()
  expect(screen.getByText('🍜 Food')).toBeTruthy()
  expect(screen.getByText('Nothing saved yet.')).toBeTruthy()
})
