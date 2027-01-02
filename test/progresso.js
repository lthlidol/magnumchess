// node test/progresso.js — offline puzzles, endgame questions, visualisation and progress rules.
const assert = require("assert");
const { Chess } = require("../vendor/chess/chess.js");
const store = {};
global.Chess = Chess;
global.document = { getElementById: () => null, documentElement: { setAttribute() {} } };
global.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
store.mc_profile_v1 = JSON.stringify({ name: "Ana", stats: { puzzlesSolved: 2 } }); // profile saved by phase 1
global.window = { MC: {} };
const SOURCES = require("fs").readdirSync(__dirname + "/../js", { recursive: true }).sort((a, b) => a.startsWith("screens") - b.startsWith("screens")); // tower.js: the rules, not the screen
for (const f of ["util", "profile", "narrate", "lessons", "think", "growth", "backup", "srs", "events", "coach", "tower-old", "tower-extra", "tower", "golpes", "arena", "cup", "habit", "notebook", "review-plan", "library", "skills", "course", "compose", "home"]) require(__dirname + "/../js/" + SOURCES.find((p) => p.endsWith(`/${f}.js`)));
const MC = window.MC, P = MC.profile;

// puzzles: replaying the solution through stepLine must finish the line
const set = require("../data/puzzles/puzzles-offline.json");
assert.equal(new Set(set.map((p) => p.id)).size, set.length, "id repetido");
for (const p of set) {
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
// colours changed: the same solution still works, and twice gives the original back
for (const p of [...set, { fen: "r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6 0 1", solution: ["e5d6"] }]) {
  const q = MC.swapColors(p), a = new Chess(p.fen), b = new Chess();
  assert(b.load(q.fen), q.fen);
  assert.deepEqual(MC.swapColors(q), p);
  p.solution.forEach((u, i) => { const mv = (g, x) => g.move({ from: x.slice(0, 2), to: x.slice(2, 4), promotion: x[4] || "q" }), m = mv(a, u), n = mv(b, q.solution[i]); assert(m && n && m.flags === n.flags && m.captured === n.captured, p.id); });
  assert.equal(a.in_checkmate(), b.in_checkmate());
}
for (const t in MC.THEMES) assert(set.filter((p) => p.themes.includes(t)).length >= 20, t + ": poucos puzzles");

// stepLine: wrong move undone, illegal is null, any mate accepted
const g = new Chess("6k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1");
assert.equal(MC.stepLine(g, ["d1d8"], 0, "d1", "d2").ok, false);
assert.equal(g.turn(), "w");
assert.equal(MC.stepLine(g, ["d1d8"], 0, "a1", "a2"), null);
assert.equal(MC.stepLine(g, ["d1d8"], 0, "e1", "e8").done, true);

// visualisation
const tree = require("../data/openings/openings-tree.json");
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
// days off: one for every 5 study days, two at most, spent by themselves on a missed day
{
  const run = (list, d) => { P.set("days", Object.fromEntries(list.map((n) => [`2026-03-${String(n).padStart(2, "0")}`, true]))); return P.chain(new Date(2026, 2, d, 10).getTime()); }, to = (n) => Array.from({ length: n }, (_, i) => i + 1);
  assert.deepEqual({ ...run(to(4), 6), offs: 0 }, { offs: 0, n: 0, off: 0, rested: false }, "sem folga, um dia sem estudo zera");
  assert.deepEqual({ ...run(to(5), 6), offs: 0 }, { offs: 0, n: 5, off: 1, rested: false }, "hoje pendente não gasta a folga");
  assert.deepEqual({ ...run(to(5), 7), offs: 0 }, { offs: 0, n: 5, off: 0, rested: true });
  assert.deepEqual({ ...run(to(5), 8), offs: 0 }, { offs: 0, n: 0, off: 0, rested: false }, "dois dias, uma folga");
  assert.deepEqual({ ...run([...to(5), 7], 7), offs: 0 }, { offs: 0, n: 6, off: 0, rested: true });
  assert.deepEqual(run([...to(5), 7], 7).offs, ["2026-03-06"], "o calendário mostra o dia de folga");
  assert.equal(run(to(20), 20).off, 2, "no máximo duas");
  assert.equal(run([], 5).n, 0);
}

P.set("lessons", { valor: true });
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
assert.deepEqual(back.srs, { a: MC.srs.upgrade({ box: 3, due: 5, seen: 2 }) });
assert.deepEqual([back.srs.a.due, Math.round(back.srs.a.h)], [5, 9], "a caixa antiga vira meia-vida, na mesma data");
// done, right at the first try, mistakes: a miss is recovered only on another day
{
  const real = Date.now, R = MC.srs, at = (d) => (Date.now = () => new Date(2026, 5, d, 12).getTime()), tally = () => Object.values(R.tally("puzzle", (id) => id !== "online"));
  store.mc_srs_v1 = JSON.stringify({ velho1: { box: 1, due: 5, seen: 3 }, velho2: { box: 3, due: 5, seen: 2 }, velho3: { box: 2, due: 5, seen: 4 } });
  at(1);
  assert.deepEqual(tally(), [3, 1, 1, 1, 1, 0], "registros antigos: só o que dá para saber");
  R.record("p", false); R.record("online", false); R.record("lib:x", false); R.record("q", true);
  assert.deepEqual(tally(), [6, 4, 2, 2, 2, 0]);
  R.record("p", true);
  assert.deepEqual(tally(), [6, 4, 2, 2, 1, 0], "acertar no mesmo dia não recupera");
  at(3);
  assert.deepEqual(R.errors([{ id: "q" }, { id: "p" }, { id: "velho1" }, { id: "nunca" }]).map((x) => x.id), ["velho1", "p"]);
  R.record("p", true);
  assert.deepEqual(tally(), [6, 4, 2, 1, 1, 1]);
  assert.deepEqual(MC.parseBackup(MC.makeBackup()).srs, R.all());
  R.record("p", false);
  assert.deepEqual(tally(), [6, 4, 2, 2, 2, 0], "errar de novo volta para a lista");
  Date.now = real;
  store.mc_srs_v1 = "{}";
}
assert.throws(() => MC.parseBackup("{}"));
assert.throws(() => MC.parseBackup("null"));
assert.throws(() => MC.parseBackup("oi"));
const evil = MC.parseBackup(JSON.stringify({ app: "magnumchess", profile: { stats: { gamesPlayed: "<img>" }, lessons: { nope: true, valor: true }, elo: { r: "9" }, diary: [{ at: 1 }, null], diag: 3 },
  srs: { x: null }, mistakes: [{ id: "m", fen: "lixo", solution: ["e2e4"] }, { id: "n", fen: new Chess().fen(), solution: ["<b>"] }] }));
// Torre in a backup: a climb is kept, and impossible values are not
P.set("tower", { run: { t: "classica", floor: 3, fichas: 2, score: 900, cards: ["olho"], offer: null }, best: 3, score: 900, tops: 0, grade: 1, medals: {} });
assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.tower, P.get().tower);
P.set("tower", { run: { floor: 99 }, best: 99, score: -1, tops: "x" });
assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.tower, { run: null, best: 5, score: 0, tops: 0, grade: 1, medals: {} });
{ // a climb with the new rules, with everything it can hold, comes back whole; nonsense in it does not
  const W = MC.tower, run = { ...W.newRun("baile", { base: 900, grade: 3, seed: "z" }), floor: 2, coins: 12, score: 1500, cards: ["cavalaria", "folego"], items: ["volta", "volta"], studies: { garfo: 2 }, marks: { n0: "dourado" }, pacts: { exposto: 2 }, pact: true, vet: 15, shop: { list: ["sino"], rolls: 1 } };
  const week = { ...W.weekRun("2026-12-21"), offer: ["olho", "balanca"] }, box = (r, more) => ({ run: r, best: 2, score: 1500, tops: 0, grade: 3, medals: { 1: "Prata" }, ...more });
  P.set("towers.baile", box(run)); P.set("towers.semana", box(week, { week: "2026-12-21", last: { week: "2026-12-14", at: "sino", score: 10, floor: 1, top: false, level: 500 } })); P.set("towerAt", "semana");
  const back = () => MC.parseBackup(MC.makeBackup()).profile;
  assert.deepEqual(back().towers, P.get().towers); assert.equal(back().towerAt, "semana");
  P.set("towers.baile", box({ ...run, cards: ["x", "sino", "sino"], coins: -4, marks: { z9: "dourado", b0: "volta" }, studies: { nada: 3 }, fichas: 50, pacts: { volta: 1 } }));
  const r = back().towers.baile.run; assert.deepEqual([r.cards, r.coins, r.marks, r.studies, r.fichas, r.pacts], [["sino"], 0, {}, {}, 3, {}]);
  P.set("towers.baile", box({ ...run, order: [0, 0, 1, 2, 3] })); assert.equal(back().towers.baile.run, null);
  // deck, contract, special cards, champion, presents, and what waits to be chosen
  const full = { ...W.newRun("sino", { base: 800, grade: 2, seed: "q", deck: "mercador", clauses: ["metas", "ajudas"] }), floor: 3, cards: ["cavalaria"], foils: { cavalaria: "prisma" }, bless: "tal", boost: { ritmo: true }, offer: ["olho", "sino"], box: [{ idea: "garfo" }, { coins: 2 }] };
  P.set("towers.sino", box(full)); assert.deepEqual(back().towers.sino, P.get().towers.sino);
  P.set("towers.sino", box({ ...full, offer: null, box: null, saints: ["tal", "morphy", "capablanca"], bless: "" })); assert.deepEqual(back().towers.sino, P.get().towers.sino);
  P.set("towers.sino", box({ ...full, deck: "ouro", clauses: ["x", "metas"], foils: { cavalaria: "x", sino: "leve" }, bless: "eu", boost: { mult: 9 }, box: [{ idea: "x" }, { coins: 900 }] }));
  const q = back().towers.sino.run; assert.deepEqual([q.deck, q.clauses, q.foils, q.bless, q.boost, q.box], ["livre", ["metas"], {}, "", {}, []]);
  // Torre do Caderno: more floors than the others, and the report that waits
  const tags = ["mate", "garfo", "indefesa", "chance", "plano", "descoberto", "promocao"], mine = { ...W.bookRun(tags, { base: 800, seed: "c" }), n: 6, floor: 6 }, climb = { began: 5, end: 9, n: 7, size: 7, top: true, floor: 7, score: 900 };
  P.set("towers.caderno", { ...box(mine), best: 7, tops: 1, climb }); P.set("towerAt", "caderno"); assert.deepEqual(back().towers.caderno, P.get().towers.caderno); assert.equal(back().towerAt, "caderno");
  for (const bad of [{ tags: ["x"] }, { floor: 7 }, { order: [0, 1, 2, 3, 4] }]) { P.set("towers.caderno", box({ ...mine, ...bad })); assert.equal(back().towers.caderno.run, null); }
  P.set("towers", { tatica: P.get().towers.tatica }); P.set("towerAt", "classica");
}
{ // the Coleção comes back whole, and invented things do not
  const col = { cards: { sino: [], cavalaria: ["prisma"] }, moves: { garfo: { n: 2, at: 1700000000000, fen: "4k3/8/8/8/8/8/8/4K3 w - - 0 1", san: "Nc7+" } }, fav: { type: "n", xp: { n: 70, p: 3 } } };
  for (const k in col) P.set(k, col[k]);
  P.set("settings.threats", true); P.set("best.horda", 4);
  const p = MC.parseBackup(MC.makeBackup()).profile;
  for (const k in col) assert.deepEqual(p[k], col[k], k);
  assert.equal(p.settings.threats, true); assert.equal(p.best.horda, 4);
  P.set("cards", { nada: [], sino: ["ouro"] }); P.set("moves", { truque: { n: 1 }, garfo: { n: "x", fen: "<b>" } }); P.set("fav", { type: "z", xp: { z: 5, n: -4 } });
  const bad = MC.parseBackup(MC.makeBackup()).profile;
  assert.deepEqual(bad.cards, { sino: [] }); assert(!bad.moves.truque); assert(!bad.moves.garfo || !/</.test(bad.moves.garfo.fen)); assert.equal(bad.fav.type, ""); assert(!bad.fav.xp.z);
}
P.reset();
// near the player's rating, in every theme
P.set("elo", { r: 800, n: 5 });
for (const t in MC.THEMES) { const near = MC.nearMe(set.filter((p) => p.themes.includes(t))); assert(near.length >= 12 && near.every((p) => p.rating < 1500), t + ": sem puzzles perto do iniciante"); }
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
const code = fs.readdirSync(root + "js", { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(root + "js/" + f, "utf8")).join("\n");
const used = [...html.matchAll(/(?:src|href)="(?!https:)([^"#]+)"/g), ...code.matchAll(/"([\w/.-]+\.(?:json|wasm))"/g)].map((m) => m[1]);
for (const m of fs.readFileSync(root + "css/tokens.css", "utf8").matchAll(/url\("\.\.\/([^"]+)"\)/g)) used.push(m[1]);
const libIndex = JSON.parse(fs.readFileSync(root + "data/library/index.json"));
used.push(...libIndex.modules.map((m) => "data/library/" + m.file)); // opened by name from the index
used.forEach((f) => assert(files.includes(f), f + " fora da lista de sw.js"));

// every tip of Magno has its recording, and no recording is left over
// lessons read aloud: what was recorded is what is written today, and moves are said in full
{
  const texts = require("../tools/leituras.js")(), recorded = JSON.parse(fs.readFileSync(root + "data/magno/aulas.json"));
  const sha = (t) => require("crypto").createHash("sha1").update(t).digest("hex").slice(0, 12);
  for (const [k, h] of Object.entries(recorded)) assert(texts[k] && sha(texts[k]) === h && fs.existsSync(`${root}assets/audio/aulas/${k}.mp3`), "gravar de novo: " + k);
  const say = (o) => JSON.parse(require("child_process").execFileSync("python3", ["-B", root + "tools/voz.py", "ler"], { input: JSON.stringify(o), encoding: "utf8" }));
  assert.deepEqual(say({ a: "Jogue Nf3 e depois exd4.", b: "Um peão a mais e a coluna c.", c: "Responda ...d5; Qh7# acaba.", d: "O curto (O-O) ou d4-d5, com e8=Q+." }),
    { a: "Jogue cavalo éfe três e depois é captura em dê quatro.", b: "Um peão a mais e a coluna cê.", c: "Responda dê cinco; dama agá sete, mate acaba.", d: "O curto ou dê quatro, dê cinco, com é oito e vira dama, xeque." });
  for (const [k, t] of Object.entries(say(texts))) assert(!/\b[a-h][1-8]\b|O-O|\.\.\.|[#+=]/.test(t), "não se lê: " + k + ": " + t);
}
const tips = Object.values(JSON.parse(fs.readFileSync(root + "data/magno/falas.json"))).flat(), takes = JSON.parse(fs.readFileSync(root + "data/magno/vozes.json"));
assert.deepEqual(Object.keys(takes).sort(), [...tips].sort(), "rode tools/voz.py");
assert.deepEqual(fs.readdirSync(root + "assets/audio/magno").map((f) => "assets/audio/magno/" + f).sort(), Object.values(takes).sort(), "gravações sobrando ou faltando");

// animation choice: kept by a backup, and anything but true/false means "follow the system"
for (const [saved, want] of [[true, true], [false, false], ["x", null], [undefined, null]]) {
  P.set("settings.motion", saved);
  assert.equal(MC.parseBackup(MC.makeBackup()).profile.settings.motion, want);
}
// backup reminder: only with progress to lose, and not again before two weeks
{
  const keep = structuredClone(P.get()), D = 86400000;
  P.reset();
  assert.equal(P.unsaved(), false);
  P.get().stats.puzzlesSolved = 30;
  assert.equal(P.unsaved(), true);
  P.set("backup", { at: Date.now(), xp: P.xp() });
  assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.backup, P.get().backup);
  P.get().stats.puzzlesSolved = 60;
  assert.equal(P.unsaved(), false);
  assert.equal(P.unsaved(Date.now() + 15 * D), true);
  Object.assign(P.get(), keep);
}
// broken or hostile backups are refused or cleaned, never half accepted
for (const t of ["", "{", "null", "[]", "5", '{"app":"magnumchess"}', '{"app":"outro","profile":{}}']) assert.throws(() => MC.parseBackup(t), undefined, t);
for (const v of [null, 5, "x", [], {}]) MC.parseBackup(JSON.stringify({ app: "magnumchess", profile: { name: v, stats: v, tower: v, towers: v, games: v, diary: v, lessons: v, cup: v, pace: v, settings: v, backup: v, elo: v, evid: v }, srs: v, mistakes: v }));
// daily position: a mate in 1, the same all day, another one tomorrow
const pool = JSON.parse(fs.readFileSync(root + "data/puzzles/do-dia.json"));
const day = (d, h) => MC.dailyPuzzle(pool, new Date(2026, 11, d, h));
assert(set.find((p) => p.fen === day(22, 0).fen).themes.includes("mateIn1"));
assert.equal(day(22, 0).fen, day(22, 23).fen);
assert.notEqual(day(22, 12).fen, day(23, 12).fen);
// a run that has just ended comes back with three lessons in one day, once a month at most
{
  const day = (n) => new Date(2026, 2, n, 10).getTime(), study = (list) => Object.fromEntries(list.map((n) => [`2026-03-${String(n).padStart(2, "0")}`, true]));
  P.set("mended", {}); P.set("lessonDay", null); P.set("days", study([1, 2, 3, 4]));
  assert.equal(P.lost(day(5)), null, "ainda não quebrou");
  assert.deepEqual(P.lost(day(7)), { n: 4, gap: ["2026-03-06", "2026-03-05"] });
  assert.equal(P.lost(day(9)), null, "quatro dias é demais");
  P.set("days", study([1, 2, 3, 4, 7]));
  assert.deepEqual([P.lessonDone(day(7)), P.lessonDone(day(7)), P.lessonDone(day(7)), P.lessonDone(day(7))], [0, 0, 5, 0]);
  assert.equal(P.streak(day(8)), 5);
  assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.mended, P.get().mended);
  P.set("lessonDay", null); P.set("days", study([1, 2, 3, 4, 7, 8, 9, 12]));
  assert.equal(P.lost(day(12)), null, "uma vez por mês");
  P.set("days", { ...study([1, 2, 3, 4, 7, 30, 31]), "2026-04-01": true, "2026-04-02": true });
  const april = (n) => new Date(2026, 3, n, 18).getTime();
  P.set("mended", { "2026-03-06": true });
  assert.equal(P.lost(april(5)), null, "29 dias depois ainda não");
  assert(P.lost(april(6)), "30 dias depois, sim");
  P.set("days", study([1, 2, 3, 4, 5, 7])); P.set("mended", {});
  assert.equal(P.lost(day(7)), null, "a folga já cobriu");
  P.set("days", {}); P.set("lessonDay", null);
}

// Biblioteca: opening is not studying, repeating at once proves nothing, mastery needs two different days
const L = MC.library;
const skillData = JSON.parse(fs.readFileSync(root + "data/library/competencies.json"));
L.fill(libIndex, libIndex.modules.map((m) => JSON.parse(fs.readFileSync(root + "data/library/" + m.file))), JSON.parse(fs.readFileSync(root + "data/library/pratica.json")), JSON.parse(fs.readFileSync(root + "data/library/integrados.json")), JSON.parse(fs.readFileSync(root + "data/library/treino.json")), JSON.parse(fs.readFileSync(root + "data/library/fixacao.json")));
MC.skills.fill(skillData);
// Curso: every concept in one course, what a topic needs is never in a later course, exams and the next step
const K = MC.course;
K.fill(JSON.parse(fs.readFileSync(root + "data/library/curso.json")));
assert.equal(K.list.length, 16);
assert.deepEqual(L.all.filter((x) => K.list.filter((y) => y.concepts.includes(x)).length !== 1).map((x) => x.id), [], "conceito fora do curso ou repetido");
const order = K.list.flatMap((x) => x.concepts);
for (const x of order) for (const r of x.requires) assert(order.indexOf(L.byId[r]) < order.indexOf(x), `${x.id} vem antes de ${r}`);
K.books.forEach((b) => b.concepts.forEach((id) => assert(L.byId[id], `${b.title}: ${id}`)));
for (const x of K.list) {
  const qs = K.exam(x);
  assert(qs.length >= 5 && qs.length <= K.questions && new Set(qs).size === qs.length && qs.every((q) => q.concept.course === x && ["move", "square"].includes(q.kind)), x.id + ": prova");
}
// the trail: every topic in one stop, in the order of the course; small stops; every lesson reached from one of them
for (const x of K.list) {
  const topics = x.stops.filter((s) => s.kind === "topicos");
  assert.deepEqual(topics.flatMap((s) => s.concepts), x.concepts, x.id + ": paradas");
  assert(topics.every((s) => s.concepts.length >= 2 && s.concepts.length <= 3 && s.concepts.every((y) => y.stop === s)), x.id + ": tamanho das paradas");
  assert.deepEqual(x.stops.slice(-2).map((s) => s.kind), ["revisao", "prova"]);
}
assert.deepEqual(MC.LESSONS.filter((l) => !K.list.some((x) => x.stops.some((s) => (s.lessons || []).includes(l.id)))).map((l) => l.id), [], "aula fora da trilha");
{
  const [a, b] = K.list[0].stops, states = () => K.list.flatMap((x) => x.stops).filter((s) => K.stopState(s) === "atual"), was = store.mc_srs_v1;
  assert.deepEqual(states(), [a]);
  a.concepts.forEach((x) => x.exercises.forEach((y) => MC.srs.record("lib:" + y.id, false)));
  assert.equal(K.stopState(a), "feita");
  assert.equal(K.gain(a).missed, a.concepts.flatMap((x) => x.exercises).filter(L.hands).length);
  assert.equal(K.stars(a), 1, "todos os tópicos começados: uma estrela");
  for (const s of K.list.flatMap((x) => x.stops)) if (s.concepts) assert(!K.gain(s).text.includes("undefined"), "tipo de conceito sem verbo");
  assert.deepEqual(states(), [b]);
  assert(K.due(K.list[0]).length && !K.due(K.list[1]).length, "erros voltam na disciplina deles");
  if (was === undefined) delete store.mc_srs_v1; else store.mc_srs_v1 = was;
}
// enough practice in every topic, and extra practice that goes well does not flood the review
for (const x of L.all) assert(x.path.length >= 4 && x.path.every(L.hands) && x.steps.length === 3 && x.path.filter((y) => y.kind === "line").length >= 0, `${x.id}: ${x.path.length} exercícios`);
{
  const x = L.byId.garfo, y = x.extra[0], was = store.mc_srs_v1;
  assert(L.record(y, true, 10).days >= 15);
  assert.equal(L.state(x), "estudando");
  L.record(x.extra[1], false, 10);
  assert(L.errors().includes(x.extra[1]));
  assert(K.exam(K.list[0]).every((q) => !q.drill) && L.pool(null, 0, []).every((q) => !q.drill), "só exercícios de uma resposta em provas e desafios");
  if (was === undefined) delete store.mc_srs_v1; else store.mc_srs_v1 = was;
  P.set("library", {}); P.set("libLog", []); P.set("evid", []);
}
// the exam of a whole stage
{
  const e = K.stages[0].exam;
  assert.equal(K.find("etapa-1"), e);
  assert.equal(K.exam(e).length, 20);
  assert.equal(K.finish(e, 15, 20), false);
  assert(!K.passed(e));
  assert.equal(K.finish(e, 16, 20), true);
  assert(K.stages[0].courses.every(K.passed) && K.next().course === K.stages[1].courses[0]);
  P.set("exams", {});
}
assert.deepEqual([K.next().course.id, K.next().c], ["regras", K.list[0].concepts[0]]);
assert.equal(K.finish(K.list[0], 6, 10), false);
assert.equal(K.next().course.id, "regras");
assert.equal(K.finish(K.list[0], 7, 10), true);
K.finish(K.list[0], 0, 10);
assert(K.passed(K.list[0]), "aprovação não se perde");
assert(K.list[0].stops.every((s) => K.stopState(s) === "feita"), "a prova fecha as paradas");
assert.equal(K.next().course.id, "rei-e-mate");
assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.exams, P.get().exams);
P.set("exams", {});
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
assert.deepEqual([kept.library, kept.libLog, kept.evid, kept.seen], [P.get().library, P.get().libLog, P.get().evid, P.get().seen]);
MC.srs.forget("lib:");
assert.equal(L.state(c), "novo");
Date.now = realNow;
assert.equal(L.search({ q: "FORK" })[0].id, "garfo");
assert.equal(L.search({ q: "xyzxyz" }).length, 0);
assert(L.search({ piece: "N", level: "2" }).every((x) => x.pieces.includes("N") && x.level === 2));
libIndex.challenges.forEach((t, i) => assert(L.pool(i, 0, set).length, t));
assert(L.pool(1, 1, set).every((x) => x.level === 1), "o filtro de nível vale para puzzles");
for (const x of L.pool(1, 0, set).filter((x) => x.puzzle).map((x) => L.fromPuzzle(x.puzzle, x.task))) assert.equal(L.game(x.start).move(x.accept[0]).san, x.accept[0]);

// ---- competencies ----
const S = MC.skills, clean = () => { P.reset(); MC.srs.forget("lib:"); };
clean();
Date.now = realNow;
const vis = S.byId.visao, tat = S.byId.tatica;
assert.equal(S.stats(vis).score, null, "sem respostas não há nota");
assert.equal(S.levelNow(), 1);
assert.deepEqual(S.recommend().map((r) => r.c.level).slice(0, 2), [1, 1], "iniciante começa pelo nível 1");
const put = (n, ok, d, from = 0) => { for (let i = from; i < from + n; i++) P.evidence({ id: "p" + d + "-" + i, ok, by: "puz", d, t: ["fork"] }); };
put(4, true, 1);
assert.equal(S.stats(tat).score, null, "4 exercícios ainda não dão nota");
put(16, true, 1, 4);
assert.equal(S.stats(tat).score, 40, "só exercício fácil não passa de 40");
assert.equal(S.stats(tat).proven, false, "um dia só não comprova");
put(1, true, 1);
assert.equal(P.get().evid.length, 20, "a mesma posição conta uma vez por dia");
put(4, true, 5);
assert.equal(S.stats(tat).score, 100);
later(8);
put(1, true, 1);
assert.equal(S.stats(tat).kept, true);
assert.equal(S.stats(tat).n, 24, "repetir não soma exercício");
assert.equal(S.stats(tat).state, "em desenvolvimento");
later(9);
put(1, true, 1, 1);
assert.equal(S.stats(tat).state, "dominada", "3 dias, 12 exercícios e retenção");
put(4, false, 5, 10);
assert.equal(S.stats(tat).wrong, 4);
assert(S.stats(tat).score < 100 && S.stats(tat).state !== "sem dados");
assert.equal(S.recommend()[0].why, "Você errou 4 das últimas 5 respostas.");
assert.equal(S.history(tat).length, 3);
assert.equal(S.stats(vis).n, 0, "garfo não mede visão de tabuleiro");
// goals: only answers after the goal was adopted, on the days asked for
clean(); Date.now = realNow;
put(8, true, 1);
later(0.001);
S.addGoal(tat, 0);
assert.equal(S.goal(P.get().goals[0]).right, 0);
later(1); put(8, true, 2);
later(2); put(1, true, 2, 8);
assert.equal(S.goals()[0].done, 0);
put(1, true, 2, 9);
assert(S.goals()[0].done > 0, "10 acertos em 2 dias");
// stages and what to study next
clean(); Date.now = realNow;
assert.deepEqual(S.stages(vis).map((s) => s.id), ["aprender", "reconhecer", "aplicar", "dominar"]);
const firstConcept = S.nextConcept(vis);
assert.equal(firstConcept.level, 1);
P.set("seen." + firstConcept.id, true);
assert.equal(S.stages(vis)[0].done, 1);
assert.notEqual(S.nextConcept(vis), firstConcept);
L.record(firstConcept.exercises[0], true, 10);
assert.equal(P.get().evid[0].id, firstConcept.exercises[0].id);
S.list.filter(S.measurable).forEach((k) => assert(S.pool(k, 0, set).length, k.id + ": sem exercícios"));
assert(S.list.every((k) => k.items.length >= 12), "competência com menos exercícios que o mínimo para comprovar");
assert(["defesa", "decisao", "calculo", "finais", "avaliacao"].every((id) => S.byId[id].items.some((x) => x.level === 5)), "falta nível 5");
// diagnostic: every block ends, difficulty follows the answers, and each measurable competency gets enough of them
for (const strong of [true, false]) {
  clean();
  const given = [];
  for (let b = 1; b <= 4; b++) for (let x; (x = S.question(given, b, set)); ) {
    assert(!given.some((e) => e.id === x.id), "pergunta repetida");
    const e = x.puzzle ? { id: x.id, ok: strong, by: "diag", d: MC.ratingLevel(x.puzzle.rating), t: x.puzzle.themes } : { id: x.id, ok: strong, by: "lib" };
    given.push({ at: Date.now(), ...e });
    P.evidence(e);
  }
  assert(given.length >= 25 && given.length <= 50, given.length + " perguntas");
  const t = S.tally(given);
  for (const k of S.list.filter(S.measurable)) assert(t[k.id].n >= Math.min(S.MIN, k.items.length), k.id);
  assert(S.ranking().length >= 12);
  assert(S.ranking().every((r) => (strong ? r.st.score > 40 : r.st.score === 0)), "nota não acompanha o resultado");
  P.set("diag", { at: 1, end: 2, answers: given });
  P.set("habits", { tempo: [0, null, 2] });
  // what the Revisão keeps goes and comes back; a mark that is not a game is left out
  const mark = { label: "a vs b", pgn: "1. e4 e5 *", whiteName: "a", blackName: "b", user: "a", mode: "blitz", src: "lichess" }, look = { at: 5, ids: [1, 2], acc: 70, bad: 1, tags: { garfo: 2 } };
  const review = { marks: [mark], seenReview: { prev: null, cur: look }, studied: { garfo: 9 }, meta: { tag: "garfo", at: 7, done: 0 }, lines: [{ rival: "Rui", name: "Siciliana", color: "b", moves: "e4 c5" }] };
  for (const [k, v] of Object.entries(review)) P.set(k, v);
  P.set("marks", [mark, { ...mark, pgn: "nada" }, { ...mark, src: "outro" }]);
  const b = MC.parseBackup(MC.makeBackup()).profile;
  assert.deepEqual([b.diag, b.habits], [P.get().diag, { tempo: [0, null, 2] }]);
  for (const [k, v] of Object.entries(review)) assert.deepEqual(b[k], v, "backup: " + k);
}
clean();
L.record(firstConcept.exercises[0], true, 10);
// games: phases, rushed mistakes, and a mistake followed by another
const rep = MC.gameReport([["abertura", 9000, false], ["abertura", 2000, true], ["meio-jogo", 8000, false], ["meio-jogo", null, true], ["final", 1000, false]].map(([phase, ms, bad]) => ({ phase, ms, bad })));
assert.deepEqual(rep, { n: 5, ms: 5000, bad: 2, fast: 1, again: 1, phases: { abertura: { n: 2, bad: 1 }, "meio-jogo": { n: 2, bad: 1 }, final: { n: 1, bad: 0 } } });
assert.equal(MC.phaseOf("4k3/8/8/8/8/8/8/4K2R w K - 0 1", 0), "final");
P.game({ at: 5, flag: true, ...rep }); P.game({ at: 5, flag: false, ...rep });
assert.deepEqual(P.get().games, [{ at: 5, flag: false, ...rep }], "analisar de novo não duplica");
assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.games, P.get().games);
MC.srs.addGameMistake("4k3/8/8/8/8/8/8/4K2R w K - 0 1", "h1h8");
assert.equal(MC.parseBackup(MC.makeBackup()).mistakes.length, 1);
MC.srs.clearMistakes();
// integrated: each step is evidence for its own competency only, and stays out of the review
clean();
const run = L.integrated[0], before = L.due().length;
run.steps.forEach((x) => L.record(x, x.comp !== "calculo", 10));
assert.deepEqual(S.list.filter((k) => S.stats(k).n).map((k) => k.id).sort(), run.steps.map((x) => x.comp).sort());
assert.equal(S.stats(S.byId.calculo).ok, 0);
assert.equal(L.due().length, before);
assert.equal(MC.parseBackup(MC.makeBackup()).profile.evid.length, run.steps.length);
P.evidence({ id: "t:x", ok: true, by: "puz", d: 2, t: ["relogio"] });
assert.equal(S.stats(S.byId.tempo).n, 1, "exercício com relógio mede tempo");
clean();
L.record(firstConcept.exercises[0], true, 10);
// profile and backup from before the competencies: Biblioteca answers become evidence
const old = JSON.parse(JSON.stringify(P.get()));
delete old.evid; delete old.seen; delete old.goals;
old.libLog = [{ at: 20, ex: "garfo-1", ok: false }, { at: 10, ex: "garfo-2", ok: true }];
const oldBack = MC.parseBackup(JSON.stringify({ app: "magnumchess", profile: old })).profile;
assert(!("evid" in oldBack));
store.mc_profile_v1 = JSON.stringify(oldBack);
delete require.cache[require.resolve("../js/study/progress/profile.js")];
require("../js/study/progress/profile.js");
assert.deepEqual(MC.profile.get().evid, [{ at: 10, id: "garfo-2", ok: true, by: "lib" }, { at: 20, id: "garfo-1", ok: false, by: "lib" }]);

// every puzzle theme is explained by the glossary
for (const t in MC.THEMES) assert(MC.GLOSSARY[MC.themeTerm(t)], t + ": sem explicação no glossário");

// replaced progress can be brought back for 7 days; what is unfinished is kept apart from the backup
{
  const now = Date.now, before = P.get().stats.puzzlesSolved;
  P.save();
  assert(MC.keepCopy());
  assert(!MC.makeBackup().includes("mc_undo"));
  P.reset();
  assert.equal(P.get().stats.puzzlesSolved, 0);
  MC.keep.set("play", { moves: ["e4"] });
  assert.deepEqual(MC.keep.get("play"), { moves: ["e4"] });
  store.mc_exam_v1 = "{damaged";
  assert.equal(MC.keep.get("exam"), null);
  const copy = store.mc_undo_v1;
  Date.now = () => now() + 8 * 86400000;
  assert.equal(MC.keep.get("undo"), null, "a cópia vence em 7 dias");
  Date.now = now;
  store.mc_undo_v1 = copy;
  assert(MC.undoCopy());
  assert.equal(JSON.parse(store.mc_profile_v1).stats.puzzlesSolved, before);
  assert.equal(MC.keep.set("play", {}), false, "depois de apagar ou desfazer, a página velha não grava mais nada");
}
console.log(`ok: ${set.length} puzzles, ${S.list.length} competências`);
