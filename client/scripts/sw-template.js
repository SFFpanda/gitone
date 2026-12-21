/**
 * PhysioLab service worker.
 *
 * Every simulator, the virtual patient and the Learn lessons run entirely in
 * the browser, so once the app shell is cached the whole teaching side of
 * PhysioLab works with no network at all. Only the account layer (sign in,
 * saved experiments, share links) needs the server, and those requests are
 * never cached — a stale answer there would be worse than an honest failure.
 *
 * This file is a template: `scripts/build-sw.mjs` fills in the build id and
 * the file list below, once Vite has written its hashed filenames. Nothing
 * here may repeat those two placeholder names, or the wrong copy is replaced.
 */

const BUILD = '__BUILD__';
const CACHE = `physiolab-${BUILD}`;
const PRECACHE = __PRECACHE__;

// Fonts come from Google and are not part of our build, so they are cached
// separately and refreshed in the background.
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // addAll fails the whole install if any single file 404s, which would
      // leave no worker at all. Fetch them one at a time instead.
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            const res = await fetch(url, { cache: 'reload' });
            if (res.ok) await cache.put(url, res);
          } catch {
            /* a missing file must not block the install */
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => n.startsWith('physiolab-') && n !== CACHE).map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // The API is never cached: an out-of-date experiment list or a cached 401
  // would be actively misleading.
  if (url.pathname.startsWith('/api/')) return;

  // A navigation offline should still open the app. The app shell is one
  // HTML file and the router reads the hash, so index.html serves every route.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const cache = await caches.open(CACHE);
          const shell = await cache.match('./index.html');
          return shell ?? Response.error();
        }
      })(),
    );
    return;
  }

  // Fonts: serve what we have, refresh in the background.
  if (FONT_HOSTS.includes(url.host)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(request);
        const live = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => undefined);
        return hit ?? (await live) ?? Response.error();
      })(),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Our own assets carry a content hash in the filename, so a cache hit is
  // always the right answer for that exact URL.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request);
      if (hit) return hit;
      try {
        const res = await fetch(request);
        if (res.ok && res.type === 'basic') cache.put(request, res.clone());
        return res;
      } catch {
        return Response.error();
      }
    })(),
  );
});
