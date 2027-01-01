// Offline-Dienst. VERSION und FILES schreibt tools/release.py – nicht von Hand ändern.
const VERSION = 'bf0a40e6da';
const FILES = ["./", "css/app.css", "data/quran.json", "data/timing/husary.json", "fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2", "fonts/ibm-plex-sans-arabic-arabic-500-normal.woff2", "fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2", "fonts/UthmanicHafs1Ver18.woff2", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "js/app.js", "js/audio.js", "js/data.js", "js/mushaf.js", "js/plan.js", "js/store.js", "js/study.js", "js/ui.js", "js/views.js", "manifest.webmanifest"];
const SHELL = 'wird-app-' + VERSION;

self.addEventListener('install', e => e.waitUntil(
  caches.open(SHELL)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    // Rezitationen (wird-audio) bleiben bei Aktualisierungen erhalten
    .then(keys => Promise.all(keys.filter(k => k.startsWith('wird-app-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(SHELL);
    const hit = await cache.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok) cache.put(e.request, res.clone());
    return res;
  })());
});
