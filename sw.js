"use strict";
// Offline copy. Each version of the site is one cache, downloaded whole and checked before it is used, so old and new files never mix.
// The page is answered from it at once, with any signal; the network is only asked for what is not in it.
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/tokens.css", "css/style.css", "css/motion.css", "assets/icons/icon-192.png", "assets/icons/icon-512.png", "assets/icons/icon-maskable.png", "assets/fonts/press-start-2p.woff2", "assets/fonts/nunito-bold.woff2", "assets/fonts/nunito-black.woff2",
  "vendor/chess/chess.js", "js/core/first.js", "dist/base.js", "dist/telas.js", "dist/cenas.js", "vendor/stockfish/stockfish.js", "vendor/stockfish/stockfish.wasm",
  "data/openings/openings.json", "data/openings/openings-tree.json", "data/puzzles/puzzles-offline.json", "data/puzzles/do-dia.json", "data/puzzles/salvar.json", "data/magno/falas.json", "data/magno/vozes.json", "data/magno/aulas.json",
  "data/library/index.json", "data/library/1-fundamentos.json", "data/library/2-taticas.json", "data/library/3-estrategia.json",
  "data/library/4-aberturas.json", "data/library/5-meio-jogo-e-finais.json",
  "data/library/6-pensamento-e-pratica.json", "data/library/pratica.json", "data/library/treino.json", "data/library/licoes.json", "data/library/balanca.json", "data/library/fixacao.json", "data/library/integrados.json", "data/library/competencies.json", "data/library/curso.json", "data/library/posicoes.json", "data/college/textos.json", "data/college/problemas.json",
];
// the two lines below are written by tools/juntar.js
const VERSION = "9fa601cc6124e697";
const SUMS = {"index.html":"808c20b6a4d5eb37","manifest.webmanifest":"59259fe77e8eca04","css/tokens.css":"bb9dc20ccf5ebdbc","css/style.css":"fafee9ffab0d017c","css/motion.css":"dd3e55691971fee3","assets/icons/icon-192.png":"ed3d1dd0f76a8cc3","assets/icons/icon-512.png":"db268ee995f2b059","assets/icons/icon-maskable.png":"125c773859a30c2c","assets/fonts/press-start-2p.woff2":"232c51e3a989c5db","assets/fonts/nunito-bold.woff2":"af0df1cba9792d53","assets/fonts/nunito-black.woff2":"6ffe79f74681a2fb","vendor/chess/chess.js":"1a6803b787dc4a6f","js/core/first.js":"406059bc91236b5c","dist/base.js":"b3bb55c4bde106fb","dist/telas.js":"e359263c7e237705","dist/cenas.js":"10744c6dd6b127fe","vendor/stockfish/stockfish.js":"e9efe5d7758f5178","vendor/stockfish/stockfish.wasm":"782f305b7925d9c1","data/openings/openings.json":"b04a7dcf32b4c02f","data/openings/openings-tree.json":"b60f74bd1429bf64","data/puzzles/puzzles-offline.json":"571aeee13c4fd685","data/puzzles/do-dia.json":"a8c1012cddd495e4","data/puzzles/salvar.json":"8b94dfb43f418c9b","data/magno/falas.json":"2e5a01697b16679e","data/magno/vozes.json":"dc2bf49388feef3a","data/magno/aulas.json":"ca3d163bab055381","data/library/index.json":"764e189103b0bedd","data/library/1-fundamentos.json":"465a0614e086e034","data/library/2-taticas.json":"46ee7bfee4c2a776","data/library/3-estrategia.json":"e1e49cb7653cace8","data/library/4-aberturas.json":"d47edea8806464c5","data/library/5-meio-jogo-e-finais.json":"ae9b6db235993d9f","data/library/6-pensamento-e-pratica.json":"e08d4a1a506bed30","data/library/pratica.json":"1179ef003e0bb56f","data/library/treino.json":"641681888b420822","data/library/licoes.json":"efb6e7084826c6ca","data/library/balanca.json":"a4c9100d9b258161","data/library/fixacao.json":"4c292abef367c255","data/library/integrados.json":"a444a8d28fcb8017","data/library/competencies.json":"06602700f5eb221b","data/library/curso.json":"89c3f633d62ee48c","data/library/posicoes.json":"c16d7bb9fc6423aa","data/college/textos.json":"0b1eaed945f58ee6","data/college/problemas.json":"e2a7f5b3898f9a6f","assets/audio/magno/887b96aad518.mp3":"0f74deb074970d87","assets/audio/magno/9ec382d6f056.mp3":"3af5dd1a268ca120","assets/audio/magno/d407a506cfe2.mp3":"ff1b3e234498dc88","assets/audio/magno/3d960d5a2a7a.mp3":"529abf2e4076d4aa","assets/audio/magno/fa4aa476e074.mp3":"009124ca476aa33d","assets/audio/magno/0b84713c8672.mp3":"bf569cbf03a8ed45","assets/audio/magno/5f7c1a6c4ac5.mp3":"1d6fbdddb832898c","assets/audio/magno/16ca5f0cd036.mp3":"6686cd90f1b9c857","assets/audio/magno/da19534efd91.mp3":"1a16c3dd5b559f20","assets/audio/magno/fe3b4d7065f5.mp3":"d244152ce6632153","assets/audio/magno/4c19829ec2b8.mp3":"9f33bd9d3fd953c7","assets/audio/magno/78d52a1f9a8a.mp3":"ad611fbd9087df53","assets/audio/magno/a0547dffa684.mp3":"9bef6f8e3009a106","assets/audio/magno/9f768c039355.mp3":"13a96df17a29255f","assets/audio/magno/65ca3195efe6.mp3":"f2c104ed1525eb37","assets/audio/magno/bc64df2019e0.mp3":"597c2b6c6adad8e4","assets/audio/magno/3791866495bf.mp3":"46073c4600f2107a","assets/audio/magno/3b498bd277df.mp3":"a45deafdbf8aae6b","assets/audio/magno/ca11dc8e7e87.mp3":"935bff60c681ccbd","assets/audio/magno/873545d4d85b.mp3":"e0f9e143c38967ea","assets/audio/magno/a1feb92656c6.mp3":"f675eaf3e39263ad","assets/audio/magno/9b709d694d58.mp3":"6f4462e1703b01d0","assets/audio/magno/17c3bcd7a299.mp3":"488a64cb56244cf9","assets/audio/magno/578040de56d5.mp3":"bb9b785db5fbb6fb","assets/audio/magno/ef2406457e29.mp3":"b005eaecb277be97","assets/audio/magno/2bdc8515a318.mp3":"c8a44d51a8da1cbc","assets/audio/magno/75c9d2bb9124.mp3":"f604702265ceded3","assets/audio/magno/d52e266e7f5e.mp3":"86c3bbe9ca6576a7","assets/audio/magno/50dd61963a09.mp3":"05d86200bfb1ea32","assets/audio/magno/984a09a089d6.mp3":"9b360de3474e0858","assets/audio/magno/e39dbd608fc7.mp3":"76ea49c67bbef4c2","assets/audio/magno/ea06f5b0726d.mp3":"26ecabc7804c25c9","assets/audio/magno/995af1f94711.mp3":"d01ddad9b9d4246a","assets/audio/magno/39a44ea40d8e.mp3":"29082e6cd6ec09b6","assets/audio/magno/88b897a2b174.mp3":"04ffcaeda790da2f"};
const CACHE = "magnumchess-" + VERSION, OTHERS = "magnumchess-outros", PATIENCE = 4000; // OTHERS = text pages and lessons read aloud
const ROOT = new URL("./", location).pathname;

