// node test/licao.js — the lessons of one task per screen: size, short questions, stars that can be fetched, and a halfway lesson that keeps the place.
const assert = require("assert"), store = {};
const { Chess } = require("../vendor/chess/chess.js");
Object.assign(global, { Chess, window: { MC: {} }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] }, document: { getElementById: () => null, addEventListener() {}, documentElement: { setAttribute() {} } } });
for (const f of ["core/util", "study/progress/profile", "study/progress/srs", "study/progress/backup", "study/coach/coach", "study/content/drills", "study/content/lessons", "study/content/narrate", "study/progress/skills", "study/content/library", "study/content/explain", "study/content/course"]) require("../js/" + f + ".js");
const { MC } = window, L = MC.library, K = MC.course, data = (f) => require("../data/library/" + f), index = data("index.json"), units = data("licoes.json");
L.fill(index, index.modules.map((m) => data(m.file)), data("pratica.json"), data("integrados.json"), data("treino.json"), data("fixacao.json"), units);
K.fill(data("curso.json"));
const SHORTEST = { "torre-e1": 1, "torre-e2": 2, "torre-e3": 3, "torre-e4": 3 };
for (const id in units) {
  const u = L.byId[id].unit;
  assert(u.steps.length >= 6 && u.steps.length <= 8 && u.steps.every(Boolean), id + ": de 6 a 8 exercícios");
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
console.log("ok: lições");
