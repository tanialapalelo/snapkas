import { MAX_CARDS, type Shared } from '../review/usePhotoQueue'

/** public/sw.js puts the shared pictures under this name. */
const WAITING = 'shared-pictures'
/** Holds the batch that came from the share menu, for this window only: somebody may have to log in first. */
const VOUCHED = 'snapkas.shared'

// Browsers offer no caches on a plain http address.
const supported = () => 'caches' in globalThis

/**
 * Remembers that the batch in the address came from the share menu. Another
 * website can send a form to /share as well, and reading its pictures would
 * cost the user money. The share menu opens the installed app; a website opens
 * a browser tab, or names itself as the referrer.
 */
export function vouchForShared() {
  const batch = new URLSearchParams(window.location.search).get('shared')
  const inTab = window.matchMedia('(display-mode: browser)').matches
  const fromSite = document.referrer !== '' && new URL(document.referrer).origin !== window.location.origin
  if (batch && !inTab && !fromSite) sessionStorage.setItem(VOUCHED, batch)
}

/** The pictures that wait on this phone. Each stays until it is done. */
export async function sharedPictures(): Promise<{ vouched: Shared[]; others: Shared[] }> {
  const found: { vouched: Shared[]; others: Shared[] } = { vouched: [], others: [] }
  if (!supported()) return found
  const waiting = await caches.open(WAITING)
  const batch = sessionStorage.getItem(VOUCHED)
  for (const request of await waiting.keys()) {
    const response = await waiting.match(request)
    if (!response) continue
    const type = response.headers.get('Content-Type') ?? ''
    const name = decodeURIComponent(response.headers.get('X-Name') ?? 'photo')
    const list = batch && request.url.includes(`/share/${batch}/`) ? found.vouched : found.others
    if (list.length < MAX_CARDS) list.push({ file: new File([await response.blob()], name, { type }), done: () => void waiting.delete(request) })
  }
  return found
}

export async function clearShared() {
  sessionStorage.removeItem(VOUCHED)
  if (supported()) await caches.delete(WAITING)
}
