/* sw.js —— 给 /app/ 提供应用壳缓存与请求分流策略。
 *
 * 三类请求各走各的：
 *   1) 页面导航（req.mode === 'navigate'）   ：网络优先，失败回退缓存的 /app/
 *   2) 同源静态资源（/app/assets/*.js|css）  ：缓存优先，未命中再回源并写入缓存
 *   3) /api/*、非 GET、跨域                  ：SW 完全不介入，交给浏览器默认网络
 */
const CACHE = 'qisi-app-v7';
const SHELL = [
  '/app/',
  '/app/manifest.webmanifest',
  '/app/icons/icon-180.png',
  '/app/icons/icon-192.png',
  '/app/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // ③ 接口、写请求、跨域：一律不碰
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // ① 页面导航：网络优先，断网回退壳
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          const copy = resp.clone();
          caches.open(CACHE).then((cache) => cache.put('/app/', copy));
          return resp;
        })
        .catch(() => caches.match('/app/'))
    );
    return;
  }

  // ② 同源静态资源：缓存优先（产物文件名带内容哈希，可安全缓存）
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((resp) => {
        if (resp && resp.status === 200 && url.pathname.startsWith('/app/')) {
          const copy = resp.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return resp;
      });
    })
  );
});
