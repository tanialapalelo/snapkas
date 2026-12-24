import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import App from './App'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it.each([
  ['the API answers ok', () => Promise.resolve({ ok: true }), 'healthy'],
  ['the API answers with an error', () => Promise.resolve({ ok: false }), 'not healthy'],
  ['the API cannot be reached', () => Promise.reject(new Error('offline')), 'not healthy'],
])('shows the health status when %s', async (_name, fakeFetch, status) => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', fakeFetch)
  render(<App />)
  expect(await screen.findByText(status)).toBeTruthy()
})
