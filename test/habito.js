// node test/habito.js — events, goal in items, habit figures, a run that ends tonight, and courses that open by mastery.
process.env.TZ = "America/Sao_Paulo";
const assert = require("assert"), { Chess } = require("../vendor/chess/chess.js"), store = {};
global.Chess = Chess;
global.document = { getElementById: () => null, documentElement: { setAttribute() {} } };
global.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
global.window = { MC: {} };
store.mc_profile_v1 = JSON.stringify({ goal: 60 });
for (const f of ["core/util", "study/progress/profile", "study/progress/srs", "study/progress/events", "study/content/course"]) require("../js/" + f);
const MC = window.MC, P = MC.profile, E = MC.events, K = MC.course, real = Date.now, at = (d, h = 12, m = 0) => (Date.now = () => new Date(2026, 5, d, h, m).getTime());

assert.deepEqual([P.get().items, P.get().goal], [30, undefined], "a meta antiga, em XP, vira itens");
// one line for each thing done; a game is worth five, a lesson nothing by itself, and one answer is never written twice
at(1);
MC.srs.record("a", true); P.bump("think");
assert.equal(E.today(), 1, "a resposta que a revisão já guardou não conta de novo");
at(1, 12, 1); P.bump("think"); MC.srs.record("b", false);
assert.equal(E.today(), 2);
at(1, 13); P.bump("gamesPlayed"); P.lessonDone();
assert.equal(E.today(), 7);
assert.deepEqual(E.reviews(0), { ok: 0, n: 0 }, "a primeira vez não é revisão");
at(2); MC.srs.record("a", true); at(2, 12, 1); MC.srs.record("b", false);
assert.deepEqual([E.reviews(0), E.today()], [{ ok: 1, n: 2 }, 2]);

// study on days 1, 2, 5 and 20, seen on day 25
P.set("days", Object.fromEntries([1, 2, 5, 20].map((d) => [`2026-06-${String(d).padStart(2, "0")}`, true])));
at(25);
assert.deepEqual(E.habit().back, { 1: { ok: 1, n: 4 }, 7: { ok: 2, n: 3 }, 30: { ok: 3, n: 3 } }, "o dia 20 ainda tem tempo para voltar em 7 dias");
assert.deepEqual([E.habit().week, E.habit().usual], [0, 1]);
at(2, 20);
assert.deepEqual([E.habit().week, E.habit().usual], [3, null], "mais de meia hora parado é outra visita");
// a damaged store is an empty one
store.mc_events_v1 = "{oi"; assert.deepEqual(E.all(), []);

// the run ends tonight: nothing today and no day off kept
const days = (...l) => P.set("days", Object.fromEntries(l.map((d) => [`2026-06-0${d}`, true])));
days(1, 2, 3); at(4); assert.equal(P.atRisk(), 3);
days(1, 2, 3, 4); assert.equal(P.atRisk(), 0, "já estudou hoje");
days(3); assert.equal(P.atRisk(), 0, "um dia só não é sequência");
days(1, 2, 3, 4, 5); at(6); assert.equal(P.atRisk(), 0, "há folga guardada");

// a course opens with the exam of the one before, or with all its topics begun and 70% right
{
  const c = (id, ...ids) => ({ id, concepts: ids.map((x) => ({ id: x })) }), [a, b, z] = (K.list = [c("um", "x", "y"), c("dois", "v"), c("tres", "w")]), begun = new Set();
  MC.library = { state: (x) => (begun.has(x.id) ? "estudando" : "novo") };
  const open = () => [a, b, z].map((x) => K.unlocked(x, {})), lib = (id, ok, n) => { begun.add(id); P.get().library[id] = { ok, n, ms: 0, last: 0 }; };
  assert.deepEqual(open(), [true, false, false]);
  lib("x", 10, 10); assert.deepEqual(open(), [true, false, false], "falta um tópico");
  lib("y", 0, 10); assert.deepEqual(open(), [true, false, false], "50% de acerto");
  lib("y", 4, 10); assert.deepEqual(open(), [true, true, false]);
  P.set("exams.dois", { ok: 9, n: 10, pass: true, at: 1 }); assert.deepEqual(open(), [true, true, true]);
  P.set("exams", {}); lib("y", 0, 10); lib("w", 1, 1); assert.deepEqual(open(), [true, false, true], "o que já foi começado não fecha");
}
Date.now = real;
console.log("ok: eventos, meta, retorno e abertura por domínio");
