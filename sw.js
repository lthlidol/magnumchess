"use strict";
// Offline support. Network first, so a published update is never hidden by the cache;
// the cache only answers when the network fails.
const CACHE = "magnumchess";
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/tokens.css", "css/style.css", "css/motion.css", "icons/icon-192.png", "icons/icon-512.png", "fonts/magnum-pixel.ttf",
  "lib/chess.js", "engine/stockfish.js", "engine/stockfish.wasm",
  "openings.json", "openings-tree.json", "puzzles-offline.json",
  "library/index.json", "library/1-fundamentos.json", "library/2-taticas.json", "library/3-estrategia.json",
  "library/4-aberturas.json", "library/5-meio-jogo-e-finais.json",
  "library/6-pensamento-e-pratica.json", "library/pratica.json", "library/integrados.json", "library/competencies.json",
  "js/sprites.js", "js/util.js", "js/engine.js", "js/board.js", "js/profile.js", "js/srs.js", "js/analysis.js", "js/review.js",
  "js/puzzles.js", "js/play.js", "js/lab.js", "js/lessons.js", "js/academy.js", "js/think.js", "js/growth.js",
  "js/backup.js", "js/motion.js", "js/library.js", "js/library-ui.js", "js/skills.js", "js/skills-ui.js", "js/home.js", "js/main.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // lichess/chess.com go straight through
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = url.origin + url.pathname; // "?v=1" is the same file
    try {
      const res = await fetch(e.request, { cache: "no-cache" }); // ask the server: old and new files must not mix
      if (res.ok) e.waitUntil(cache.put(key, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(key);
      if (hit) return hit;
      throw err;
    }
  })());
});
