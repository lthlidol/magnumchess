// Revisão: o que mudou, os padrões, a meta em três passos, as partidas marcadas e as linhas contra rivais.
const fs = require("fs"), assert = require("assert"), root = __dirname + "/../";
const store = {};
global.window = { MC: {} };
global.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = String(v)) };
global.Chess = require(root + "vendor/chess/chess.js").Chess;
global.structuredClone = structuredClone;
window.localStorage = global.localStorage;
const MC = window.MC, load = (f) => eval(fs.readFileSync(root + "js/" + f + ".js", "utf8"));
MC.pieceMap = () => ({});
for (const f of ["study/progress/profile", "study/progress/srs", "study/progress/events", "study/coach/coach", "study/coach/notebook", "study/coach/review-plan", "study/coach/own-book", "study/content/drills"]) load(f);
const R = MC.reviewPlan, P = () => MC.profile.get(), DAY = 86400000, now = Date.now();
const game = (at, tags = {}, acc = 80) => ({ at, tags, acc, bad: Object.keys(tags).length, res: 1, phases: {}, punish: { ok: 0, n: 0 }, had: false, low: false });

// every kind of mistake has its routine, and its lesson is a concept with exercises
const library = fs.readdirSync(root + "data/library").map((f) => fs.readFileSync(root + "data/library/" + f, "utf8")).join();
for (const t in MC.notes.KIND) {
  assert(R.HOW[t] && R.HOW[t].length === 3, "rotina de " + t);
  assert(library.includes(`"${MC.notes.KIND[t].concept}"`), "lição de " + t);
}

// ten games: loose pieces in seven, forks only in the older ones
const list = Array.from({ length: 10 }, (_, i) => game(now - (i + 1) * DAY, i >= 5 ? { garfo: 1, indefesa: 1 } : i % 2 ? { indefesa: 1 } : {}));
MC.profile.set("games", list);
const trends = R.trends(), of = (t) => trends.find((x) => x.tag === t);
assert.equal(of("indefesa").state, "down");
assert.equal(of("garfo").state, "gone");
assert.equal(of("garfo").dots.length, 10);
assert.equal(trends[trends.length - 1].tag, "garfo", "o que sumiu vai para o fim");
assert(!of("mate"));

// the comparison moves only with new games
let look = R.look(now);
assert.equal(look.prev, null);
assert.deepEqual(R.changes(look), []);
assert.equal(R.look(now + 1000).cur.at, now, "sem partida nova, a foto é a mesma");
MC.profile.set("games", [game(now, {}, 96), ...list]);
look = R.look(now + DAY);
const texts = R.changes(look).map((c) => c.text).join("; ");
assert(/1 partida nova analisada/.test(texts) && /Precisão: de 80% para 82%/.test(texts), texts);

// the goal: nothing done at first; lesson, practice and five clean games reach it, once
R.setMeta("indefesa", now);
let s = R.steps();
assert(!s.lesson && s.practice === 0 && s.apply.n === 0 && !s.reached);
MC.profile.set("library", { "peca-indefesa": { ok: 1, n: 1, ms: 0, last: now + 1 } });
MC.profile.set("evid", Array.from({ length: 9 }, (_, i) => ({ id: "p" + i, at: now + 2, ok: true, by: "puz", t: ["hangingPiece"] })));
assert(!R.check(now + 3), "sem partidas, a meta não fecha");
MC.profile.set("games", [1, 2, 3, 4, 5].map((i) => game(now + i * 1000, i === 1 ? { indefesa: 1 } : {})));
s = R.steps();
assert(s.lesson && s.practice === 8 && s.apply.ok && s.apply.bad === 1 && s.reached);
assert(R.check(now + 10) && !R.check(now + 11) && P().meta.done === now + 10);
MC.profile.set("games", [1, 2, 3, 4, 5].map((i) => game(now + i * 2000, i < 3 ? { indefesa: 1 } : {})));
assert(!R.steps().apply.ok, "duas vezes em cinco não basta");

// marked games
const g = { src: "lichess", label: "a vs b", pgn: '[UTCDate "2026.01.02"]\n[UTCTime "10:00:00"]\n\n1. e4 e5 1-0', whiteName: "a", blackName: "b", user: "a", mode: "blitz" };
assert(R.mark(g) && R.marked(g) && P().marks.length === 1);
assert(!R.mark(g) && !R.marked(g) && !P().marks.length);
for (let i = 0; i < 35; i++) R.mark({ ...g, pgn: g.pgn.replace("10:00:00", "10:00:" + i) });
assert.equal(P().marks.length, 30);

// lines against a rival: the exercises are the player's turns
const line = { rival: "Rui", name: "Siciliana", color: "b", moves: "e4 c5 Nf3 d6" };
assert.deepEqual(R.items(line).map((x) => x.solution[0]), ["c7c5", "d7d6"]);
assert.deepEqual(R.items({ ...line, color: "w" }).map((x) => x.solution[0]), ["e2e4", "g1f3"]);
assert(!R.saveLine({ ...line, moves: "e4" }), "sem lance do jogador não há o que treinar");
assert(R.saveLine(line) && R.saveLine(line) && P().lines.length === 1 && R.hasLine(line));
R.saveLine({ ...line, rival: "Ana" });
assert.equal(R.lineItems().length, 2, "a mesma posição não vira dois exercícios");
R.dropLine(line);
assert.equal(P().lines.length, 1);
MC.srs.record(R.lineItems()[0].id, false);
assert.equal(MC.srs.tally("rival").n, 1);
assert.equal(MC.srs.tally("puzzle").n, 0, "linha de rival não entra na conta dos puzzles");

