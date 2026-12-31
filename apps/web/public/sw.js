// Handles the pictures that a phone shares with Snapkas, and nothing else.
// Every other request goes to the network as if this file did not exist: no
// page, no entry and no answer of the server is kept here.

// src/features/share/shared.ts picks them up under the same name.
const WAITING = 'shared-pictures'
const MOST = 10

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const { method, url } = event.request
  if (method === 'POST' && new URL(url).pathname === '/share') event.respondWith(keep(event.request))
})

async function keep(request) {
  try {
    const form = await request.formData()
    const pictures = form
      .getAll('photos')
      .filter((file) => file instanceof File && file.type.startsWith('image/'))
      .slice(0, MOST)
    const waiting = await caches.open(WAITING)
    // Any website can send a form here. The page that opens next decides whether
    // it was the share menu, and vouches for this batch alone.
    const batch = crypto.randomUUID()
    for (const old of (await waiting.keys()).slice(0, -MOST)) await waiting.delete(old)
    await Promise.all(
      pictures.map((file, i) => waiting.put(`/share/${batch}/${i}`, new Response(file, { headers: { 'Content-Type': file.type, 'X-Name': encodeURIComponent(file.name) } }))),
    )
    return Response.redirect(pictures.length > 0 ? `/me/check?shared=${batch}` : '/me/add', 303)
  } catch {
    // No room on the phone, or not a form: there is nothing to check.
    return Response.redirect('/me/add', 303)
  }
}
