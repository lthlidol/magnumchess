// node test/caderno.js — Caderno do Magno, positions of Pensar, texts and problems of the Faculdade.
const assert = require("assert"), fs = require("fs"), { Chess } = require("../vendor/chess/chess.js");
const store = {};
Object.assign(global, { Chess, window: { MC: {} }, document: { getElementById: () => null, documentElement: { setAttribute() {} } }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } } });
for (const f of ["core/util", "study/progress/profile", "study/progress/srs", "study/progress/events", "study/coach/coach", "study/coach/tower-old", "study/coach/tower-extra", "study/coach/tower-book", "study/coach/tower", "study/coach/golpes", "study/coach/arena", "study/coach/cup", "study/coach/habit", "study/coach/notebook", "study/content/lessons", "study/progress/backup", "study/content/library", "study/content/course", "study/content/compose"]) require(`../js/${f}.js`);
const MC = window.MC, P = MC.profile, N = MC.notes, DAY = 86400000, NOW = new Date(2026, 5, 17, 12).getTime(); // a Wednesday
const uci = (g, u) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
const game = (at, tags = {}, more = {}) => ({ at, acc: 80, n: 30, ms: 1000, bad: 1, fast: 0, again: 0, flag: false, tags, phases: {}, res: 1, ...more });

// a defect is what shows up in 3 of the last 10 games, and only if it is still alive
const list = (s) => [...s].map((c, i) => game(NOW - i * DAY, c === "g" ? { garfo: 1 } : {}));
assert.deepEqual(N.defects(list("gg........")), [], "duas vezes ainda não é defeito");
assert.deepEqual(N.defects(list("g.g..g....")).map((d) => [d.tag, d.n, d.of]), [["garfo", 3, 10]]);
assert.deepEqual(N.defects(list(".....ggg..")), [], "cinco partidas limpas: não aparece mais");
assert.deepEqual(N.overcome(list(".....ggg..")), ["garfo"]);
assert.deepEqual(N.overcome(list("....gggg..")), []);
assert.deepEqual(N.defects([...Array(5)].map((_, i) => ({ at: i, n: 30 }))), [], "resumos antigos não contam");
P.set("games", list(".....ggg.."));
assert.deepEqual(N.retire(), ["garfo"]);
assert.deepEqual(N.retire(), [], "comemora uma vez só");
P.set("games", list("ggg......."));
N.retire();
assert.deepEqual(P.get().retired, {}, "voltou: sai da estante");

// week: three different trainings, kept until Sunday
const w = N.week(NOW);
assert.equal(w.length, 3); assert.equal(w[0].tag, "garfo"); assert(w[0].own);
assert.equal(new Set(w.map((x) => x.theme || x.mode)).size, 3);
P.set("games", []);
assert.deepEqual(N.week(NOW + 4 * DAY).map((x) => x.tag), w.map((x) => x.tag), "domingo ainda é a mesma semana");
N.week(NOW + 5 * DAY);
assert.equal(P.get().week.d, "2026-06-22");

// homework counts only games played after it was given
P.set("task", { tag: "garfo", at: NOW });
P.set("games", [game(NOW + 3 * DAY, { garfo: 1 }), game(NOW + 2 * DAY), game(NOW + DAY), game(NOW - DAY)]);
assert.deepEqual(N.homework().games.map((g) => g.ok), [true, true, false]);
assert.equal(N.homework().done, false);

// sessions, return, rival
assert.deepEqual([N.session(5, 3), N.session(5, 0), N.session(30, 0).length], [["rever"], ["puzzles"], 4]);
P.set("days", { "2026-06-07": true });
assert.equal(N.away(NOW), 10);
P.get().days["2026-06-17"] = true;
assert.equal(N.away(NOW), 0);
N.met("pingo", 1); N.met("pingo", 0); N.met("pingo", 0);
assert.match(N.rivalry({ id: "pingo", name: "Pingo" }), /últimas 2.*1 vitória sua, 2 derrotas/);
assert.equal(N.rivalry({ id: "outro", name: "x" }), "");

// "você de antes": a month later, once
MC.srs.addGameMistake("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", "d1d8", { at: NOW - 31 * DAY, tag: "mate", played: "g1f1", reply: "", concept: "x" });
assert.equal(N.past(NOW).list.length, 1);
assert.equal(N.past(NOW - 5 * DAY).list.length, 0);
MC.srs.record(N.past(NOW).list[0].id, true); MC.srs.past(MC.srs.mistakes()[0].id);
assert.equal(N.past(NOW).list.length, 0);

