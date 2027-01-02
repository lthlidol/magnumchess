// node test/licao.js — the lessons of one task per screen: size, short questions, stars that can be fetched, and a halfway lesson that keeps the place.
const assert = require("assert"), store = {};
const { Chess } = require("../vendor/chess/chess.js");
Object.assign(global, { Chess, window: { MC: {} }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] }, document: { getElementById: () => null, addEventListener() {}, documentElement: { setAttribute() {} } } });
for (const f of ["core/util", "study/progress/profile", "study/progress/srs", "study/progress/events", "study/progress/backup", "study/coach/coach", "study/content/drills", "study/content/lessons", "study/content/narrate", "study/progress/skills", "study/content/library", "study/content/explain", "study/content/course"]) require("../js/" + f + ".js");
const { MC } = window, L = MC.library, K = MC.course, data = (f) => require("../data/library/" + f), index = data("index.json"), units = data("licoes.json");
L.fill(index, index.modules.map((m) => data(m.file)), data("pratica.json"), data("integrados.json"), data("treino.json"), data("fixacao.json"), units, data("balanca.json"));
K.fill(data("curso.json"));
const SHORTEST = { "torre-e1": 1, "torre-e2": 2, "torre-e3": 3, "torre-e4": 3 };
for (const id in units) {
  const u = L.byId[id].unit;
  assert(u.steps.length >= 6 && u.steps.length <= 8 && u.steps.every((x) => x && L.hands(x)), id + ": de 6 a 8 exercícios");
  for (const x of u.steps) {
    assert(x.ask.split(/\s+/).length <= 12, `${x.id}: a frase do Magno passa de 12 palavras`);
    assert(MC.explain.before(x, true)[0].p.length && MC.explain.after(x).length >= 2, x.id);
    if (!x.stars) continue;
    const way = L.route(x.start, x.stars);
    assert.equal(way.length, SHORTEST[x.id], `${x.id}: ${way.map((m) => m.to)}`);
    assert(!L.exercises.includes(x), x.id + ": estrela não vai para prova nem revisão");
    assert(L.solo(x.start).moves({ verbose: true }).every((m) => m.piece === way[0].piece));
  }
}
// every topic is a lesson: the example can be played, there is a way to think, and from 4 to 8 questions come in one lesson
for (const c of L.all) {
  const steps = c.unit.steps, asked = steps.filter((x) => L.exById[x.id]);
  assert(asked.every(L.hands), c.id + ": pergunta com alternativas");
  assert(steps.every(Boolean) && new Set(steps.map((x) => x.id)).size === steps.length, c.id + ": passo repetido");
  if (units[c.id]) continue;
  assert.equal(steps[0].kind, "show", c.id);
  assert(c.looks.every((x) => steps.includes(x)), c.id + ": exemplo fora da lição");
  assert(asked.length >= 4 && asked.length <= 8, `${c.id}: ${asked.length} perguntas`);
  assert(c.steps.length && c.mistakes && c.summary.length, c.id + ": sem passo a passo, erro comum ou resumo");
  for (const x of c.looks.filter((y) => y.kind === "show")) { const g = L.game(x.start); assert(x.first && x.last && x.line.every((m) => g.move(m)), c.id + ": exemplo ilegal"); }
}
// what was already done gives its place to what is still new or due
{
  const c = L.all.find((x) => !x.unit.own && x.path.length > 8), done = c.path[0];
  assert(c.unit.steps.includes(done));
  MC.srs.record("lib:" + done.id, true);
  assert(!c.unit.steps.includes(done), "a lição repete o que já foi feito e deixa o novo de fora");
}
// the scale: its trades have captures on both sides, "good" agrees with the sum, and the pieces to find are all those in play
const toys = data("balanca.json"), WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9 };
for (const [id, t] of Object.entries(toys.trade)) {
  const x = L.byId[id].looks[0], g = L.game(x.start), me = g.turn(), sum = { [me]: 0, [me === "w" ? "b" : "w"]: 0 };
  x.line.forEach((s) => { const m = g.move(s); if (m.captured) sum[m.color] += WORTH[m.captured]; });
  const [won, lost] = Object.values(sum);
  assert(won && lost && (t.good ? won >= lost : won <= lost), `${id}: ${won} a ${lost}`);
  if (!t.find) continue;
  const out = g.board().flatMap((row, r) => row.map((p, f) => p && p.color !== me && !"pk".includes(p.type) && r !== (me === "w" ? 0 : 7) && "abcdefgh"[f] + (8 - r))).filter(Boolean);
  assert.deepEqual([...t.find.squares].sort(), out.sort(), id + ": peças em jogo");
}
for (const id in toys.build) assert(L.byId[id] && toys.build[id].after.includes(WORTH[toys.build[id].target]), id);
for (const id in toys.side) assert(L.exById[id].kind === "choice", id);
// left halfway, the topic is still the next one; finished, the trail goes on
const c = L.byId.torre;
K.next().course.concepts.slice(0, K.next().course.concepts.indexOf(c)).forEach((x) => MC.srs.record("lib:" + x.exercises[0].id, true));
assert.equal(K.next().c, c);
MC.srs.record("lib:torre-1", true);
MC.keep.set("unit", { id: "torre" });
assert.equal(K.next().c, c, "lição pela metade");
MC.keep.drop("unit");
assert.equal(K.next().c, K.after(c));
// every answer that can be saved feeds the Competências: one without a competency broke that screen
MC.skills.fill(data("competencies.json"));
for (const id in L.exById) assert(Array.isArray(L.exById[id].comps), id + ": sem competência");
L.record(L.exById["torre-e1"], true, 1000);
MC.skills.list.forEach((s) => MC.skills.stats(s));
// the mistake that an example shows is never asked as the right move
for (const c of L.all) c.examples.forEach((e, i) => { if (e.slip === undefined) return; assert(e.line[e.slip], c.id); assert(!L.exById[`${c.id}-lance${i ? i + 1 : ""}-${e.slip + 1}`], c.id + ": pede o erro do exemplo"); });
// answers given when there were options: a mastered topic stays mastered, a begun one stays begun, and none of them comes back in the course
{
  const c = L.byId["par-bispos"], old = c.exercises.map((x) => "lib:" + x.id), srs = (h, due) => Object.fromEntries(old.map((k) => [k, { h, due }]));
  assert(c.exercises.every((x) => !L.hands(x)));
  assert.equal(L.state(c, srs(6, Date.now() + 1e9)), "dominado");
  assert.equal(L.state(c, srs(1, 0)), "estudando");
  assert.equal(L.state(c, Object.fromEntries(c.path.map((x) => ["lib:" + x.id, { h: 6, due: Date.now() + 1e9 }]))), "dominado");
}
// the order of what is left: easier first after misses, harder first after hits, and nothing lost on the way
{
  const list = L.byId.garfo.path, up = L.sorted(list), down = L.sorted(list, true), hard = (x) => x.level * 10 + { square: 0, stars: 1, move: 3, line: 6 }[x.kind] + (x.then || []).length;
  up.forEach((x, i) => i && assert(hard(up[i - 1]) <= hard(x) && hard(down[i - 1]) >= hard(down[i])));
  assert.deepEqual(new Set(up), new Set(list));
  for (const c of L.all) { // an explanation in the middle of a lesson never moves
    const s = c.unit.steps, at = s.findIndex((x) => !x.level);
    for (const down of [false, true]) { const r = L.reorder(s, down); assert(r.length === s.length && r.every((x, i) => at < 0 || i < at || x === s[i]), c.id); }
    const q = s.findIndex((x, i) => x.level && s.slice(i).some((y) => !y.level)), rest = q < 0 ? [] : s.slice(q), k = rest.findIndex((x) => !x.level);
    if (q >= 0) assert.deepEqual(new Set(L.reorder(rest, true).slice(0, k)), new Set(rest.slice(0, k)), c.id);
  }
}
console.log("ok: lições");
