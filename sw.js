const CACHE_NAME = 'outgoings-cache-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/css/base.css',
  '/css/components.css',
  '/css/forms.css',
  '/css/views.css',
  '/js/app.js',
  '/js/ui.js',
  '/js/storage.js',
  '/js/prefs.js',
  '/js/calc.js',
  '/js/chart.js',
  '/js/backup.js',
  '/js/date.js',
  '/js/model.js',
  '/js/backup-actions.js',
  '/js/form-fields.js',
  '/js/view-form.js',
  '/js/view-list.js',
  '/js/view-results.js',
  '/js/view-settings.js',
  '/js/view-welcome.js',
  '/js/view-info.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});