// spaced review: each right answer on its day takes it further, up to 90 days; a miss goes back to one day... and the day itself
{
  const real = Date.now, days = [];
  let t = now;
  Date.now = () => t;
  for (let i = 0; i < 8; i++) { const st = MC.srs.record("longe", true); days.push(Math.round((st.due - t) / DAY)); t = st.due; }
  assert.deepEqual(days, [1, 2, 4, 8, 15, 31, 62, 90]);
  // a miss halves the half-life and waits in the review; the floor is half a day. Below 80% of chance an item is due
  const far = MC.srs.state("longe").h, miss = MC.srs.record("longe", false);
  assert.deepEqual([miss.h, miss.due], [far / 2, t]);
  for (let i = 0; i < 12; i++) MC.srs.record("longe", false);
  assert.equal(MC.srs.state("longe").h, .5);
  // what was missed is free among the mistakes at once, and enters the review of the day some hours later
  const pool = [{ id: "longe" }], queue = () => MC.srs.dueQueue(pool, true).length;
  assert.deepEqual([MC.srs.errors(pool).length, queue()], [1, 0]);
  t += 4 * 3600000;
  assert.equal(queue(), 1);
  const st = MC.srs.record("novo", true), C = MC.srs.chance;
  assert.deepEqual([st.h, C(st, t), +C(st, t + 3 * DAY).toFixed(3), +C(st, st.due).toFixed(3)], [3, 1, .5, .8]);
  Date.now = real;
}

// Minhas partidas: what is read from a game, the tree and the line that costs most
{
  const B = MC.ownBook, pgn = (w, b, res, moves, head = "") => ({ whiteName: w, blackName: b, pgn: `[White "${w}"]\n[Black "${b}"]\n[Result "${res}"]\n${head}\n${moves} ${res}` });
  assert.deepEqual(B.read(pgn("Eu", "x", "1-0", "1. e4 { [%clk 0:03:00] } 1... e5 { [%clk 0:02:59] } 2. Nf3! $1 Nc6"), "eu"), { c: "w", r: 1, m: "e4 e5 Nf3 Nc6" });
  assert.deepEqual(B.read(pgn("x", "Eu", "1-0", "1. e4 c5"), "eu"), { c: "b", r: 0, m: "e4 c5" });
  assert.equal(B.read(pgn("Eu", "x", "*", "1. e4 c5"), "eu"), null, "partida em andamento");
  assert.equal(B.read(pgn("a", "b", "1-0", "1. e4 c5"), "eu"), null);
  assert.equal(B.read(pgn("Eu", "x", "1-0", "1. e4 c5", '[FEN "8/8/8/8/8/8/8/K1k5 w - - 0 1"]\n'), "eu"), null, "começou de outra posição");
  assert.equal(B.opening("1. e4 e5 " + "2. Nf3 Nc6 3. Ng1 Nb8 ".repeat(9)).split(" ").length, B.PLIES);
  const many = (n, c, r, m) => Array.from({ length: n }, () => ({ c, r, m }));
  const games = [...many(6, "w", 1, "e4 e5 Nf3 Nc6 Bb5"), ...many(4, "w", 0, "e4 c5 Nf3 d6 d4"), ...many(1, "w", .5, "d4 d5"), ...many(5, "b", 0, "e4 e5 Nf3 f6 Nxe5 fxe5")];
  const top = B.next(B.of(games, "w"), "");
  assert.deepEqual(top.map((x) => [x.san, x.n, x.w, x.d, x.l]), [["e4", 10, 6, 0, 4], ["d4", 1, 0, 1, 0]]);
  assert.deepEqual(B.next(B.of(games, "w"), "e4").map((x) => x.san), ["e5", "c5"]);
  assert.deepEqual(B.next(B.of(games, "w"), "e4 e5 Nf3 Nc6 Bb5"), []);
  assert(B.isLow(B.next(B.of(games, "w"), "e4")[1]) && !B.isLow(top[1]), "uma partida só não diz nada");
  assert.equal(B.leak(games, "w").path, "e4 c5 Nf3 d6 d4");
  assert.equal(B.leak(games, "b"), null, "perder todas não aponta uma linha");
  assert.equal(B.clean({ user: "eu", games: [{ c: "x" }, 5, null] }), null);
  assert.equal(B.clean({ user: "eu", site: "outro", games: [...games, { c: "w", r: 3, m: "e4" }] }).games.length, games.length);
}

// Xeques e capturas: every one of them, each pair of squares once
{
  const D = MC.drills;
  assert.deepEqual(D.forcing("4k3/8/8/3p4/4P3/8/8/4K2R w K - 0 1").map((m) => [m.san, m.check, m.capture]).sort(), [["Rh8+", true, false], ["exd5", false, true]].sort());
  assert.deepEqual(D.forcing("3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1").map((m) => m.san), ["exd8=Q+"], "as quatro promoções são uma seta só");
  assert.deepEqual(D.forcing(new global.Chess().fen()), []);
  const set = JSON.parse(fs.readFileSync(root + "data/puzzles/puzzles-offline.json", "utf8")).filter((p) => p.rating <= 1100), got = D.busy(set);
  assert.equal(got.length, D.MODES.xeques.count);
  assert(got.every((p) => D.forcing(p.fen).length >= 2 && D.forcing(p.fen).length <= 6) && new Set(got).size === got.length);
}
console.log("ok: padrões, comparação, meta, marcas, linhas, intervalos, minhas partidas e xeques e capturas");
