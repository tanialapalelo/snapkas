import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '../../App'
import { fakeApi, today } from '../../test/fakeApi'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const kopi = (id: string) => ({ id, type: 'expense', amount: 25000, merchant: 'Kopi', date: today, categoryId: 'c1', source: 'GoPay' })

async function type(text: string) {
  const line = await screen.findByLabelText<HTMLInputElement>('Type it in one line')
  fireEvent.change(line, { target: { value: text } })
  return line
}
function open() {
  window.history.pushState({}, '', '/me/add')
  render(<App />)
}
const enter = () => fireEvent.submit(screen.getByLabelText('Type it in one line').closest('form')!)
const understood = () => screen.getByLabelText('What Snapkas understood').textContent

it('is ready to type at once, shows what it understood, and saves with Enter', async () => {
  const { sent } = fakeApi({ rows: [kopi('k1')] })
  open()
  const line = await type('kopi 30rb ovo')
  expect(document.activeElement).toBe(line)
  // The category comes from the last time.
  await waitFor(() => expect(understood()).toContain('Food & drink'))
  expect(understood()).toMatch(/Kopi.*Today.*OVO.*−30\.000/)
  enter()
  await waitFor(() => expect(sent).toMatchObject([{ merchant: 'Kopi', amount: 30000, source: 'OVO', date: today, categoryId: 'c1', type: 'expense' }]))
  expect((await screen.findByRole('status')).textContent).toBe('Saved Kopi, Rp 30.000, today.')
  expect(line.value).toBe('')
})

it('asks for the category of a new place, never guesses it', async () => {
  const { sent } = fakeApi()
  open()
  await type('bakso 20rb')
  const question = await screen.findByRole('group', { name: 'Which category is Bakso?' })
  enter()
  expect(document.activeElement).toBe(within(question).getByRole('button', { name: 'Food & drink' }))
  expect(sent).toHaveLength(0)
  fireEvent.click(within(question).getByRole('button', { name: 'Shopping' }))
  enter()
  await waitFor(() => expect(sent).toMatchObject([{ merchant: 'Bakso', categoryId: 'c2' }]))
})

it('asks whether 25 means 25 or 25.000', async () => {
  const { sent } = fakeApi({ rows: [kopi('k1')] })
  open()
  await type('kopi 25')
  enter()
  expect(sent).toHaveLength(0)
  fireEvent.click(within(screen.getByRole('group', { name: /Rp.25 or Rp.25\.000\?/ })).getByRole('button', { name: /25\.000/ }))
  enter()
  await waitFor(() => expect(sent).toMatchObject([{ amount: 25000 }]))
})

it('says what is missing or wrong', async () => {
  fakeApi()
  open()
  await type('kopi')
  enter()
  expect((await screen.findByRole('alert')).textContent).toBe('Type an amount like 25.000')
  await type('25rb')
  enter()
  expect((await screen.findByRole('alert')).textContent).toBe('Add what it was, like "kopi".')
  await type('kopi 25rb 31/2')
  enter()
  expect((await screen.findByRole('alert')).textContent).toContain('31/2 is not a date')
})

it('records a usual thing with two taps, and takes it back', async () => {
  const { sent } = fakeApi({ rows: [kopi('k1'), kopi('k2')] })
  open()
  fireEvent.click(await screen.findByRole('button', { name: /^Kopi/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(sent).toMatchObject([{ merchant: 'Kopi', amount: 25000, categoryId: 'c1', source: 'GoPay', date: today }]))
  fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull())
})

it('offers Undo for ten seconds', async () => {
  fakeApi({ rows: [kopi('k1')] })
  open()
  await type('kopi 30rb')
  await waitFor(() => expect(understood()).toContain('Food & drink'))
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  enter()
  await act(() => vi.advanceTimersByTimeAsync(100))
  expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()
  await act(() => vi.advanceTimersByTimeAsync(9_000))
  expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()
  await act(() => vi.advanceTimersByTimeAsync(1_000))
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
})

it('retries with the same id, then uses a new one', async () => {
  const { sent } = fakeApi({ failures: 1, rows: [kopi('k1')] })
  open()
  await type('kopi 30rb')
  await waitFor(() => expect(understood()).toContain('Food & drink'))
  enter()
  await screen.findByRole('alert')
  enter()
  await screen.findByRole('status')
  await type('kopi 31rb')
  enter()
  await waitFor(() => expect(sent).toHaveLength(3))
  expect(sent[1].id).toBe(sent[0].id)
  expect(sent[2].id).not.toBe(sent[1].id)
})

it('opens every field with what was typed, and saves a double press once', async () => {
  const { sent } = fakeApi({ rows: [kopi('k1')] })
  open()
  await type('gaji 9,25jt')
  fireEvent.click(screen.getByRole('button', { name: 'All fields' }))
  expect(screen.getByLabelText<HTMLInputElement>('Amount').value).toBe('Rp 9.250.000')
  expect(screen.getByLabelText<HTMLSelectElement>('Category').value).toBe('c3')
  fireEvent.change(screen.getByLabelText('From'), { target: { value: 'Studio' } })
  const save = screen.getByRole('button', { name: 'Save' })
  fireEvent.click(save)
  fireEvent.click(save)
  await screen.findByRole('status')
  expect(sent).toMatchObject([{ type: 'income', amount: 9250000, merchant: 'Studio' }])
})

it('files a top-up as moved, without a category', async () => {
  const { sent } = fakeApi()
  open()
  await type('top up gopay 200rb')
  expect(understood()).toContain('Only moved')
  enter()
  await waitFor(() => expect(sent).toMatchObject([{ type: 'moved', amount: 200000, categoryId: '' }]))
})

it('says what would be left before anything is saved', async () => {
  const salary = { ...kopi('s1'), type: 'income', amount: 1_000_000, merchant: 'Gaji', categoryId: 'c3' }
  const { sent } = fakeApi({ rows: [salary, kopi('k1')] })
  open()
  await type('sepatu 400rb')
  const plain = (text?: string | null) => text?.replace(/\u00a0/g, ' ')
  await waitFor(() => expect(plain(document.body.textContent)).toMatch(/Then Rp 575\.000 is left this month/))
  await type('sepatu 1jt')
  await waitFor(() => expect(plain(document.body.textContent)).toMatch(/That is Rp 25\.000 more than is left this month/))
  expect(sent).toHaveLength(0)
})

it('saves the usual coffee in two taps from Home, and only once', async () => {
  const { sent } = fakeApi({ rows: [kopi('k1'), kopi('k2')] })
  window.history.pushState({}, '', '/me')
  render(<App />)
  fireEvent.click(await screen.findByRole('link', { name: /^Kopi/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
  await waitFor(() => expect(sent).toMatchObject([{ merchant: 'Kopi', amount: 25000, date: today }]))
  await screen.findByRole('status')

  // Opening the page again does not bring the coffee back.
  cleanup()
  render(<App />)
  await screen.findByLabelText('Type it in one line')
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
})
