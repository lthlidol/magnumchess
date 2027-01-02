// node test/offline.js — the offline copy (sw.js): a version enters whole or not at all, and the page never waits for a stuck network.
const assert = require("assert"), fs = require("fs"), vm = require("vm"), root = __dirname + "/../", AT = "https://site.test/magnumchess/";
const code = fs.readFileSync(root + "sw.js", "utf8"), SUMS = JSON.parse(/^const SUMS = (.*);$/m.exec(code)[1]), VERSION = /^const VERSION = "(\w+)";$/m.exec(code)[1];
const key = (r) => new URL(typeof r === "string" ? r : r.url, AT).href;
const store = new Map(); // name of the cache -> Map
const open = async (n) => {
  if (!store.has(n)) store.set(n, new Map());
  const m = store.get(n);
  return { match: async (k) => m.get(key(k))?.clone(), put: async (k, r) => void m.set(key(k), r) };
};
function worker(net, skip = () => {}) {
  const on = {};
  vm.runInNewContext(code, { self: { addEventListener: (k, f) => (on[k] = f), skipWaiting: skip, clients: { claim: async () => {} } },
    caches: { open, keys: async () => [...store.keys()], delete: async (k) => store.delete(k) }, location: new URL(AT + "sw.js"), fetch: net, URL, crypto, setTimeout: (f, ms, v) => setTimeout(f, ms / 100, v) });
  const wait = (k, e = {}) => { let p; on[k]({ waitUntil: (x) => (p = x), ...e }); return p; };
  const ask = (url, method = "GET") => { let p = null; on.fetch({ request: { url, method }, respondWith: (x) => (p = x) }); return p; };
  return { wait, ask };
}
const asked = [], disk = async (r) => { const f = key(r).slice(AT.length); asked.push(f); return fs.existsSync(root + f) ? new Response(fs.readFileSync(root + f)) : new Response("", { status: 404 }); };
const stuck = () => new Promise(() => {}), down = async () => { throw new TypeError("sem rede"); };
(async () => {
  // a server still handing out one old file: this version does not enter, and the one in use stays
  const old = await open("magnumchess-3");
  await old.put("index.html", new Response("velho"));
  await old.put("css/style.css", new Response(fs.readFileSync(root + "css/style.css")));
  await assert.rejects(worker((r) => (key(r).endsWith("dist/base.js") ? new Response("de ontem") : disk(r))).wait("install"), /outra versão/);
  assert.equal(await (await old.match("index.html")).text(), "velho");

  // now whole. What is equal to the copy on the device is not downloaded again; a changed file is
  store.delete("magnumchess-" + VERSION); asked.length = 0;
  let sw = worker(disk);
  await sw.wait("install");
  assert(!asked.includes("css/style.css") && asked.includes("index.html"));
  assert.equal(store.get("magnumchess-" + VERSION).size, Object.keys(SUMS).length);
  let skipped = 0; worker(disk, () => skipped++).wait("message", { data: "trocar" }); assert.equal(skipped, 1, "só troca quando a pessoa pede");
  await open("magnumchess-outros"); await open("de-outro-projeto");
  await sw.wait("activate");
  assert.deepEqual([...store.keys()].sort(), ["de-outro-projeto", "magnumchess-" + VERSION, "magnumchess-outros"]);

  // a stuck network: every file of the version is answered, the page too, with or without "?v=1"
  sw = worker(stuck);
  for (const f of ["", "index.html", "dist/telas.js?v=1", "vendor/stockfish/stockfish.wasm"]) {
    const name = f.split("?")[0] || "index.html";
    assert.deepEqual(Buffer.from(await (await sw.ask(AT + f)).arrayBuffer()), fs.readFileSync(root + name), f);
  }
  // the others wait a little and then use the last copy
  await (await worker(async () => new Response("aula")).ask(AT + "aulas/")).text();
  await new Promise(setImmediate);
  assert.equal(await (await sw.ask(AT + "aulas/")).text(), "aula");
  assert.equal(await (await worker(down).ask(AT + "aulas/")).text(), "aula");
  await assert.rejects(worker(down).ask(AT + "glossario/"));
  // not ours: other sites, other projects at the same address, and what is sent
  for (const [u, m] of [["https://lichess.org/api/x"], ["https://site.test/outro/"], [AT, "POST"]]) assert.equal(sw.ask(u, m), null);
  console.log(`ok: versão ${VERSION}, ${Object.keys(SUMS).length} arquivos`);
})().catch((e) => { console.error(e); process.exit(1); });
