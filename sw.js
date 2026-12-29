"use strict";
// Offline support. Network first, so a published update is never hidden by the cache;
// the cache only answers when the network fails.
const CACHE = "magnumchess-3"; // renamed when the files change place
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/tokens.css", "css/style.css", "css/motion.css", "assets/icons/icon-192.png", "assets/icons/icon-512.png", "assets/fonts/magnum-pixel.ttf", "assets/fonts/magnum-pixel-fina.ttf",
  "vendor/chess/chess.js", "js/core/first.js", "dist/base.js", "dist/telas.js", "dist/cenas.js", "vendor/stockfish/stockfish.js", "vendor/stockfish/stockfish.wasm",
  "data/openings/openings.json", "data/openings/openings-tree.json", "data/puzzles/puzzles-offline.json", "data/puzzles/do-dia.json", "data/puzzles/salvar.json", "data/magno/falas.json", "data/magno/vozes.json", "data/magno/aulas.json",
  "data/library/index.json", "data/library/1-fundamentos.json", "data/library/2-taticas.json", "data/library/3-estrategia.json",
  "data/library/4-aberturas.json", "data/library/5-meio-jogo-e-finais.json",
  "data/library/6-pensamento-e-pratica.json", "data/library/pratica.json", "data/library/treino.json", "data/library/licoes.json", "data/library/balanca.json", "data/library/fixacao.json", "data/library/integrados.json", "data/library/competencies.json", "data/library/curso.json", "data/library/posicoes.json", "data/college/textos.json", "data/college/problemas.json",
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
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => /^magnumchess/.test(k) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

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
