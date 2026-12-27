const cacheName = 'loopdeck-308afa5dfe010c35'
const files = ["/jifs/192.png","/jifs/512.png","/jifs/assets/convert.worker-BGSHAyAG.js","/jifs/assets/dm-sans-latin-wght-normal-DZLx6dj7.woff2","/jifs/assets/index-DKJD9NBh.css","/jifs/assets/index-DSthV_w3.js","/jifs/assets/maker-BefsM5ak.js","/jifs/assets/space-grotesk-latin-wght-normal-DricC6y7.woff2","/jifs/index.html","/jifs/logo.svg","/jifs/manifest.webmanifest","/jifs/touch.png"]
const root = new URL(self.registration.scope)
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      await cache.addAll(files.map((path) => new Request(path, { cache: 'reload' })))
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      // Keep one previous build for lazy imports from tabs already editing a GIF.
      const old = (await caches.keys()).filter((key) => key.startsWith('loopdeck-') && key !== cacheName)
      await Promise.all(old.slice(0, -1).map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  ),
)
async function receiveFiles(request) {
  try {
    const data = await request.formData()
    const media = data.getAll('media').filter((f) => f instanceof File && /^(image|video)\//.test(f.type))
    if (!media.length || media.length > 24 || media.reduce((n, f) => n + f.size, 0) > 120000000) throw Error()
    const files = []
    for (const file of media) files.push({ name: file.name, type: file.type, bytes: await file.arrayBuffer() })
    const id = crypto.randomUUID()
    await new Promise((resolve, reject) => {
      const open = indexedDB.open('keyval-store')
      open.onupgradeneeded = () => open.result.createObjectStore('keyval')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const tx = db.transaction('keyval', 'readwrite')
        tx.objectStore('keyval').put(files, 'inbox:' + id)
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onabort = () => {
          db.close()
          reject(tx.error)
        }
      }
    })
    return Response.redirect(root.href + '?inbox=' + id, 303)
  } catch {
    return Response.redirect(root.href + '?edit=1&shareError=1', 303)
  }
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (u.origin === location.origin && u.pathname === root.pathname + 'receive' && e.request.method === 'POST') {
    e.respondWith(receiveFiles(e.request))
    return
  }
  if (u.origin !== location.origin || e.request.method !== 'GET') return
  if (!u.pathname.startsWith(root.pathname)) return
  const key = e.request.mode === 'navigate' ? root.pathname + 'index.html' : u.pathname
  if (!files.includes(key)) {
    if (key.startsWith(root.pathname + 'assets/'))
      e.respondWith(caches.match(key).then((hit) => hit || fetch(e.request)))
    return
  }
  e.respondWith(caches.open(cacheName).then(async (cache) => (await cache.match(key)) || fetch(e.request)))
})
