// node test/progresso.js — offline puzzles, endgame questions, visualisation and progress rules.
const assert = require("assert");
const { Chess } = require("../lib/chess.js");
const store = {};
global.Chess = Chess;
global.document = { getElementById: () => null, documentElement: { setAttribute() {} } };
global.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
store.mc_profile_v1 = JSON.stringify({ name: "Ana", stats: { puzzlesSolved: 2 } }); // profile saved by phase 1
global.window = { MC: {} };
for (const f of ["util", "profile", "lessons", "think", "growth", "backup", "srs", "library", "home"]) require(`../js/${f}.js`);
const MC = window.MC, P = MC.profile;

// puzzles: replaying the solution through stepLine must finish the line
const set = require("../puzzles-offline.json");
assert.equal(new Set(set.map((p) => p.id)).size, set.length, "id repetido");
for (const p of [...set, ...MC.ENDGAMES]) {
  const g = new Chess();
  assert(g.load(p.fen), p.id);
  let r = { idx: 0 };
  while (!r.done) {
    r = MC.stepLine(g, p.solution, r.idx, p.solution[r.idx].slice(0, 2), p.solution[r.idx].slice(2, 4));
    assert(r && r.ok, `${p.id}: solução não executa`);
  }
  const mate = /^mateIn(\d)/.exec(p.themes.find((t) => /^mateIn/.test(t)) || "");
  if (mate) { assert(g.in_checkmate(), p.id + ": não termina em mate"); assert.equal(p.solution.length, 2 * mate[1] - 1, p.id); }
}
for (const k of MC.SKILLS) {
  if (k.theme) assert(set.filter((p) => p.themes.includes(k.theme)).length >= 20, k.theme + ": poucos puzzles");
  if (k.lesson) assert(MC.LESSONS.some((l) => l.id === k.lesson), k.lesson);
  if (k.parent) assert(MC.SKILLS.some((x) => x.id === k.parent), k.parent);
}
assert.deepEqual(MC.LESSONS.filter((l) => !MC.SKILLS.some((k) => k.lesson === l.id)), [], "aula fora da árvore");

// stepLine: wrong move undone, illegal is null, any mate accepted
const g = new Chess("6k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1");
assert.equal(MC.stepLine(g, ["d1d8"], 0, "d1", "d2").ok, false);
assert.equal(g.turn(), "w");
assert.equal(MC.stepLine(g, ["d1d8"], 0, "a1", "a2"), null);
assert.equal(MC.stepLine(g, ["d1d8"], 0, "e1", "e8").done, true);

