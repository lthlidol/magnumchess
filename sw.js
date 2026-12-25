"use strict";
// Offline support. Network first, so a published update is never hidden by the cache;
// the cache only answers when the network fails.
const CACHE = "magnumchess";
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/tokens.css", "css/style.css", "css/motion.css", "icons/icon-192.png", "icons/icon-512.png", "fonts/magnum-pixel.ttf",
  "lib/chess.js", "engine/stockfish.js", "engine/stockfish.wasm",
  "data/openings.json", "data/openings-tree.json", "data/puzzles-offline.json", "data/falas.json", "data/vozes.json",
  "data/library/index.json", "data/library/1-fundamentos.json", "data/library/2-taticas.json", "data/library/3-estrategia.json",
  "data/library/4-aberturas.json", "data/library/5-meio-jogo-e-finais.json",
  "data/library/6-pensamento-e-pratica.json", "data/library/pratica.json", "data/library/integrados.json", "data/library/competencies.json", "data/library/curso.json",
  "js/core/sprites.js", "js/core/util.js", "js/core/engine.js", "js/core/board.js", "js/study/profile.js", "js/study/srs.js", "js/study/coach.js", "js/study/tower.js", "js/study/habit.js", "js/study/drills.js", "js/core/sound.js", "js/core/world.js", "js/screens/reflex.js", "js/screens/welcome.js", "js/screens/analysis.js", "js/screens/review.js",
  "js/screens/puzzles.js", "js/screens/play.js", "js/screens/tower.js", "js/screens/report.js", "js/screens/lab.js", "js/study/lessons.js", "js/screens/academy.js", "js/screens/think.js", "js/screens/growth.js",
  "js/study/backup.js", "js/core/motion.js", "js/study/library.js", "js/screens/library-ui.js", "js/study/skills.js", "js/screens/skills-ui.js", "js/study/course.js", "js/screens/course-ui.js", "js/screens/home.js", "js/core/main.js",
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
