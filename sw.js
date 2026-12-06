// Ludoverse Offline-First Service Worker
const CACHE_NAME = 'ludoverse-v13';
const FONT_CACHE = 'ludoverse-fonts-v13';

const PRECACHE_URLS = [
    './',
    './index.html',
    './manifest.json',
    './logo.png',
    './logo.png?v=logo2',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png',
    './css/style.css?v=classic13',
    './js/audio.js?v=classic13',
    './js/bot.js?v=classic13',
    './js/network.js?v=classic13',
    './js/renderer.js?v=classic13',
    './js/game.js?v=classic13',
    './js/pwa-install.js?v=classic13',
    './js/app.js?v=classic13',
    './js/telemetry.js?v=classic13'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(PRECACHE_URLS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys
                    .filter((key) => key !== CACHE_NAME && key !== FONT_CACHE)
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

async function matchFromCache(request) {
    const cache = await caches.open(CACHE_NAME);
    let cached = await cache.match(request);
    if (cached) return cached;

    cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;

    if (request.mode === 'navigate') {
        cached = await cache.match('./index.html');
        if (cached) return cached;
    }
    return null;
}

async function networkFirstWithTimeout(request, timeoutMs = 2200) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(request, { signal: controller.signal });
        clearTimeout(timer);

        if (response && response.ok && response.status === 200) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, response.clone()).catch(() => {});
        }
        return response;
    } catch (err) {
        clearTimeout(timer);
        const cached = await matchFromCache(request);
        if (cached) return cached;
        return new Response('Offline', { status: 503, statusText: 'Offline' });
    }
}

async function staleWhileRevalidateFont(request) {
    const cache = await caches.open(FONT_CACHE);
    const cached = await cache.match(request);

    const networkUpdate = fetch(request)
        .then((res) => {
            if (res && res.ok) {
                cache.put(request, res.clone()).catch(() => {});
            }
            return res;
        })
        .catch(() => null);

    if (cached) {
        return cached;
    }

    const fresh = await networkUpdate;
    if (fresh) return fresh;
    return new Response('', { status: 200, headers: { 'Content-Type': 'text/css' } });
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

    // Never cache live connectivity/RTT probes
    if (url.searchParams.has('netcheck')) return;

    // Let PeerJS signaling & external peer traffic bypass SW cache
    if (url.hostname.includes('peerjs') || url.hostname.includes('unpkg.com')) return;

    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
        event.respondWith(staleWhileRevalidateFont(req));
        return;
    }

    if (url.origin === self.location.origin) {
        event.respondWith(networkFirstWithTimeout(req, 2200));
    }
});
