// node test/academia.js — checks every Academia exercise against the rules and Stockfish.
const assert = require("assert");
const { Chess } = require("../vendor/chess/chess.js");
global.window = { MC: {} };
require("../js/study/content/lessons.js");
const { LESSONS, OPENING_IDEAS } = window.MC;
delete global.window; // stockfish.js would take Node for a browser

const load = (fen) => { const g = new Chess(); assert(g.load(fen), "FEN inválido " + fen); return g; };
const steps = LESSONS.flatMap((l) => l.steps.map((s, i) => ({ ...s, tag: l.id + "#" + (i + 1) })));
assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length, "id repetido");

for (const s of steps) {
  const g = load(s.fen);
  const other = s.fen.replace(/ ([wb]) (\S+) \S+ /, (_, t) => ` ${t === "w" ? "b" : "w"} - - `);
  assert(!load(other).in_check(), s.tag + ": lado que não joga está em xeque");
  if (!s.ok) continue;
  s.ok.forEach((m) => assert(g.moves().includes(m), `${s.tag}: ${m} ilegal`));
  if (s.ok.some((m) => m.endsWith("#")))
    assert.deepEqual(g.moves().filter((m) => m.endsWith("#")).sort(), [...s.ok].sort(), s.tag + ": falta um mate");
}
LESSONS.forEach((l) => l.play && load(l.play[0]));

const tree = require("../data/openings/openings-tree.json"), names = require("../data/openings/openings.json");
for (const o of OPENING_IDEAS) o.moves.split(" ").reduce((n, m) => (assert(n[m], o.name + ": fora da árvore"), n[m]), tree);
let named = 0;
(function walk(node, g) {
  for (const m in node) {
    assert(g.move(m), "lance ilegal na árvore: " + m);
    if (names[g.fen().split(" ").slice(0, 4).join(" ")]) named++;
    walk(node[m], g);
    g.undo();
  }
})(tree, new Chess());
assert(named >= Object.keys(names).length, "nomes inalcançáveis: " + named);
console.log(`regras ok: ${LESSONS.length} aulas, ${steps.length} passos, ${named} posições nomeadas`);

// Engine: an accepted move must be within 1 pawn of the best; list rejected moves that are just as good.
const sf = require("../vendor/stockfish/stockfish.js")();
// "node test/academia.js 0 3" checks every third step from the first: run 0, 1 and 2 of 3 side by side to finish sooner
const [part, parts] = process.argv.length > 3 ? process.argv.slice(2).map(Number) : [0, 1];
const ex = steps.filter((s) => s.ok).filter((_, n) => n % parts === part);
let i = -1, lines = {}, bad = 0;
const next = () => {
  if (++i === ex.length) { console.log(bad ? bad + " falha(s)" : "motor ok"); process.exit(bad ? 1 : 0); }
  lines = {};
  sf.postMessage("ucinewgame");
  sf.postMessage("position fen " + ex[i].fen);
  sf.postMessage("go depth 13");
};
sf.onmessage = (l) => {
  l = String(l);
  const m = /multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(l);
  if (m) lines[m[1]] = { cp: m[2] === "cp" ? +m[3] : m[3] > 0 ? 10000 : -10000, uci: m[4] };
  if (!l.startsWith("bestmove")) return;
  const s = ex[i], best = lines[1].cp;
  const all = Object.values(lines).map((x) => {
    const g = new Chess(s.fen);
    return { cp: x.cp, san: g.move({ from: x.uci.slice(0, 2), to: x.uci.slice(2, 4), promotion: x.uci[4] }).san };
  });
  for (const ok of s.ok) {
    const f = all.find((x) => x.san === ok);
    if (!f || best - f.cp > 100) { bad++; console.log(`FALHA ${s.tag}: ${ok} ${f ? f.cp : "fora do top 8"}; melhor ${all[0].san} ${best}`); }
  }
  const alt = all.filter((x) => !s.ok.includes(x.san) && best - x.cp <= 50);
  if (alt.length) console.log(`aviso ${s.tag}: também bons: ${alt.map((x) => x.san + " " + x.cp).join(", ")} (aceitos ${s.ok}, melhor ${best})`);
  next();
};
sf.postMessage("setoption name MultiPV value 8");
next();
