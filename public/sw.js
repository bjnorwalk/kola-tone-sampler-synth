const CACHE_NAME = 'kola-tone-v2'
const CORE_ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg']
const AUDIO_EXT_RE = /\.(wav|mp3|ogg|m4a|flac)$/i

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

function isImmutableAssetOrSample(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/samples/') ||
    AUDIO_EXT_RE.test(pathname)
  )
}

function isNavigationRequest(req) {
  return (
    req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html')
  )
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // Cache-first for hashed Vite build assets (/assets/*) and sample audio files (/samples/*)
  if (isImmutableAssetOrSample(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached
          return fetch(req).then((res) => {
            // Only cache full 200 responses (skip 206 Partial Content range requests)
            if (res.status === 200) {
              cache.put(req, res.clone())
            }
            return res
          })
        })
      )
    )
    return
  }

  // Network-first with offline app-shell fallback for HTML navigations
  if (isNavigationRequest(req)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.status === 200) {
            const copy = res.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy))
          }
          return res
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('/index.html'))
        )
    )
    return
  }

  // Network-first with cache fallback for remaining same-origin app assets
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.status === 200) {
          const copy = res.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy))
        }
        return res
      })
      .catch(() => caches.match(req))
  )
})
