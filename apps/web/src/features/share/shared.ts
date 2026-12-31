import { MAX_CARDS, type Shared } from '../review/usePhotoQueue'

/** public/sw.js puts the shared pictures under this name. */
const WAITING = 'shared-pictures'

// Browsers offer no caches on a plain http address.
const supported = () => 'caches' in globalThis

/** The pictures that wait on this phone, the oldest first. Each stays until it is done. */
export async function sharedPictures(): Promise<Shared[]> {
  if (!supported()) return []
  const waiting = await caches.open(WAITING)
  const requests = (await waiting.keys()).slice(0, MAX_CARDS)
  const found = await Promise.all(
    requests.map(async (request) => {
      const response = await waiting.match(request)
      if (!response) return []
      const type = response.headers.get('Content-Type') ?? ''
      const name = decodeURIComponent(response.headers.get('X-Name') ?? 'photo')
      return [{ file: new File([await response.blob()], name, { type }), done: () => void waiting.delete(request) }]
    }),
  )
  return found.flat()
}

export async function clearShared() {
  if (supported()) await caches.delete(WAITING)
}
