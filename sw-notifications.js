// Imported by the generated service worker (vite.config.ts → workbox.importScripts). Three jobs:
//  - `fetch` for kitchen navigations (/kuhinja…): network first, offline → the precached kuhinja.html. Workbox's navigateFallback
//    (index.html, the customer shell) is denylisted for these paths, because kuhinja.html carries the kitchen manifest iOS needs.
//  - `push`: a Web Push message from the Cloud Function `kitchenPush` (data-only payload { title, body, tag, url }) → show it,
//    always (Safari allows no silent push, see the handler). The tag per order collapses it with the open kitchen tab's own.
//  - `notificationclick`: focus the open kitchen tab, or open one.
const kitchenUrl = () => self.registration.scope + 'kuhinja'

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.mode !== 'navigate') return
  const scopePath = new URL(self.registration.scope).pathname
  if (!new URL(req.url).pathname.startsWith(scopePath + 'kuhinja')) return
  event.respondWith(
    fetch(req).catch(async () => (await caches.match(scopePath + 'kuhinja.html', { ignoreSearch: true })) || Response.error()),
  )
})

self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { data: { body: event.data ? event.data.text() : '' } }
  }
  // FCM wraps the message: data-only arrives as { data }, a notification message as { notification }
  const d = payload.data || payload.notification || payload
  const title = d.title || 'Nova narudžbina'
  const url = d.url && d.url.startsWith(self.registration.scope) ? d.url : kitchenUrl()
  // ALWAYS show it, at once. Until 2026-12-07 the push was skipped while a kitchen tab was "visible" — but Safari / iOS
  // allows no silent push: every push that shows nothing counts against a quota, and once it is used up WebKit drops the
  // device's subscription without a word (FCM and Apple keep answering "sent", the phone shows nothing). That is how
  // Amore's phones lost pushes while the function logged "push to 2/2 device(s)" for every order. An open kitchen tab
  // shows its own notification with the same tag (`order-<id>`, src/lib/alerts.ts), so the two collapse into one.
  event.waitUntil(
    self.registration.showNotification(title, {
      body: d.body || '',
      tag: d.tag || 'kitchen-order',
      renotify: true,
      requireInteraction: true,
      icon: self.registration.scope + 'icon-512.png',
      badge: self.registration.scope + 'icon-512.png',
      vibrate: [300, 120, 300, 120, 600],
      data: { url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = (event.notification.data && event.notification.data.url) || kitchenUrl()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.includes('/kuhinja'))
      if (open) return open.focus()
      return self.clients.openWindow(target)
    }),
  )
})
