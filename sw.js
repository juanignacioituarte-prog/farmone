// Farm One 2.0: own cache names. /farmone/ and /wainono/ share one origin, so
// they share cache storage; only ever delete our own 'farmone-' caches.
const CACHE_PREFIX = 'farmone-';
const CACHE_NAME = CACHE_PREFIX + 'v2.0.1';
const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './farmone-guard.js',
    './icon-512.png',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
    'https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.4.1/papaparse.min.js',
    'https://cdn.jsdelivr.net/npm/chart.js'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            return cache.addAll(ASSETS_TO_CACHE).catch(err => {
                console.log('Cache addAll failed for some assets:', err);
            });
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key))
            );
        })
    );
    self.clients.claim();
});

self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);

    // Always fetch live data from Google Sheets and GCS (never cache)
    if (url.hostname.includes('google') || url.hostname.includes('googleapis') || url.hostname.includes('storage.googleapis')) {
        event.respondWith(fetch(event.request));
        return;
    }

    // Network First strategy (ensures latest version is loaded if online).
    // Our own pages are asked for with cache: 'no-cache' (26 Dec 2026): a plain
    // fetch let the browser hand back a copy up to an hour old (Firebase's old
    // max-age=3600), so phones kept running last version's gr.html.
    const own = url.origin === self.location.origin && event.request.method === 'GET';
    event.respondWith(
        (own ? fetch(event.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(event.request))
            .then(networkResponse => {
                // If valid response, update cache
                if (networkResponse && networkResponse.ok) {
                    const clone = networkResponse.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
                }
                return networkResponse;
            })
            .catch(() => {
                // If offline, check cache
                return caches.match(event.request).then(cachedResponse => {
                    if (cachedResponse) return cachedResponse;
                    
                    // Offline fallback for index.html
                    if (event.request.mode === 'navigate') {
                        return caches.match('./index.html');
                    }
                });
            })
    );
});
