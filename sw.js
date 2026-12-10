/* Garna ловит деньги: works offline after the first open.
   Page: network first with a 3 s limit, then the saved copy (new versions arrive on the next open).
   Music, icons: saved copy first. Fonts from Google: saved on install, so the first offline start has them.
   deploy.py stamps the version below with a hash of the files. */
const V = 'garna-catch-f4de73aa39';
const MEDIA = 'garna-catch-media-v1';
const FONTS = 'garna-catch-fonts-v1';
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Manrope:wght@600;800&family=Press+Start+2P&display=swap';
const CORE = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const MUSIC = './music/level1.mp3';

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await Promise.allSettled(CORE.map(u => c.add(new Request(u, {cache: 'no-cache'}))));
    const m = await caches.open(MEDIA);
    if (!(await m.match(MUSIC))) await m.add(MUSIC).catch(() => {});
    await saveFonts();
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => ![V, MEDIA, FONTS].includes(k)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function saveFonts() {
  try {
    const fc = await caches.open(FONTS);
    if (await fc.match(FONT_CSS, {ignoreVary: true})) return;
    const res = await fetch(FONT_CSS);
    if (!res.ok) return;
    const css = await res.clone().text();
    await fc.put(FONT_CSS, res);
    const urls = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(x => x[1]);
    await Promise.allSettled(urls.map(u => fetch(u, {mode: 'cors'}).then(r => r.ok ? fc.put(u, r) : 0)));
  } catch (err) { /* no network: fonts get saved on a later open */ }
}

function page(r) {
  const net = fetch(r, {cache: 'no-cache'}).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put('./', cp)); }
    return res;
  });
  const slow = new Promise((_, no) => setTimeout(no, 3000));
  return Promise.race([net, slow]).catch(() => caches.match('./').then(m => m || net));
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    if (r.mode === 'navigate') { e.respondWith(page(r)); return; }
    e.respondWith(caches.match(r, {ignoreSearch: true}).then(m => m || fetch(r).then(res => {
      if (res.ok && res.status === 200) { const cp = res.clone(); caches.open(u.pathname.endsWith('.mp3') ? MEDIA : V).then(c => c.put(r, cp)); }
      return res;
    })));
    return;
  }
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(c => c.match(r, {ignoreVary: true}).then(m => m || fetch(r).then(res => {
      if (res.ok || res.type === 'opaque') c.put(r, res.clone());
      return res;
    }))));
  }
});
