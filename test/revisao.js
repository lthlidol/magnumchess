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
for (const f of ["study/progress/profile", "study/progress/srs", "study/coach/coach", "study/coach/notebook", "study/coach/review-plan"]) load(f);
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
console.log("ok: padrões, comparação, meta, marcas e linhas");
