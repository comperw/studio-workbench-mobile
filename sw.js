/* WorkSpace · 手机端 Service Worker
 * 只缓存页面外壳，保证离线也能打开；业务数据由 gh-adapter.js 存在 IndexedDB。
 */
const CACHE = 'workspace-mobile-v1.5.2';
const SHELL = [
  './',
  './index.html',
  './styles.css?v=1.5.2',
  './standalone.css',
  './zhixia_room.css?v=1',
  './app.js?v=1.5.2',
  './gh-adapter.js?v=1.5.2',
  './zhixia_room.js?v=1',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './assets/diary/bear.png',
  './assets/diary/desk.jpg',
  './assets/breathe/nook.jpg',
  './assets/breathe/nook_wide.jpg',
  './assets/zhixia/states/work.webp',
  './assets/zhixia/states/empty.webp',
  './assets/zhixia/states/nap.webp',
  './assets/zhixia/states/bedphone.webp',
  './assets/zhixia/states/bedsleep.webp',
  './assets/zhixia/states/stretch.webp',
  './assets/zhixia/states/cat.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // GitHub API 等跨域请求不拦截
  if (url.pathname.includes('/api/')) return;

  event.respondWith((async () => {
    try {
      const resp = await fetch(req);
      if (resp && resp.ok) {
        const copy = resp.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
      }
      return resp;
    } catch (_) {
      const cached = await caches.match(req);
      if (cached) return cached;
      if (req.mode === 'navigate') {
        const fallback = await caches.match('./index.html');
        if (fallback) return fallback;
      }
      throw _;
    }
  })());
});