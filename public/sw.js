const cacheName = "vivacanvas-shell-1";
const shell = ["/", "/app.js", "/style.css", "/words.js", "/sample.js"];
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(shell))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("vivacanvas-shell-") && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method === "GET" &&
    url.origin === self.location.origin &&
    shell.includes(url.pathname)
  ) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(url.pathname)),
    );
  }
});
