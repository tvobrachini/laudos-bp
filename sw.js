const CACHE = 'laudos-bp-71e98bbc';
const ASSETS = ['./', 'index.html', 'styles.css', 'icons.svg', 'app.js', 'state.js', 'ui.js', 'docstate.js', 'save.js', 'router.js', 'lock.js', 'photos.js', 'views/home.js', 'views/step.js', 'views/docs.js', 'views/signpanel.js', 'views/estruturados.js', 'views/perfil.js', 'schema.js', 'rules.js', 'calc.js', 'nbr9050.js', 'achados.js', 'zoning.js', 'mask.js', 'documents.js', 'legal-config.js', 'db.js', 'crypto.js', 'backup.js', 'migrate.js', 'sign.js', 'docref.js', 'util.js', 'manifest.webmanifest', 'icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first so updates arrive when online; cache keeps the app working in the field.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
