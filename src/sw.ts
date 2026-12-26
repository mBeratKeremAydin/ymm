/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { icerikOku } from './veri/bildirimIcerik'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: { url: string; revision: string | null }[] }

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

const acilis = createHandlerBoundToURL('index.html')
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate' && e.request.url.startsWith(self.registration.scope))
    e.respondWith(acilis({ request: e.request, event: e, url: new URL(e.request.url) }))
})

self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

// Yeni sürüm bekler; sayfa, yazılan bir şey kaybolmayacaksa "gec" der.
self.addEventListener('message', (e) => {
  if (e.data === 'gec') void self.skipWaiting()
})

self.addEventListener('push', (e) => {
  const b = icerikOku(e.data?.text(), self.registration.scope)
  e.waitUntil(
    self.registration.showNotification(b.baslik, {
      body: b.metin,
      tag: b.etiket,
      icon: 'ikon-192.png',
      lang: 'tr',
      data: { adres: b.adres },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const adres: string = e.notification.data?.adres ?? self.registration.scope
  e.waitUntil(
    (async () => {
      const acik = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const pencere = acik.find((p) => p.url.startsWith(self.registration.scope))
      if (!pencere) return void (await self.clients.openWindow(adres))
      await pencere.focus()
      pencere.postMessage({ git: adres })
    })(),
  )
})