// visualisation
const tree = require("../openings-tree.json");
for (let i = 0; i < 200; i++) {
  const n = [1, 2, 3, 4, 6, 8][i % 6], q = MC.makeVision(tree, n);
  assert.equal(q.sans.length, n);
  assert.equal(new Set(q.options).size, 4);
  const legal = new Chess(q.final).moves({ verbose: true });
  const same = (o) => legal.some((m) => m.san.replace(/[+#]/, "") === o);
  assert.deepEqual(q.options.filter(same), [q.answer], "só uma opção pode ser legal");
}
assert.equal(MC.moveText("8/8/8/8/8/8/8/8 b - - 0 3", ["a6", "Nf3", "b5"]), "3… a6 4. Nf3 b5");

// progress: old profile keeps its data and gains the new fields
assert.equal(P.get().name, "Ana");
assert.equal(P.get().stats.puzzlesSolved, 2);
assert.equal(P.get().stats.calcSolved, 0);
P.rate(["mateIn1", "short"], 800, true);
assert.equal(P.get().elo.r, 830);
assert.deepEqual(P.get().themes, { mateIn1: { ok: 1, n: 1 } });
P.rate(["fork"], 830, false);
assert.equal(P.get().elo.r, 800);
assert.equal(P.level(0), 1); assert.equal(P.level(49), 1); assert.equal(P.level(50), 2); assert.equal(P.level(200), 3);

const now = new Date(2026, 2, 1, 23, 30).getTime(); // crosses a month
P.set("days", { "2026-02-27": true, "2026-02-28": true });
assert.equal(P.streak(now), 2, "hoje pendente não quebra a sequência");
P.get().days["2026-03-01"] = true;
assert.equal(P.streak(now), 3);
P.set("days", { "2026-02-27": true });
assert.equal(P.streak(now), 0);

P.set("lessons", { valor: true });
assert.equal(MC.nextSkill().id, "s-solta");
P.set("diary", [{ at: 1, text: "x" }]);
P.reset();
assert.equal(P.get().diary.length, 1, "zerar não apaga o diário");
assert.equal(P.xp(), 0);
// backup: round trip, and nothing unexpected gets in
P.set("stats", { ...P.get().stats, puzzlesSolved: 7 });
MC.parseBackup(MC.makeBackup());
store.mc_srs_v1 = JSON.stringify({ a: { box: 3, due: 5, seen: 2 } });
const back = MC.parseBackup(MC.makeBackup());
assert.deepEqual(back.profile, JSON.parse(JSON.stringify(P.get())));
assert.deepEqual(back.srs, { a: { box: 3, due: 5, seen: 2 } });
assert.throws(() => MC.parseBackup("{}"));
assert.throws(() => MC.parseBackup("null"));
assert.throws(() => MC.parseBackup("oi"));
const evil = MC.parseBackup(JSON.stringify({ app: "magnumchess", profile: { stats: { gamesPlayed: "<img>" }, lessons: { nope: true, valor: true }, elo: { r: "9" }, diary: [{ at: 1 }, null], diag: 3 },
  srs: { x: null }, mistakes: [{ id: "m", fen: "lixo", solution: ["e2e4"] }, { id: "n", fen: new Chess().fen(), solution: ["<b>"] }] }));
assert.deepEqual([evil.profile.stats.gamesPlayed, evil.profile.lessons, evil.profile.elo.r, evil.profile.diary, evil.profile.diag, evil.srs, evil.mistakes], [0, { valor: true }, 800, [], null, {}, []]);
const realSet = localStorage.setItem, saved = { ...store };
let writes = 0;
localStorage.setItem = (k, v) => { if (++writes === 2) throw new Error("quota"); store[k] = v; };
assert.equal(MC.restoreBackup(evil), false);
assert.deepEqual(store, saved, "restauração pela metade");
localStorage.setItem = realSet;

// everything the site loads must be in the offline list, and exist
const fs = require("fs"), root = __dirname + "/../";
const files = eval(/const FILES = (\[[^\]]*\])/.exec(fs.readFileSync(root + "sw.js", "utf8"))[1]);
files.filter((f) => f !== "./").forEach((f) => assert(fs.existsSync(root + f), f));
const html = fs.readFileSync(root + "index.html", "utf8");
const code = fs.readdirSync(root + "js").map((f) => fs.readFileSync(root + "js/" + f, "utf8")).join("\n");
const used = [...html.matchAll(/(?:src|href)="([^"#]+)"/g), ...code.matchAll(/"([\w/.-]+\.(?:json|wasm))"/g)].map((m) => m[1]);
for (const m of fs.readFileSync(root + "css/tokens.css", "utf8").matchAll(/url\("\.\.\/([^"]+)"\)/g)) used.push(m[1]);
const libIndex = JSON.parse(fs.readFileSync(root + "library/index.json"));
used.push(...libIndex.modules.map((m) => "library/" + m.file)); // opened by name from the index
used.forEach((f) => assert(files.includes(f), f + " fora da lista de sw.js"));

// animation choice: kept by a backup, and anything but true/false means "follow the system"
for (const [saved, want] of [[true, true], [false, false], ["x", null], [undefined, null]]) {
  P.set("settings.motion", saved);
  assert.equal(MC.parseBackup(MC.makeBackup()).profile.settings.motion, want);
}
// daily position: a mate in 1, the same all day, another one tomorrow
const day = (d, h) => MC.dailyPuzzle(set, new Date(2026, 11, d, h));
assert(day(22, 0).themes.includes("mateIn1"));
assert.equal(day(22, 0).id, day(22, 23).id);
assert.notEqual(day(22, 12).id, day(23, 12).id);
// Biblioteca: opening is not studying, repeating at once proves nothing, mastery needs two different days
const L = MC.library;
L.fill(libIndex, libIndex.modules.map((m) => JSON.parse(fs.readFileSync(root + "library/" + m.file))));
const c = L.byId.garfo, realNow = Date.now, later = (days) => { Date.now = () => realNow() + days * 86400000; };
const solve = () => c.exercises.map((x) => L.record(x, true, 1000).counted);
assert.equal(L.state(c), "novo");
assert.deepEqual(solve(), c.exercises.map(() => true));
assert.equal(L.state(c), "estudando");
assert.deepEqual(solve(), c.exercises.map(() => false));
later(1.1);
assert.equal(L.state(c), "rever");
solve();
assert.equal(L.state(c), "dominado");
later(9);
assert.equal(L.state(c), "rever", "dominado também volta para revisão");
L.record(c.exercises[0], false, 1000);
assert.deepEqual(P.get().library.garfo.n - P.get().library.garfo.ok, 1);
assert(L.due().includes(c.exercises[0]), "erro volta na hora");
assert.equal(L.suggest().c, c, "revisão vem antes de conceito novo");
const kept = MC.parseBackup(MC.makeBackup()).profile;
assert.deepEqual([kept.library, kept.libLog], [P.get().library, P.get().libLog]);
MC.srs.forget("lib:");
assert.equal(L.state(c), "novo");
Date.now = realNow;
assert.equal(L.search({ q: "FORK" })[0].id, "garfo");
assert.equal(L.search({ q: "xyzxyz" }).length, 0);
assert(L.search({ piece: "N", level: "2" }).every((x) => x.pieces.includes("N") && x.level === 2));
libIndex.challenges.forEach((t, i) => assert(L.pool(i, 0, set).length, t));
for (const x of L.pool(1, 0, set).filter((x) => x.puzzle)) assert.equal(L.game(x.start).move(x.accept[0]).san, x.accept[0]);

console.log(`ok: ${set.length} puzzles, ${MC.SKILLS.length} habilidades`);
