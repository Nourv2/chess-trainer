// Keeps every file of the trainer on this device, so it opens with no network.
// A new version of the site has a new VERSION: it is fetched in the background and used from the next visit.

const VERSION = '2aaeaf96c86a';
const CACHE = `chess-trainer-${VERSION}`;
const FILES = [
  "./",
  "assets/app.css",
  "assets/app.js",
  "assets/ar-W5FD6UQJ.js",
  "assets/chunk-MKAQBQS2.js",
  "assets/chunk-WOT6VMZA.js",
  "assets/es-DKA2KIHP.js",
  "assets/fr-MSMSVG2Z.js",
  "assets/games-E65GPIJH.js",
  "assets/openings-data-TSTS73WH.js",
  "assets/pack-BUOOTFDS.js",
  "assets/replies-QD7OEIYY.js",
  "css/fonts.css",
  "fonts/bricolage-grotesque-latin-600-normal.woff2",
  "fonts/bricolage-grotesque-latin-700-normal.woff2",
  "fonts/hanken-grotesk-latin-400-normal.woff2",
  "fonts/hanken-grotesk-latin-700-normal.woff2",
  "fonts/jetbrains-mono-latin-500-normal.woff2",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512-maskable.png",
  "icons/icon-512.png",
  "icons/share.png",
  "index.html",
  "js/site-config.js",
  "licences.html",
  "manifest.webmanifest",
  "privacy.html",
  "vendor/chess.js",
  "vendor/chessground.base.css",
  "vendor/chessground.cburnett.css",
  "vendor/chessground.min.js",
  "vendor/peerjs.min.js",
  "vendor/stockfish-19-asm.js",
  "vendor/stockfish-19-lite-single.js",
  "vendor/stockfish-19-lite-single.wasm"
];

async function keep(cache, file) {
  const response = await fetch(new Request(file, { cache: 'reload' }));
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  // A response that arrived through a redirect cannot answer a page navigation, so store a clean copy.
  const clean = response.redirected ? new Response(await response.blob(), { status: 200, headers: response.headers }) : response;
  await cache.put(file, clean);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(FILES.map((f) => keep(cache, f))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('chess-trainer-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = (await cache.match(request, { ignoreSearch: true })) || (request.mode === 'navigate' ? await cache.match('index.html') : null);
    return hit || fetch(request);
  })());
});
