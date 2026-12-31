import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '../../App'
import { fakeApi, today } from '../../test/fakeApi'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const internet = { id: 'r1', type: 'expense' as const, amount: 350000, merchant: 'Internet', categoryId: 'c1', source: 'BCA', every: 'month' as const, starts: today, answered: '2026-01-01' }
const paid = { id: 't1', type: 'expense' as const, amount: 350000, merchant: 'INTERNET RUMAH', date: today, categoryId: 'c1', source: 'BCA' }

function open(path = '/me') {
  window.history.pushState({}, '', path)
  render(<App />)
}
const card = () => screen.findByRole('region', { name: 'Internet' })
const press = (box: HTMLElement, name: string) => fireEvent.click(within(box).getByRole('button', { name }))

it('asks on the day, and saves only after Yes, once', async () => {
  const { repeatCalls } = fakeApi({ upcoming: { repeats: [internet], due: [{ repeatId: 'r1', date: today, recorded: null }], toPay: 350000 } })
  open()
  const box = await card()
  expect(box.textContent).toMatch(/Internet Rp.350\.000\. Paid\?/)
  expect((await screen.findByRole('region', { name: 'Summary' })).textContent).toMatch(/Rp.350\.000 is still to be paid/)
  expect(repeatCalls).toHaveLength(0)
  press(box, 'Yes')
  press(box, 'Yes')
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Internet' })).toBeNull())
  expect(repeatCalls).toHaveLength(1)
  expect(repeatCalls[0]).toMatchObject({ method: 'POST', id: 'r1', body: { day: today, entry: { amount: 350000, merchant: 'Internet', date: today, categoryId: 'c1', source: 'BCA' } } })
})

it('takes another amount, or nothing this time', async () => {
  const { repeatCalls } = fakeApi({ upcoming: { repeats: [internet], due: [{ repeatId: 'r1', date: today, recorded: null }] } })
  open()
  let box = await card()
  press(box, 'Other amount')
  press(box, 'Save')
  expect(repeatCalls).toHaveLength(0)
  fireEvent.change(within(box).getByLabelText('Amount of Internet'), { target: { value: '362000' } })
  press(box, 'Save')
  await waitFor(() => expect(repeatCalls).toMatchObject([{ body: { entry: { amount: 362000 } } }]))

  cleanup()
  const second = fakeApi({ upcoming: { repeats: [internet], due: [{ repeatId: 'r1', date: today, recorded: null }] } })
  open()
  box = await card()
  press(box, 'Not this time')
  await waitFor(() => expect(second.repeatCalls).toHaveLength(1))
  expect(second.repeatCalls[0].body).toEqual({ day: today })
})

it('does not save a payment that is there already', async () => {
  const { repeatCalls } = fakeApi({ rows: [paid], upcoming: { repeats: [internet], due: [{ repeatId: 'r1', date: today, recorded: paid }] } })
  open()
  const box = await card()
  expect(box.textContent).toContain('INTERNET RUMAH, today, is in Snapkas already.')
  press(box, "Yes, that's it")
  await waitFor(() => expect(repeatCalls).toHaveLength(1))
  expect(repeatCalls[0].body.entry).toBeUndefined()
})

it('asks once whether something comes back', async () => {
  const { repeatCalls } = fakeApi({ upcoming: { suggestion: { ...internet, id: '' } } })
  open()
  press(await screen.findByRole('region', { name: 'Does this repeat?' }), 'No')
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Does this repeat?' })).toBeNull())
  expect(repeatCalls).toMatchObject([{ id: 'declined', body: { merchant: 'Internet' } }])
})

it('makes a repeat from an entry, and stops it in Settings', async () => {
  const { repeatCalls } = fakeApi({ rows: [paid] })
  open('/me/activity')
  fireEvent.click(await screen.findByRole('button', { name: /INTERNET RUMAH/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Repeat INTERNET RUMAH' }))
  const sheet = screen.getByRole('dialog', { name: 'Repeat this' })
  fireEvent.click(within(sheet).getByRole('button', { name: 'Year' }))
  press(sheet, 'Save')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(repeatCalls).toMatchObject([{ method: 'PUT', body: { merchant: 'INTERNET RUMAH', every: 'year', starts: today, today, amount: 350000 } }])
  expect(repeatCalls[0].id).not.toBe('t1')

  fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Stop INTERNET RUMAH' }))
  fireEvent.click(screen.getByRole('button', { name: 'Yes, stop' }))
  await waitFor(() => expect(repeatCalls.at(-1)).toMatchObject({ method: 'DELETE', id: repeatCalls[0].id }))
})