// bulletin and x-ray
P.set("games", [1, 2, 3].flatMap((i) => [game(new Date(2026, 5, i).getTime(), {}, { acc: 85 }), game(new Date(2026, 4, i).getTime(), { mate: 1 }, { acc: 70 })]));
const b = N.bulletin(new Date(NOW));
assert.equal(b.up.length, 2); assert.equal(b.down.length, 0);
assert.equal(N.bulletin(new Date(2026, 7, 1)).short, 3);
const x = N.xray(Array.from({ length: 6 }, (_, i) => game(i + 1, { indefesa: 1 }, { color: i % 2 ? "w" : "b", res: i % 2, mode: "blitz", open: "Italiana" })));
assert.deepEqual([x.n, x.w, x.l, x.colors.length, x.opens[0].n, x.share.indefesa], [6, 3, 3, 2, 6, 6]);
assert.equal(N.enrol(list("....")), null); assert.equal(N.enrol([...Array(6)].map((_, i) => game(i, { indefesa: 1 }))), 0); assert.equal(N.enrol([...Array(6)].map((_, i) => game(i))), 3);

// nothing new is lost in a backup, and nothing strange gets in
P.set("rep", { w: ["e4 e5 Nf3"], b: [] }); P.set("studies", [{ at: 1, fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", text: "nota" }]); P.set("texts", { "magna-opera": { ok: 1, n: 1, at: 5 } }); P.set("sure", { chute: { ok: 1, n: 2 } });
P.set("wants", [{ at: 1, r: MC.coach.REASONS[0].id, did: true }]); P.set("album", [{ at: 1, fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", uci: "d1d8", label: "otimo", foe: "Ana" }]);
P.set("task", { tag: "garfo", at: 1 });
const back = MC.parseBackup(MC.makeBackup());
for (const k of ["wants", "retired", "week", "task", "foes", "album", "spots", "sure", "rep", "studies", "thesis", "texts"]) assert.deepEqual(back.profile[k], P.get()[k], k);
assert.equal(back.mistakes[0].tag, "mate");
P.set("studies", [{ at: 1, fen: "lixo" }]); P.set("task", { tag: "constructor", at: 1 });
assert.deepEqual([MC.parseBackup(MC.makeBackup()).profile.studies, MC.parseBackup(MC.makeBackup()).profile.task], [[], null]);

// positions of Pensar
const pos = JSON.parse(fs.readFileSync(__dirname + "/../data/library/posicoes.json"));
for (const c of pos.calmas) {
  const legal = (u) => { const g = new Chess(c.fen); assert(uci(g, u), `${c.id}: ${u}`); };
  assert(!new Chess(c.fen).in_check(), c.id); [c.best, ...c.good, ...(c.plan || []).map((p) => p[0])].forEach(legal);
  if (c.plan) assert(c.plan.length >= 3 && new Set(c.plan.map((p) => p[1])).size === c.plan.length, c.id + ": ideias repetidas");
}
for (const e of pos.ensina) { const g = new Chess(e.fen); assert(uci(g, e.best), e.id); g.undo(); assert(uci(g, e.bad) && uci(g, e.reply) && N.KIND[e.tag], e.id); }

for (const o of MC.OPENING_IDEAS) { const g = new Chess(); assert(o.line.startsWith(o.moves) && o.line.split(" ").every((s) => g.move(s)), o.name + ": linha do repertório"); }
// Faculdade
const texts = JSON.parse(fs.readFileSync(__dirname + "/../data/college/textos.json")), classic = JSON.parse(fs.readFileSync(__dirname + "/../data/library/index.json")).games;
for (const [id, g] of Object.entries(texts.games)) { const c = new Chess(); g.moves.split(" ").forEach((s) => assert(c.move(s), `${id}: ${s}`)); }
assert.equal(new Set(texts.items.map((t) => t.id)).size, texts.items.length);
for (const t of texts.items) {
  assert(/^[a-z0-9-]+$/.test(t.id) && t.title && t.lead, t.id);
  for (const f of [t.fen, t.after]) if (f) assert(new Chess().load(f), t.id);
  const g = t.game && (texts.games[t.game] || classic[t.game]);
  if (t.game) assert(g, t.id);
  for (const a of t.ask) {
    assert(a.options.length === 3 && new Set(a.options).size === 3 && a.why, t.id);
    if (a.ply !== undefined) { const m = g.moves.split(" "), c = new Chess(); m.slice(0, a.ply).forEach((s) => c.move(s)); assert(a.options[0].includes(m[a.ply].replace("+", "")), `${t.id}: a certa é o lance da partida`); for (const o of a.options) for (const s of o.match(/\b[KQRBN]?x?[a-h][1-8]\b/g).slice(0, 1)) assert(c.moves().some((y) => y.replace(/[+#]/, "") === s), `${t.id}: ${s}`); }
  }
  assert(t.ask.length || t.sides.length === 2, t.id + ": sem pergunta");
}
for (const p of JSON.parse(fs.readFileSync(__dirname + "/../data/college/problemas.json"))) { const r = MC.compose.solve(p.fen); assert(!MC.compose.legal(p.fen) && r.mate === 2 && r.keys.join() === p.key, p.id); }
assert.equal(MC.compose.solve("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1").mate, 1);
assert(MC.compose.legal("8/8/8/8/8/8/8/K7 w - - 0 1") && MC.compose.legal("k7/1Q6/8/8/8/8/8/K7 w - - 0 1"));
console.log(`ok: caderno, ${pos.calmas.length + pos.ensina.length} posições, ${texts.items.length} textos`);
