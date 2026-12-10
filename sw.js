const VERSION = "ix-souls-beta-5-1-campaign";
const FILES = [
  "./",
  "./index.html",
  "./src/style.css?v=0.5.1",
  "./src/main.js?v=0.5.1",
  "./src/game.js",
  "./src/campaign.js",
  "./src/campaign-save.js",
  "./src/campaign-shell.js",
  "./src/campaign-world.js",
  "./src/campaign.css?v=0.5.1",
  "./src/adventure.js",
  "./src/adventure-art.js",
  "./src/legacy.js",
  "./src/math.js",
  "./src/level.js",
  "./src/physics.js",
  "./src/cat.js",
  "./src/cat-motion.js",
  "./src/cat-art.js",
  "./src/cinematics.js",
  "./src/world.js",
  "./src/environment.js",
  "./src/textures.js",
  "./src/audio.js",
  "./public/icon.svg",
  "./public/icon-192.png",
  "./public/icon-512.png",
  "./public/manifest.webmanifest",
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("ix-souls-") && k !== VERSION)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  if (
    event.request.method !== "GET" ||
    new URL(event.request.url).origin !== location.origin
  )
    return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(
            caches
              .open(VERSION)
              .then((cache) => cache.put(event.request, copy)),
          );
        }
        return response;
      })
      .catch(() =>
        caches
          .match(event.request)
          .then((cached) => cached || Response.error()),
      ),
  );
});
