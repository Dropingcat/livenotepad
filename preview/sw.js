// Service worker «Живого блокнота»: app shell в кэше, network-first.
// Все пути относительные: приложение живёт в подкаталоге (/livenotepad/ на Pages).
const CACHE_PREFIX = 'lnPreview-';
const CACHE = CACHE_PREFIX + 'v0.69-preview.1';

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/platform.css',
  './css/paper.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './js/action-log.js',
  './js/adaptive-state.js',
  './js/add-queue.js',
  './js/agenda-order.js',
  './js/app.js',
  './js/audit-rewards.js',
  './js/audit.js',
  './js/backup.js',
  './js/bandit-policy.js',
  './js/boot.js',
  './js/branch-label.js',
  './js/branches.js',
  './js/calibration-report.js',
  './js/capacitor.js',
  './js/capsule-ui.js',
  './js/classifier.js',
  './js/cloud-profile.js',
  './js/constants.js',
  './js/context-mood.js',
  './js/control.js',
  './js/day-index.js',
  './js/dedup.js',
  './js/distance.js',
  './js/draft-review.js',
  './js/draft-store.js',
  './js/due-parser.js',
  './js/due-state.js',
  './js/entities.js',
  './js/export-format.js',
  './js/gestures.js',
  './js/guardian-digest.js',
  './js/guardian-key.js',
  './js/guardian-llm.js',
  './js/guardian-memory.js',
  './js/guardian-neya.js',
  './js/guardian-templates.js',
  './js/idb.js',
  './js/import.js',
  './js/ink.js',
  './js/learning-service.js',
  './js/live-sheet.js',
  './js/ml-calibration.js',
  './js/ml-config.js',
  './js/mood-bias.js',
  './js/motion.js',
  './js/note-edit.js',
  './js/note-history.js',
  './js/paper-drag.js',
  './js/paper.js',
  './js/phrase-book.js',
  './js/platform.js',
  './js/prefs-store.js',
  './js/priority.js',
  './js/reason.js',
  './js/render-note-row.js',
  './js/sanitize.js',
  './js/service-monitor.js',
  './js/sheet-policy.js',
  './js/sheet-view.js',
  './js/sheets.js',
  './js/shortcuts.js',
  './js/stats-count.js',
  './js/stemmer.js',
  './js/sticker-model.js',
  './js/stickers.js',
  './js/stopwords.js',
  './js/synthetic-events.js',
  './js/time.js',
  './js/training-audit.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        // caches общие для всего origin (dropingcat.github.io);
        // чистим только свои кэши, чужие проекты не трогаем.
        keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin || !url.pathname.startsWith(new URL('./',self.location.href).pathname)) return;

  const isNavigation = request.mode === 'navigate';

  event.respondWith(
    fetch(request)
      .then(response => {
        // Успешный ответ кладём в кэш; навигацию — под ключом app shell.
        if (response && response.ok) {
          const copy = response.clone();
          const cacheKey = isNavigation ? './index.html' : request;
          caches.open(CACHE)
            .then(cache => cache.put(cacheKey, copy))
            .catch(() => {});
        }
        return response;
      })
      .catch(() => (
        isNavigation
          ? caches.match('./index.html')
          : caches.match(request)
      ))
  );
});
