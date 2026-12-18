// JARVIS Car Scanner · Service Worker
// Cachea únicamente archivos estáticos de la app; nunca fotos, tokens ni datos privados.
const CACHE_NAME = "jcs-shell-v6";
const SHELL_FILES = [
  "./",
  "./index.html",
  "./vehicle.html",
  "./vehicle.css",
  "./library.html",
  "./library.css",
  "./library.js",
  "./settings.js",
  "./identify.js",
  "./scanner-core.js",
  "./vehicle.js",
  "./manifest.json",
  "./icon.svg",
  "./history.js"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith("jcs-shell-") && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    const shellPath = url.pathname.endsWith("/library.html") ? "./library.html" :
      url.pathname.endsWith("/vehicle.html") ? "./vehicle.html" : "./index.html";
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(shellPath, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(shellPath)) || (await caches.match("./index.html")) || Response.error())
    );
    return;
  }

  if (/\.(?:js|css|json|svg)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || Response.error())
    );
  }
});