const sum = async (data) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);

// the file of this version: from a copy already on the device, or from the network. A server still handing out the old one is refused
async function bring(name, cache, olds) {
  for (const old of olds) {
    const hit = await old.match(name);
    if (hit && await sum(await hit.clone().arrayBuffer()) === SUMS[name]) return cache.put(name, hit);
  }
  const res = await fetch(name, { cache: "no-cache" });
  if (res.status !== 200 || await sum(await res.clone().arrayBuffer()) !== SUMS[name]) throw new Error(name + ": outra versão");
  return cache.put(name, res);
}

self.addEventListener("install", (e) => e.waitUntil((async () => {
  const names = (await caches.keys()).filter((k) => /^magnumchess/.test(k) && k !== CACHE);
  const olds = await Promise.all(names.map((k) => caches.open(k))), cache = await caches.open(CACHE), need = FILES.filter((f) => f !== "./");
  await Promise.all(need.map((f) => bring(f, cache, olds))); // one missing = this version is not installed, and the browser tries again later
  await Promise.allSettled(Object.keys(SUMS).filter((f) => !need.includes(f)).map((f) => bring(f, cache, olds))); // recorded lines: without one, the network answers
})()));
self.addEventListener("message", (e) => { if (e.data === "trocar") self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (/^magnumchess/.test(k) && k !== CACHE && k !== OTHERS) await caches.delete(k);
  await self.clients.claim();
})()));

// not part of the version: the network first, but it does not hold the page for ever
async function other(req, key) {
  const cache = await caches.open(OTHERS), hit = await cache.match(key);
  const net = fetch(req).then((res) => { if (res.status === 200) cache.put(key, res.clone()); return res; });
  if (!hit) return net;
  return Promise.race([net.catch(() => hit), new Promise((r) => setTimeout(r, PATIENCE, hit))]);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith(ROOT)) return; // lichess/chess.com go straight through
  const name = url.pathname.slice(ROOT.length) || "index.html"; // "?v=1" is the same file
  e.respondWith(Object.hasOwn(SUMS, name)
    ? caches.open(CACHE).then((c) => c.match(name)).then((hit) => hit || fetch(e.request))
    : other(e.request, url.origin + url.pathname));
});
