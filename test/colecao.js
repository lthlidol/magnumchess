// Coleção and Arena: the blows of a real game, the favourite piece, the small boards, the horde and the positions to save.
const assert = require("assert"), { Chess } = require("../vendor/chess/chess.js");
const store = {};
global.Chess = Chess; global.window = { MC: {}, addEventListener() {} };
global.localStorage = { getItem: (k) => store[k] || null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] };
global.document = { documentElement: { setAttribute() {}, dataset: {} } };
global.matchMedia = () => ({ matches: false });
const SOURCES = require("fs").readdirSync(__dirname + "/../js", { recursive: true }).sort((a, b) => a.startsWith("screens") - b.startsWith("screens"));
for (const f of ["util", "profile", "srs", "events", "coach", "tower-old", "tower-extra", "tower", "golpes", "arena"]) require(__dirname + "/../js/" + SOURCES.find((p) => p.endsWith(`/${f}.js`)));
const { MC } = window, G = MC.golpes, A = MC.arena;

// ---------- blows ----------
const seen = (fen, san) => { const g = new Chess(fen), m = g.move(san); assert(m, san); return G.seen(fen, m); };
const has = (fen, san, id) => assert(seen(fen, san).includes(id), `${id}: ${san} em ${fen} deu ${seen(fen, san)}`);
has("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "Nc7+", "garfo");
has("6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1", "Nf7#", "abafado");
has("6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1", "Nf7#", "mate");
has("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "exd6", "passant");
has("4k3/8/8/8/8/8/8/4K2R w K - 0 1", "O-O", "roque");
has("8/P7/8/8/8/8/8/k1K5 w - - 0 1", "a8=N", "cavalo");
has("4k3/8/8/8/4N3/8/8/4RK2 w - - 0 1", "Nf6+", "duplo");
assert.deepEqual(seen("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1", "e4"), []);
assert(!seen("r3k3/2p5/8/3N4/8/8/8/4K3 w - - 0 1", "Nxc7+").includes("cavalo"));
assert.deepEqual(G.keep(["garfo", "mate"], "f", "Nc7+"), ["Garfo", "Xeque-mate"]);
assert.deepEqual(G.keep(["garfo"], "g", "Nd7+"), []); // the first time stays
assert.deepEqual([MC.profile.get().moves.garfo.n, MC.profile.get().moves.garfo.fen], [2, "f"]);

// ---------- favourite piece ----------
const g = new Chess(); ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"].forEach((m) => g.move(m));
const list = g.history({ verbose: true });
assert.deepEqual(G.lived(list, "w"), { p: 1, b: 1, q: 1 + 1 + 3 + 10 });
assert.equal(G.look("q"), "");
MC.profile.set("fav", { type: "q", xp: { q: 50 } });
assert.equal(G.grow(list, "w"), "Veterana");
assert.equal(G.look("q"), "fav fav-1"); assert.equal(G.look("n"), "");
assert.equal(G.grow(list, "w"), ""); // same rank: nothing to tell
assert.deepEqual([0, 59, 60, 200, 500, 9999].map(G.rank), [0, 0, 1, 2, 3, 3]);

// ---------- small boards ----------
let seedNow = 7; const rnd = () => (seedNow = (seedNow * 16807) % 2147483647) / 2147483647;
for (const id in A.MINIS) {
  const s = A.parse(A.MINIS[id].rows);
  assert.equal(s.cells.length, s.n * s.n, id); assert(!A.check(s, "w") && !A.check(s, "b")); assert(A.moves(s).length > 3);
  for (let k = 0; k < 4; k++) { // whole games: never a move that leaves the own king in check, and always an end or 150 moves
    let t = s, n = 0;
    while (!A.result(t) && n++ < 150) { const m = A.think(t, 1, 120, rnd); assert(m); const next = A.make(t, m); assert(!A.check(next, t.turn)); assert(A.king(next, "w") >= 0 && A.king(next, "b") >= 0); t = next; }
  }
}
const mate = { ...A.parse(["k....", "P....", "K....", ".....", "....R"]), turn: "w" }; // the rook mates at once
const best = A.think(mate, 2, 0, rnd); assert.equal(A.result(A.make(mate, best)).color, "w");
assert.equal(A.result({ ...A.parse(["k....", "..Q..", ".....", ".....", "....K"]), turn: "b" }).color, "", "afogamento");
assert.equal(A.name(mate, 0), "a5"); assert.equal(A.name(mate, 24), "e1");
const up = A.make({ ...A.parse([".....", "P....", ".....", ".....", "k...K"]) }, [5, 0]); assert.equal(up.cells[0], "wQ".toLowerCase());

// ---------- horde ----------
const V = { p: 1, n: 3, b: 3, r: 5, q: 9 }, weight = (l) => l.reduce((t, p) => t + V[p], 0);
const kinds = new Set();
for (let k = 1; k <= 12; k++) for (let i = 0; i < 20; i++) {
  const w = A.wave(k, rnd); kinds.add(w.name);
  assert(w.pieces.length && w.pieces.length <= 12 && weight(w.pieces) <= Math.min(30, 2 + 2 * k), "onda " + k);
  const s = A.land(A.army(), w.pieces, rnd);
  assert.equal(A.alive(s), w.pieces.length); assert(!A.check(s, "w"), "a onda chegou dando xeque");
}
assert(kinds.size >= 6, "ondas iguais demais");
const [x, y] = A.offers(3, rnd); assert(x !== y && A.HELP[x] && A.HELP[y]);
assert.equal(A.help(A.army(), "p").cells.filter((c) => c === "wp").length, 6);
assert.equal(A.horde(A.army()), "onda"); assert.equal(A.horde(A.land(A.army(), ["n"], rnd)), null);

// ---------- positions to save ----------
const saves = require("../data/puzzles/salvar.json");
assert(saves.length >= 40); assert.equal(new Set(saves.map((q) => q.id)).size, saves.length);
for (const q of saves) {
  const c = new Chess(); assert(c.load(q.fen), q.id); assert(!c.in_check() && c.moves().length > 5, q.id);
  assert(Math.abs(A.balance(q.fen, "w")) <= 3, q.id); assert(q.rating >= 400 && q.rating <= 1900);
}
console.log(`ok: ${G.LIST.length} golpes, ${kinds.size} tipos de onda, ${saves.length} posições para salvar`);
