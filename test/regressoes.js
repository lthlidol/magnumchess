// node test/regressoes.js — faults that were fixed once and must not come back.
process.env.TZ = "America/Sao_Paulo";
const assert = require("assert"), fs = require("fs"), { Chess } = require("../vendor/chess/chess.js");
const store = {}, heard = {}, seen = [], workers = [], timers = [];
Object.assign(global, {
  Chess, window: { MC: {}, addEventListener() {} }, addEventListener: (k, f) => (heard[k] = f),
  location: { href: "http://localhost/", reload() {} },
  document: { getElementById: () => null, documentElement: { setAttribute() {} }, dispatchEvent: (e) => seen.push(e.detail) },
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
  Worker: class { constructor() { this.sent = []; workers.push(this); } postMessage(m) { this.sent.push(m); } terminate() { this.dead = true; } },
});
const FEN = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", other = FEN.replace("RNBQKB1R", "RNBQK2R");
// a mistake kept with the short id of the older versions, already reviewed
store.mc_mistakes_v1 = JSON.stringify([{ id: "mis_r1bqkbnrpppp1ppp_4", fen: FEN, solution: ["f1b5"] }, { id: "mis_r1bqkbnrpppp1ppp_4", fen: other, solution: ["e1g1"] }]);
store.mc_srs_v1 = JSON.stringify({ mis_r1bqkbnrpppp1ppp_4: { box: 2, due: 5, seen: 1 }, abc: { box: 1, due: 1, seen: 1 } });
for (const f of ["core/util", "core/engine", "study/progress/profile", "study/progress/srs", "study/coach/coach", "study/coach/tower-old", "study/coach/tower", "study/coach/cup", "study/coach/habit", "study/coach/notebook", "study/content/lessons", "study/progress/backup"]) require("../js/" + f + ".js");
const { MC } = window, P = MC.profile, S = MC.srs;

// mistakes: one record for each position, and the old ones are moved to the new id
assert.equal(new Set(S.mistakes().map((m) => m.id)).size, 2);
assert.deepEqual(S.mistakes().map((m) => S.state(m.id).box), [2, 2]);
assert.deepEqual(Object.keys(S.all()).sort()[0], "abc");
assert.equal(S.state("mis_r1bqkbnrpppp1ppp_4"), null);
const [a, b] = S.mistakes();
S.record(a.id, true);
assert.equal(S.state(b.id).box, 2, "rever um erro não mexe no outro");
assert.notEqual(S.addGameMistake(FEN.replace(" w ", " b "), "d7d6").id, a.id);

// a position already overcome stays overcome after another review
S.past(a.id);
S.record(a.id, false);
assert.equal(S.state(a.id).past, true);

// another tab saved: this one takes the new numbers instead of writing its old ones
P.bump("puzzlesSolved", 2);
const theirs = JSON.parse(store.mc_profile_v1);
theirs.stats.puzzlesSolved = 9;
store.mc_profile_v1 = JSON.stringify(theirs);
heard.storage({ key: "mc_profile_v1", newValue: store.mc_profile_v1 });
P.bump("gamesPlayed");
assert.equal(JSON.parse(store.mc_profile_v1).stats.puzzlesSolved, 9);

// Pensar and Faculdade have their own counter: XP yes, Reflexos no
const xp = P.xp(), drills = P.get().stats.drills;
P.bump("think", 4);
assert.equal(P.xp(), xp + 12);
assert.equal(P.get().stats.drills, drills);

// every id of the site survives a backup
const lib = fs.readdirSync("data/library").filter((f) => /^\d-/.test(f)).flatMap((f) => { const d = JSON.parse(fs.readFileSync("data/library/" + f)); return (Array.isArray(d) ? d : d.concepts || d.modules.flatMap((m) => m.concepts)).map((c) => c.id); });
const all = [...lib, "etapa-1", "etapa-4", "cunha-e5"];
assert(lib.length > 200 && lib.includes("cunha-e5"));
for (const id of all) { P.get().library[id] = { ok: 1, n: 1, ms: 5, last: 5 }; P.get().seen[id] = true; P.get().exams[id] = { ok: 1, n: 1, pass: true, at: 5 }; }
const back = MC.parseBackup(MC.makeBackup()).profile;
for (const k of ["library", "seen", "exams", "stats"]) assert.deepEqual(back[k], P.get()[k], k);

