const VERSION = "ix-souls-beta-6-sprint-camera";
const FILES = [
  "./",
  "./index.html",
  "./src/style.css?v=0.6.7",
  "./src/main.js?v=0.6.9",
  "./src/game.js?v=0.6.9",
  "./src/campaign.js?v=0.6.4",
  "./src/campaign-sections.js?v=0.6.3",
  "./src/campaign-additions.js?v=0.6.4",
  "./src/campaign-additions-art.js",
  "./src/campaign-save.js?v=0.6.4",
  "./src/campaign-shell.js?v=0.6.7",
  "./src/campaign-world.js?v=0.6.9",
  "./src/campaign-scenery.js?v=0.6.9",
  "./src/scenery-palette.js?v=0.6.3",
  "./src/campaign.css?v=0.6.2",
  "./src/adventure.js?v=0.6.4",
  "./src/adventure-art.js?v=0.6.8",
  "./src/legacy.js?v=0.6.9",
  "./src/math.js",
  "./src/level.js",
  "./src/physics.js?v=0.6.7",
  "./src/stamina.js",
  "./src/cat.js?v=0.6.8",
  "./src/cat-motion.js?v=0.6.8",
  "./src/cat-art.js?v=0.6.6",
  "./src/cinematics.js",
  "./src/presentation.js?v=0.6.9",
  "./src/world.js?v=0.6.9",
  "./src/environment.js?v=0.6.2",
  "./src/textures.js",
  "./src/audio.js?v=0.6.4",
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
