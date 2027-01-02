import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { json } from '../../test/fakeApi'
import { ChangePassword } from './ChangePassword'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('says what is wrong, keeps what was typed, and then changes it', async () => {
  const sent: unknown[] = []
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)))
    return sent.length === 1 ? json({ error: 'that is not your current password' }, 400) : json({})
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChangePassword email="me@example.com" />
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'not the password' } })
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'another long password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Change it' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Not changed: that is not your current password.')
  expect((screen.getByLabelText('New password') as HTMLInputElement).value).toBe('another long password')

  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'the right password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Change it' }))
  expect((await screen.findByRole('status')).textContent).toContain('Every other device is logged out')
  expect(screen.queryByLabelText('New password')).toBeNull()
  expect(sent.at(-1)).toEqual({ current: 'the right password', next: 'another long password' })
})