// loose = the whole exchange wins something
const loose = (fen) => MC.hangingSquares(fen).map((h) => h.square).sort();
assert.deepEqual(loose("3rk3/8/3q4/8/3N4/4P3/8/4K3 w - - 0 1"), [], "cavalo defendido por peão, atacado por dama e torre");
assert.deepEqual(loose("3rk3/8/3q4/8/3N4/8/8/4K3 w - - 0 1"), ["d4"], "sem defesa");
assert.deepEqual(loose("4k3/8/2p5/3N4/4P3/8/8/4K3 w - - 0 1"), ["d5"], "atacado por algo mais barato");
assert.deepEqual(loose("4k3/8/8/8/8/3n4/4K3/8 w - - 0 1"), ["d3"], "o rei captura o que está sem defesa");
assert.deepEqual(loose("4k3/8/b7/8/8/3n4/4K3/8 w - - 0 1"), [], "o rei não captura o que está defendido");
assert.deepEqual(loose("3rk3/3r4/8/8/3N4/8/3R4/4K3 w - - 0 1"), ["d4"], "a segunda torre ataca por trás da primeira");

// developed pieces, not moves
const moves = (t) => { const g = new Chess(); t.split(" ").forEach((m) => assert(g.move(m), m)); return MC.openingTips(g.history({ verbose: true }), "w"); };
const dev = "Desenvolva cavalos e bispos antes de atacar.";
assert(moves("e4 e5 Nf3 Nc6 Ng5 Nf6 a3 a6").includes(dev));
assert(!moves("e4 e5 Nf3 Nc6 Bc4 Nf6 a3 a6").includes(dev));

// the lecture changes at midnight between Sunday and Monday, on the player's clock
const src = fs.readFileSync("js/screens/learn/college.js", "utf8"), weekly = eval("({" + /weekly\(items[^\n]*?\n?.*?\},(?= \/\/|\n)/s.exec(src)[0] + "})").weekly;
const items = [1, 2, 3].map((id) => ({ id, area: "magna" })), at = (...d) => weekly(items, new Date(...d).getTime()).id;
assert.equal(at(2026, 5, 15, 0, 5), at(2026, 5, 21, 23, 55), "de segunda a domingo");
assert.notEqual(at(2026, 5, 21, 23, 55), at(2026, 5, 22, 0, 5));

// an engine that does not answer: warn, and "Tentar de novo" runs the same question on a new one
(async () => {
  const real = setTimeout;
  global.setTimeout = (f) => timers.push(f); global.clearTimeout = () => {};
  const tick = () => new Promise((ok) => setImmediate(ok)), w = () => workers[workers.length - 1];
  const answer = MC.engine.analyze(FEN, { depth: 1, movetime: 900 });
  w().onerror({ preventDefault() {} });
  assert.deepEqual(seen, [true]);
  MC.engine.retry();
  assert.equal(workers.length, 2); assert(workers[0].dead);
  assert.deepEqual(seen, [true, false]);
  w().onmessage({ data: "uciok" }); await tick();
  assert(w().sent.includes("position fen " + FEN));
  assert.equal(w().sent.at(-1), "go depth 1 movetime 900", "profundidade com teto de tempo");
  timers.pop()();
  assert.equal(seen.at(-1), true, "silêncio também avisa");
  w().onmessage({ data: "info depth 1 score cp 20 pv e2e4" });
  assert.equal(seen.at(-1), false, "voltou sozinho");
  w().onmessage({ data: "bestmove e2e4" });
  assert.equal((await answer).bestmove, "e2e4");
  // broken while nobody waits: no warning, and the next question starts a new one
  const n = seen.length;
  w().onerror({ preventDefault() {} });
  assert.equal(seen.length, n);
  MC.engine.analyze(FEN, { depth: 1 });
  assert.equal(workers.length, 3);
  global.setTimeout = real;
  // Curso: the card of a stop is over the band of the next course; a screen with a board shows the solution only after a try
{
  const fs = require("fs"), css = fs.readFileSync(__dirname + "/../css/style.css", "utf8"), z = (re) => +re.exec(css)[1];
  assert(z(/\.leg:has\(\.stop-card\) \{[^}]*z-index: (\d+)/) > z(/\.leg-head \{[^}]*z-index: (\d+)/), "cartão da trilha por baixo da faixa");
}
// Lição: an exercise with stars has no line to show, so it never offers "Ver solução"
assert(/hidden = !!E\.x\.stars \|\|/.test(fs.readFileSync(__dirname + "/../js/screens/learn/library-ui.js", "utf8")), "Ver solução em exercício de estrelas");
// Magno: leaving a screen while his words are being written must not take them to the next one
assert(/enter\(screen, silent\) \{\s*if \(M\.endPen\) M\.endPen\(\)/.test(fs.readFileSync(__dirname + "/../js/world/world.js", "utf8")), "fala da tela anterior");
console.log("ok: 14 falhas corrigidas conferidas");
})().catch((e) => { console.error(e); process.exit(1); });
