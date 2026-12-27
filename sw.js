"use strict";
// Offline support. Network first, so a published update is never hidden by the cache;
// the cache only answers when the network fails.
const CACHE = "magnumchess-2", OLD = "magnumchess"; // renamed when the files changed folder
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/tokens.css", "css/style.css", "css/motion.css", "assets/icons/icon-192.png", "assets/icons/icon-512.png", "assets/fonts/magnum-pixel.ttf",
  "vendor/chess/chess.js", "vendor/stockfish/stockfish.js", "vendor/stockfish/stockfish.wasm",
  "data/openings/openings.json", "data/openings/openings-tree.json", "data/puzzles/puzzles-offline.json", "data/magno/falas.json", "data/magno/vozes.json", "data/magno/aulas.json",
  "data/library/index.json", "data/library/1-fundamentos.json", "data/library/2-taticas.json", "data/library/3-estrategia.json",
  "data/library/4-aberturas.json", "data/library/5-meio-jogo-e-finais.json",
  "data/library/6-pensamento-e-pratica.json", "data/library/pratica.json", "data/library/treino.json", "data/library/licoes.json", "data/library/fixacao.json", "data/library/integrados.json", "data/library/competencies.json", "data/library/curso.json", "data/library/posicoes.json", "data/college/textos.json", "data/college/problemas.json",
  "js/world/sprites.js", "js/core/util.js", "js/core/engine.js", "js/core/board.js", "js/study/progress/profile.js", "js/study/progress/srs.js", "js/study/coach/coach.js", "js/study/coach/tower-old.js", "js/study/coach/tower.js", "js/study/coach/cup.js", "js/study/coach/habit.js", "js/study/coach/notebook.js", "js/study/content/drills.js", "js/world/sound.js", "js/world/world.js", "js/world/effects.js", "js/screens/practice/reflex.js", "js/screens/home/welcome.js", "js/screens/play/analysis.js", "js/screens/play/review.js",
  "js/screens/practice/puzzles.js", "js/screens/play/play.js", "js/screens/play/tower.js", "js/screens/play/cup.js", "js/screens/play/report.js", "js/screens/practice/lab.js", "js/study/content/lessons.js", "js/screens/learn/academy.js", "js/screens/practice/think.js", "js/screens/progress/growth.js",
  "js/study/progress/backup.js", "js/core/motion.js", "js/study/content/narrate.js", "js/study/content/library.js", "js/study/content/explain.js", "js/screens/learn/unit-ui.js", "js/screens/learn/listen.js", "js/screens/learn/library-ui.js", "js/study/progress/skills.js", "js/screens/progress/skills-ui.js", "js/study/content/course.js", "js/study/content/compose.js", "js/screens/practice/mind.js", "js/screens/progress/notebook-ui.js", "js/screens/learn/college.js", "js/screens/learn/course-ui.js", "js/screens/home/home.js", "js/core/main.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES);
    const takes = await (await cache.match("data/magno/vozes.json")).json();
    await cache.addAll(Object.values(takes)); // Magno's recorded lines
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => e.waitUntil(caches.delete(OLD).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // lichess/chess.com go straight through
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = url.origin + url.pathname; // "?v=1" is the same file
    try {
      const res = await fetch(e.request, { cache: "no-cache" }); // ask the server: old and new files must not mix
      if (res.status === 200) e.waitUntil(cache.put(key, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(key);
      if (hit) return hit;
      throw err;
    }
  })());
});
