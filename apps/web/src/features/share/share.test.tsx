import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import source from '../../../public/sw.js?raw'
import App from '../../App'
import { draft, fakeApi, json, reading } from '../../test/fakeApi'

vi.mock('../../lib/resizeImage', () => ({ resizeImage: (file: Blob) => Promise.resolve(file) }))

/** A cache in memory, as jsdom has none. */
function fakeCaches() {
  const stores = new Map<string, Map<string, Kept>>()
  const key = (request: string | Request) => (typeof request === 'string' ? request : request.url)
  return {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map())
      const store = stores.get(name)!
      return {
        put: async (request: string, response: Kept) => void store.set(request, response),
        match: async (request: Request) => store.get(key(request)),
        keys: async () => [...store.keys()].map((url) => ({ url })),
        delete: async (request: Request) => store.delete(key(request)),
      }
    },
    delete: async (name: string) => stores.delete(name),
    names: () => [...(stores.get('shared-pictures')?.keys() ?? [])],
  }
}

let waiting: ReturnType<typeof fakeCaches>

/** The Response of Node does not take a File of jsdom. */
class Kept {
  readonly headers: Headers
  readonly body: Blob
  constructor(body: Blob, { headers }: { headers: Record<string, string> }) {
    this.body = body
    this.headers = new Headers(headers)
  }
  blob = async () => this.body
  static redirect = (url: string, status: number) => new Response(null, { status, headers: { Location: url } })
}

/** Runs public/sw.js as it is, and returns what it answers to a request. */
function worker(request: { method: string; url: string; formData?: () => Promise<FormData> }) {
  const listeners: Record<string, (event: object) => void> = {}
  const self = { addEventListener: (name: string, listener: (event: object) => void) => (listeners[name] = listener) }
  new Function('self', 'caches', 'Response', source)(self, waiting, Kept)
  let answer: Promise<Response> | undefined
  listeners.fetch({ request, respondWith: (response: Promise<Response>) => (answer = response) })
  return answer
}

function share(...files: File[]) {
  const form = new FormData()
  for (const file of files) form.append('photos', file)
  return worker({ method: 'POST', url: 'https://snapkas.test/share', formData: async () => form })
}
const picture = (name: string) => new File(['x'], name, { type: 'image/jpeg' })

beforeEach(() => {
  vi.stubGlobal('caches', (waiting = fakeCaches()))
  // The one of Vitest cannot read a File made of a Blob.
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('')
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
function open(path = '/me/check') {
  window.history.pushState({}, '', path)
  render(<App />)
}

it('leaves every other request alone', () => {
  expect(worker({ method: 'GET', url: 'https://snapkas.test/share' })).toBeUndefined()
  expect(worker({ method: 'GET', url: 'https://snapkas.test/me' })).toBeUndefined()
  expect(worker({ method: 'POST', url: 'https://snapkas.test/api/transactions' })).toBeUndefined()
})

it('opens Check with the shared pictures, and removes them once they are read', async () => {
  const answer = await share(picture('bca mutasi.jpg'), picture('gopay.jpg'), new File(['x'], 'note.txt', { type: 'text/plain' }))
  expect(answer?.status).toBe(303)
  expect(answer?.headers.get('Location')).toBe('/me/check')
  expect(waiting.names()).toHaveLength(2)

  const names: string[] = []
  fakeApi({
    extract: (init) => {
      names.push((init.body as FormData).get('photo') instanceof File ? ((init.body as FormData).get('photo') as File).name : '')
      return reading({ ...draft, merchant: `Place ${names.length}`, amount: 1000 * names.length })
    },
  })
  open()
  expect(await screen.findByRole('button', { name: 'Save 2' })).toBeTruthy()
  expect(names).toEqual(['bca mutasi.jpg', 'gopay.jpg'])
  await waitFor(() => expect(waiting.names()).toHaveLength(0))
})

it('waits for a log in, and stays when it could not be read', async () => {
  await share(picture('gopay.jpg'))
  fakeApi({ signedIn: false, extract: () => json({}, 502) })
  open()
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'me@example.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } })
  expect(waiting.names()).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  await screen.findByRole('alert')
  expect(window.location.pathname).toBe('/me/check')
  expect(waiting.names()).toHaveLength(1)

  fireEvent.click(screen.getByRole('button', { name: /Remove/ }))
  await waitFor(() => expect(waiting.names()).toHaveLength(0))
})

it('leaves nothing for the next account after logging out', async () => {
  await share(picture('gopay.jpg'))
  fakeApi({ extract: () => json({}, 502) })
  open()
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Log out' }))
  await waitFor(() => expect(waiting.names()).toHaveLength(0))
})
