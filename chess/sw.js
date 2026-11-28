// Service worker: всё приложение (включая движок и задачи) кэшируется для офлайна.
// Список и версия обновляются скриптом tools/build_sw.py.
const VERSION = '6970d8bb5a';
const CACHE = 'chess-trainer-' + VERSION;
const ASSETS = [
  './',
  'index.html',
  'manifest.json',
  'css/app.css',
  'data/openings.json',
  'data/puzzles/index.json',
  'data/puzzles/r0600.json',
  'data/puzzles/r0700.json',
  'data/puzzles/r0800.json',
  'data/puzzles/r0900.json',
  'data/puzzles/r1000.json',
  'data/puzzles/r1100.json',
  'data/puzzles/r1200.json',
  'data/puzzles/r1300.json',
  'data/puzzles/r1400.json',
  'data/puzzles/r1500.json',
  'data/puzzles/r1600.json',
  'data/puzzles/r1700.json',
  'data/puzzles/r1800.json',
  'data/puzzles/r1900.json',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'img/pieces/bB.svg',
  'img/pieces/bK.svg',
  'img/pieces/bN.svg',
  'img/pieces/bP.svg',
  'img/pieces/bQ.svg',
  'img/pieces/bR.svg',
  'img/pieces/wB.svg',
  'img/pieces/wK.svg',
  'img/pieces/wN.svg',
  'img/pieces/wP.svg',
  'img/pieces/wQ.svg',
  'img/pieces/wR.svg',
  'js/app.js',
  'js/board.js',
  'js/engine.js',
  'js/home.js',
  'js/learn.js',
  'js/openings.js',
  'js/play.js',
  'js/puzzles.js',
  'js/store.js',
  'js/util.js',
  'js/data/basics.js',
  'js/data/endgames.js',
  'js/data/repertoires.js',
  'vendor/chess.js',
  'vendor/stockfish/stockfish-19-lite-single.js',
  'vendor/stockfish/stockfish-19-lite-single.wasm',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('chess-trainer-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
