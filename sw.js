const VERSION = "ix-souls-beta-6-long-routes";
const FILES = [
  "./",
  "./index.html",
  "./src/style.css?v=0.6.0",
  "./src/main.js?v=0.6.0",
  "./src/game.js?v=0.6.0",
  "./src/campaign.js?v=0.6.0",
  "./src/campaign-sections.js",
  "./src/campaign-save.js?v=0.6.0",
  "./src/campaign-shell.js?v=0.6.0",
  "./src/campaign-world.js",
  "./src/campaign.css?v=0.6.0",
  "./src/adventure.js",
  "./src/adventure-art.js?v=0.6.0",
  "./src/legacy.js?v=0.6.0",
  "./src/math.js",
  "./src/level.js",
  "./src/physics.js?v=0.6.0",
  "./src/stamina.js",
  "./src/cat.js?v=0.6.0",
  "./src/cat-motion.js?v=0.6.0",
  "./src/cat-art.js?v=0.6.0",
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
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES.map(url=>new Request(url,{cache: "reload"})))));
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
