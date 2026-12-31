import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '../../App'
import { draft, fakeApi, json, reading, today } from '../../test/fakeApi'

vi.mock('../../lib/resizeImage', () => ({ resizeImage: (file: Blob) => Promise.resolve(file) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const photo = (name: string) => new File(['x'], name, { type: 'image/png' })
/** A row the reader is sure about. */
const sure = (merchant: string, amount: number, more: object = {}) => ({ ...draft, merchant, amount, doubtful: [], ...more })
const button = (name: string | RegExp) => screen.findByRole<HTMLButtonElement>('button', { name })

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

async function press(name: string | RegExp) {
  const found = await button(name)
  await waitFor(() => expect(found.disabled).toBe(false))
  fireEvent.click(found)
}

it('opens the one doubtful row of a receipt, and saves the corrections', async () => {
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
  await press('Save 1')

  expect(await screen.findByRole('heading', { name: '1 item added' })).toBeTruthy()
  expect(sent).toMatchObject([{ amount: 30000, categoryId: 'c2', source: 'GoPay', merchant: 'Warung' }])
})

it('lists every row of a history, the ones that need a look first, and saves them with one press', async () => {
  const topUp = { ...draft, type: 'moved', merchant: 'Top Up', amount: 200000, categoryId: '', doubtful: [] }
  const { sent } = fakeApi({ extract: () => reading(sure('Kopi', 25000), sure('Kopi', 25000), topUp, sure('Toko', 90000, { doubtful: ['category'] })) })
  await pick(photo('history.png'))

  const list = await screen.findByRole('article', { name: 'history.png' })
  expect(within(list).getAllByRole('button', { expanded: false }).map((b) => b.textContent)).toEqual([
    expect.stringContaining('Toko'),
    expect.stringContaining('Kopi'),
    expect.stringContaining('Kopi'),
    expect.stringMatching(/Top Up.*Only moved.*Rp 200\.000/),
  ])
  await press('Save 4')
  expect(await screen.findByRole('heading', { name: '4 items added' })).toBeTruthy()
  expect(sent).toHaveLength(4)
  expect(sent.find((t) => t.merchant === 'Top Up')).toMatchObject({ type: 'moved', categoryId: '' })
})

it('keeps a row without a category out of the number until it has one', async () => {
  const { sent } = fakeApi({ extract: () => reading(sure('Kopi', 25000), sure('Toko', 90000, { categoryId: '', doubtful: ['category'] })) })
  await pick(photo('a.png'))
  await button('Save 1')
  expect(screen.getByText('1 needs something first')).toBeTruthy()

  // Saving the rest leaves the unfinished row on the page.
  await press('Save 1')
  await waitFor(() => expect(sent).toHaveLength(1))
  fireEvent.click(within(await screen.findByRole('group', { name: 'Category of Toko' })).getByRole('button', { name: 'Shopping' }))
  await press('Save 1')
  expect(await screen.findByRole('heading', { name: '2 items added' })).toBeTruthy()
  expect(sent[1]).toMatchObject({ merchant: 'Toko', categoryId: 'c2' })
})

it('adds nothing when the same picture is sent again', async () => {
  const saved = { id: 'old', type: 'expense', amount: 25000, merchant: 'Kopi', date: today, categoryId: 'c1', source: 'GoPay' }
  const { sent } = fakeApi({ rows: [saved], extract: () => reading(sure('Kopi', 25000)) })
  await pick(photo('a.png'))
  expect(await screen.findByText(/These are all in Snapkas already/)).toBeTruthy()
  expect(screen.getByText('1 already in Snapkas')).toBeTruthy()
  await press('Done')
  expect(await screen.findByRole('heading', { name: 'You are up to date' })).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('1 was already in Snapkas.')
  expect(sent).toHaveLength(0)
})

it('saves the second of two equal coffees when one is known', async () => {
  const saved = { id: 'old', type: 'expense', amount: 25000, merchant: 'Kopi', date: today, categoryId: 'c1', source: 'GoPay' }
  const { sent } = fakeApi({ rows: [saved], extract: () => reading(sure('Kopi', 25000), sure('Kopi', 25000)) })
  await pick(photo('a.png'))
  expect((await screen.findAllByText('1 already in Snapkas')).length).toBeGreaterThan(0)
  await press('Save 1')
  expect(await screen.findByRole('heading', { name: '1 item added' })).toBeTruthy()
  expect(sent).toHaveLength(1)
})

it('saves a known row after all when asked, and asks about a mere likeness', async () => {
  const at = { type: 'expense', date: today, categoryId: 'c1', source: 'GoPay' }
  const rows = [
    { ...at, id: 'o1', merchant: 'Kopi', amount: 25000 },
    { ...at, id: 'o2', merchant: 'Parkir', amount: 5000 },
  ]
  const { sent } = fakeApi({ rows, extract: () => reading(sure('Kopi', 25000), sure('Teh', 5000), sure('Roti', 9000)) })
  await pick(photo('a.png'))
  const question = await screen.findByRole('group', { name: 'Is Teh saved already?' })
  expect(question.textContent).toContain('Parkir')
  await button('Save 2')
  fireEvent.click(within(question).getByRole('button', { name: 'Same, leave it out' }))
  await button('Save 1')
  expect(screen.getByText('1 already in Snapkas, 1 left out')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Save Kopi too' }))
  await press('Save 2')
  expect(await screen.findByRole('heading', { name: '2 items added' })).toBeTruthy()
  expect(sent.map((t) => t.merchant).sort()).toEqual(['Kopi', 'Roti'])
})

it('marks what another tab saved in the meantime, instead of saving it twice', async () => {
  const { sent, saveElsewhere } = fakeApi({ extract: () => reading(sure('Kopi', 25000), sure('Roti', 9000)) })
  await pick(photo('a.png'))
  const save = await button('Save 2')
  await waitFor(() => expect(save.disabled).toBe(false))
  saveElsewhere({ id: 'x', type: 'expense', amount: 25000, merchant: 'Kopi', date: today, categoryId: 'c1', source: 'GoPay' })
  await press('Save 2')
  expect((await screen.findByRole('alert')).textContent).toContain('saved a moment ago')
  expect(sent).toHaveLength(0)
  await press('Save 1')
  expect(await screen.findByRole('heading', { name: '1 item added' })).toBeTruthy()
  expect(sent).toMatchObject([{ merchant: 'Roti' }])
})

it('keeps everything when the save does not arrive, and sends the same ids again', async () => {
  const { sent } = fakeApi({ failures: 1, extract: () => reading(sure('Kopi', 25000), sure('Roti', 9000)) })
  await pick(photo('a.png'))
  await press('Save 2')
  expect((await screen.findByRole('alert')).textContent).toContain('Nothing is lost')
  await press('Save 2')
  expect(await screen.findByRole('heading', { name: '2 items added' })).toBeTruthy()
  expect(sent).toHaveLength(2)
})

it('turns only the failed photo into an empty row, and saves the rest at once', async () => {
  const { sent } = fakeApi({ extract: (_init, call) => (call === 1 ? Promise.reject(new Error('offline')) : reading(sure('Kopi', 25000 + call))) })
  await pick(photo('broken.png'), photo('one.png'), photo('two.png'))

  const broken = within(await screen.findByRole('article', { name: 'broken.png' }))
  expect(await broken.findByRole('alert')).toBeTruthy()
  expect(broken.getByLabelText<HTMLInputElement>('Amount').value).toBe('')

  await press('Save 2')
  await waitFor(() => expect(sent).toHaveLength(2))
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1))
  expect(screen.getByRole('article', { name: 'broken.png' })).toBeTruthy()
})

it('reads a failed photo again, and stops the upload of a removed one', async () => {
  const signals: AbortSignal[] = []
  fakeApi({
    extract: (init, call) => {
      signals.push(init.signal!)
      if (call === 1) return json({ error: 'too many photos' }, 429)
      return call === 2 ? reading(draft) : new Promise(() => {})
    },
  })
  await pick(photo('a.png'))
  expect((await screen.findByRole('alert')).textContent).toContain('too many photos')
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Place').value).toBe('Warung'))

  fireEvent.paste(window, { clipboardData: { files: [photo('b.png')] } })
  await waitFor(() => expect(signals).toHaveLength(3))
  fireEvent.click(screen.getByRole('button', { name: 'Remove b.png' }))
  expect(signals[2].aborted).toBe(true)
})

it('says what a picture could not give', async () => {
  fakeApi({ extract: () => json({ drafts: [sure('Kopi', 25000)], cut: true, skipped: 2 }) })
  await pick(photo('a.png'))
  expect(await screen.findByText(/at the edge is cut off/)).toBeTruthy()
  expect(screen.getByText(/2 items could not be read/)).toBeTruthy()
})

it('takes images only, ten at most', async () => {
  fakeApi({ extract: () => new Promise(() => {}) })
  await pick(new File(['x'], 'a.pdf', { type: 'application/pdf' }))
  expect(screen.queryByRole('article')).toBeNull()

  fireEvent.drop(window, { dataTransfer: { files: Array.from({ length: 12 }, (_, i) => photo(`${i}.png`)) } })
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(10))
})

it('keeps a correction across screens, and saves a double press once', async () => {
  const { sent } = fakeApi()
  await pick(photo('a.png'))
  fireEvent.change(await screen.findByLabelText('Amount'), { target: { value: '30.000' } })
  fireEvent.click(screen.getByRole('link', { name: 'Back' }))
  fireEvent.click(await screen.findByRole('link', { name: '1 photo waiting to be checked' }))
  expect((await screen.findByLabelText<HTMLInputElement>('Amount')).value).toBe('Rp 30.000')

  const save = await button('Save 1')
  await waitFor(() => expect(save.disabled).toBe(false))
  fireEvent.click(save)
  fireEvent.click(save)
  expect(await screen.findByRole('heading', { name: '1 item added' })).toBeTruthy()
  expect(sent).toHaveLength(1)
})
