// node test/professor.js — Magno's rules: judging moves, opponents, level test, goals, Reflexos, daily habit, jazz.
// "node test/professor.js motor" also makes the opponents play each other with Stockfish.
const assert = require("assert");
const { Chess } = require("../vendor/chess/chess.js");
const store = {};
Object.assign(global, { Chess, window: { MC: {} }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = String(v)) }, document: { addEventListener() {}, documentElement: { setAttribute() {} } }, addEventListener() {} });
for (const f of ["core/util", "study/content/lessons", "study/progress/profile", "study/progress/srs", "study/progress/events", "study/coach/coach", "study/coach/tower-old", "study/coach/tower-extra", "study/coach/tower-book", "study/coach/tower", "study/coach/golpes", "study/coach/arena", "study/coach/cup", "study/coach/habit", "study/content/drills", "study/progress/backup", "world/sprites", "world/sound", "world/effects"]) require(`../js/${f}.js`);
const { MC } = window, T = MC.coach, D = MC.drills, P = MC.profile, set = require("../data/puzzles/puzzles-offline.json");
MC.library = MC.library || { exById: {} };
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// effects: which pieces move and which fall between two positions
const between = (fen, ...sans) => { const g = new Chess(fen), moves = sans.map((m) => g.move(m)); return MC.effects.plan(fen, moves, g.fen()); };
const trade = between("4k3/8/2p5/3p4/4P3/8/8/4K3 w - - 0 1", "exd5", "cxd5"); // both captured pieces fall, one after the other
assert.deepEqual(trade.map((k) => [k.color, k.sq, k.hops.length, !!k.dead]), [["b", "d5", 0, true], ["w", "d5", 1, true], ["b", "d5", 1, false]]);
assert(trade[0].dead < trade[1].dead);
assert.deepEqual(between("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "exd6").map((k) => [k.sq, !!k.dead]), [["d5", true], ["d6", false]]); // en passant
assert.deepEqual(between("4k3/8/8/8/8/8/8/R3K3 w Q - 0 1", "O-O-O").map((k) => k.type + k.sq), ["kc1", "rd1"]);
assert.equal(between("4k3/P7/8/8/8/8/8/4K3 w - - 0 1", "a8=Q")[0].type, "q");
assert.equal(MC.effects.plan(new Chess().fen(), [new Chess("4k3/8/8/8/8/8/8/R3K3 w - - 0 1").move("Ra2")], "4k3/8/8/8/8/8/R7/4K3 b - - 1 1"), null); // another position: nothing to animate

// a move is judged by the winning chance it costs, not by pawns
assert.equal(MC.classify(900, 700, false).k, "good");
assert.equal(MC.classify(100, -100, false).k, "blunder");
assert.equal(MC.classify(0, 0, true).k, "best");

// why a move was bad
assert.equal(T.why("4k3/8/8/8/8/8/4r3/4K2Q w - - 0 1", "e1e2", "4k3/8/8/8/8/8/4r3/4K2Q b - - 0 1", null).tag, "chance");
const fork = T.why("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "d5c7", "r3k3/8/8/8/8/2N5/8/4K3 b - - 0 1", null);
assert.equal(fork.concept, "garfo");
assert(/a torre e o rei|o rei e a torre/.test(fork.text), fork.text);
assert.equal(T.why("4k3/8/8/8/8/8/8/4K3 w - - 0 1", null, "r3k3/8/8/8/8/8/7P/Q3K3 b - - 0 1", "a8a1").tag, "indefesa");
const concepts = new Set(require("fs").readdirSync(__dirname + "/../data/library").filter((f) => /^\d/.test(f)).flatMap((f) => { const d = require("../data/library/" + f); return (d.concepts || d.items || d).map((c) => c.id); }));
for (const c of [...T.GOALS.map((g) => g.concept), ...["garfo", "seguranca-rei", "promocao", "peca-indefesa", "ataque-descoberto", "comparar-candidatos"]]) assert(concepts.has(c), "conceito " + c);

// a whole game: scholar's mate seen from the loser
const g = new Chess(), fens = [g.fen()];
for (const m of ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"]) { assert(g.move(m)); fens.push(g.fen()); }
const sum = T.game({ fens, ev: [20, 20, 20, 20, 20, 30, 100000, 100000], best: ["e2e4", "e7e5", "g1f3", "g8f6", "g1f3", "g7g6", "h5f7", null], verbose: g.history({ verbose: true }), human: "b" });
assert.deepEqual([sum.moves.length, sum.tags, sum.moves[2].cl.k, sum.moves[2].why.tag], [3, { mate: 1 }, "blunder", "mate"]);
const rec = { at: 9, flag: false, ...T.record(sum, 0) };
P.game(rec);
assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.games, [rec], "o resumo da partida entra no backup");
const rep = T.report([rec, rec, { at: 1, n: 5, bad: 0, phases: {} }]);
assert.deepEqual([rep.n, rep.tags[0]], [2, ["mate", 2]], "partidas antigas sem resumo ficam de fora");

// opponents: always a legal move, stronger ones choose better
const lines = [{ move: "e2e4", cp: 40 }, { move: "a2a3", cp: -20 }, { move: "g2g4", cp: -180 }];
const good = T.BOTS.map((b) => { let n = 0; for (let i = 0; i < 3000; i++) { const m = T.botMove(new Chess().fen(), lines, b, rnd); assert(new Chess().move({ from: m.slice(0, 2), to: m.slice(2, 4) }), m); if (m === "e2e4") n++; } return n; });
good.slice(1).forEach((n, i) => assert(n > good[i], "ordem dos adversários: " + good));
assert(T.botMove("7k/8/8/8/8/8/8/K6R b - - 0 1", [], T.BOTS[0], rnd));

// level test: five results move the estimate the right way and stay in range
for (const [s, ok] of [[1, (r) => r > 800], [0, (r) => r <= 100], [.5, (r) => r > 150 && r < 600]]) {
  let t = T.newTest("basico");
  for (let i = 0; i < T.GAMES; i++) { assert(!t.end); t = T.scoreTest(t, T.testBot(t), s); }
  assert(t.end && ok(t.r), `${s}: ${t.r}`);
  P.set("test", t);
  assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.test, JSON.parse(JSON.stringify(t)));
}
assert.deepEqual([T.verdict(300), T.verdict(0), T.verdict(-300)], [1, .5, 0]);

// endgame goals
const goal = (id) => T.GOALS.find((x) => x.id === id), at = (fen, ...m) => { const x = new Chess(fen); m.forEach((s) => assert(x.move(s), s)); return x; };
T.GOALS.forEach((x) => assert(new Chess().load(x.fen) && T.goalText(x), x.id));
assert.equal(T.goalResult(goal("g-dama"), at("7k/8/5K2/8/8/8/8/6Q1 w - - 0 1", "Qg7#"), "w", 1), true);
assert.equal(T.goalResult(goal("g-dama"), at("7k/8/6K1/8/8/8/5Q2/8 w - - 0 1", "Qf7"), "w", 1), false, "afogar não serve");
assert.equal(T.goalResult(goal("g-dama"), at(goal("g-dama").fen), "w", 0), null);
assert.equal(T.goalResult(goal("g-dama"), at(goal("g-dama").fen), "w", 15), false);
assert.equal(T.goalResult(goal("g-promover"), at("8/4P1k1/8/8/8/8/8/4K3 w - - 0 1", "e8=Q", "Kh6"), "w", 1), true);
assert.equal(T.goalResult(goal("g-promover"), at("8/4Pk2/8/8/8/8/8/4K3 w - - 0 1", "e8=Q+", "Kxe8"), "w", 1), false);
assert.equal(T.goalResult(goal("g-oposicao"), at(goal("g-oposicao").fen), "b", 15), true);

// minipartidas: one for each course, with a position, a goal that can be told and a topic to study
{
  const course = JSON.parse(require("fs").readFileSync(__dirname + "/../data/library/curso.json", "utf8")).stages.flatMap((s) => s.courses).map((c) => c.id);
  assert.deepEqual(T.MINIS.map((m) => m.course), course);
  T.MINIS.forEach((m) => assert(new Chess().load(m.fen) && T.goalText(m) && concepts.has(m.concept) && T.goal(m.id) === m, m.id));
  const m = T.mini("regras"), c = T.mini("principios");
  assert.equal(T.goalResult(m, at(m.fen, "Rxa7", "Ke7"), "w", 1), null, "só vale no fim dos lances");
  assert.equal(T.goalResult(m, at(m.fen, "Rxa7", "Ke7"), "w", 8), false, "um peão é pouco");
  assert.equal(T.goalResult(m, at(m.fen, "Rxa7", "Ke7", "Rxb7+", "Kf6", "Qf3+", "Kg7", "Qxf7+", "Kh8"), "w", 8), true);
  assert.equal(T.goalResult(m, at(m.fen, "Rxa7", "Ke7", "Rxb7+", "Kf6", "Qf3+", "Kg7", "Qxf7+"), "w", 8), null, "espera a resposta do adversário");
  assert.equal(T.goalResult(c, at(c.fen, "Bb5", "Nf6", "O-O", "a6"), "w", 2), true);
  assert.equal(T.goalResult(c, at(c.fen, "Bb5", "Nf6", "O-O"), "w", 2), null);
  assert.equal(T.goalResult(c, at(c.fen, "Bc4", "Nf6", "Nc3", "Nxe4", "O-O", "Nxc3"), "w", 3), null, "roque com uma peça a menos não serve");
}

// Reflexos
assert.equal(D.net("4k3/8/8/3p4/8/8/8/3QK3 w - - 0 1", "Qxd5"), 1);
assert.equal(D.net("4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1", "Qxd5"), -8);
assert.equal(D.net("4k3/8/4p3/3p4/4P3/8/8/3QK3 w - - 0 1", "exd5"), 1, "troca de peões com a dama atrás");
let last = null, safe = 0;
for (let i = 0; i < 200; i++) { const sq = D.square(last, rnd); assert(/^[a-h][1-8]$/.test(sq) && (!last || (sq[0] !== last[0] && sq[1] !== last[1]))); last = sq; }
for (let i = 0; i < 60; i++) { const q = D.safety(set, rnd); assert(q); assert.equal(q.safe, q.net >= 0); safe += q.safe; }
assert(safe > 15 && safe < 45, "respostas desequilibradas: " + safe);
const threats = D.threats(set);
assert(threats.length >= 80, threats.length + " ameaças");
threats.forEach((p) => { assert(D.isThreat(p, p.solution[0].slice(2, 4))); assert(!D.isThreat(p, p.solution[0].slice(0, 2)), p.id); });

// daily goal and missions: once a day each
for (const k in store) delete store[k];
P.reset(); P.set("hits", {}); P.set("day", null); P.set("items", 5);
let seen = [];
P.onGain = () => seen.push(...MC.habit.check());
for (let i = 0; i < 3; i++) P.study("garfo", 0, true, 10);
for (let i = 0; i < 5; i++) P.bump("puzzlesSolved");
P.bump("gamesPlayed");
P.bump("drills", 10);
assert.deepEqual(seen.sort(), ["goal", "missions"]);
P.bump("puzzlesSolved");
assert.equal(seen.length, 2);
assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.hits, P.get().hits);
P.onGain = null;
// looks: every style exists, locked ones open with study, unknown ones never come from a file
require("../js/world/sprites.js");
assert(!MC.habit.free("board", MC.LOOKS.board.find((x) => x.id === "ameixa")));
P.set("settings.pieces", "<script>");
assert.equal(MC.parseBackup(MC.makeBackup()).profile.settings.pieces, "classico");
for (const x of MC.LOOKS.pieces) if (!["neon", "ouro", "holo"].includes(x.id)) assert("kqrbnp".split("").every((t) => MC.SPRITES[x.id][t].length === 3), x.id);

// the challenge of the month: 15 days of study in one month open a board
{
  const old = P.get().days, june = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-06-${String(i + 1).padStart(2, "0")}`, true]));
  P.set("days", { ...june(14), "2026-07-01": true });
  assert.deepEqual([MC.habit.months(), MC.habit.month(new Date(2026, 5, 20)).now, MC.habit.month(new Date(2026, 6, 2)).now], [0, 14, 1]);
  P.set("days", june(15));
  assert(MC.habit.months() === 1 && MC.habit.free("board", MC.LOOKS.board.find((x) => x.id === "cobre")));
  P.set("days", old);
}

// a new look is announced once, and what was already open is never announced
assert.deepEqual(MC.habit.news(), []);
P.set("tower.tops", 1);
assert.deepEqual(MC.habit.news(), ["Ouro e vinho", "Obsidiana", "Brasas"]);
assert.deepEqual(MC.habit.news(), []);
assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.freed, P.get().freed);
P.set("tower.tops", 0);

// Magno explains: what a move is good for, and his answer to each reason
assert.equal(T.idea("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "g1f3"), "põe o cavalo em jogo");
assert(T.idea("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "g1f3").includes("ataca o peão em e5"));
assert(T.idea("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "d5c7").includes("ao mesmo tempo"));
assert(T.idea("4k3/8/8/8/3r4/2N5/8/4K3 w - - 0 1", "c3b5").includes("ataca a torre em d4"));
{
  const before = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", g = new Chess(before), mv = g.move("Qh5"), x = { before, mv, after: g.fen(), best: "g1f3", reply: "g8f6" };
  const said = T.REASONS.map((r) => T.lesson(r.id, x));
  assert.equal(new Set(said).size, 5);
  for (const t of said) assert(t.includes("Eu jogaria Nf3, porque") && t.includes("Nf6") && !/undefined|null/.test(t), t);
}

// campeonato: 5 rounds, no rival twice, points add up, the table is ordered, and a backup keeps it
{
  const C = MC.cup;
  for (let k = 0; k < 60; k++) {
    let c = C.start("blitz", 3, 300);
    const rivals = [], colors = [];
    while (!C.over(c)) { rivals.push(C.rival(c)); colors.push(C.color(c)); c = C.close(c, [0, .5, 1][k % 3]); }
    assert.equal(new Set(rivals).size, 5);
    assert.equal(c.players.reduce((t, p) => t + p.pts, 0), 20);
    assert(Math.abs(colors.filter((x) => x === "w").length - 2.5) < 1);
    const t = C.table(c);
    assert(t.every((p, i) => !i || t[i - 1].pts >= p.pts) && (k % 3 !== 2 || C.place(c) === 1));
    P.set("cup", c);
    assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.cup, c);
  }
  P.set("cup", { ...P.get().cup, mode: "constructor" });
  assert.equal(MC.parseBackup(MC.makeBackup()).profile.cup, null);
  P.set("cup", null);
  assert(C.noMate("4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1", "b") && !C.noMate("4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1", "w") && C.noMate("4k1n1/8/8/8/8/8/4Q3/4K3 w - - 0 1", "b"));
  // a whole game fits in the clock, and an opponent in trouble hurries
  for (const min of [1, 3, 10]) { let left = min * 60000; for (let i = 0; i < 60; i++) left -= C.think(left); assert(left > 0); }
  assert(C.think(2000, () => 1) <= 500);
  const talk = (o) => C.clockTalk({ ms: [2000, 30000, 4000], mins: 1, left: 0, flagged: false, res: 1, ...o });
  assert(talk({ flagged: true, res: 0 }).includes("acabou no lance 4") && talk({}).includes("aperto") && talk({ left: 50000, res: 0 }).includes("Sobrou"));
}

// jazz: the board decides the mood
const mood = (m) => MC.jazz({ phase: "meio-jogo", check: false, lead: 0, hurry: false, ...m }, 0);
assert.deepEqual([mood({}), mood({ lead: 5 }), mood({ lead: -5 }), mood({ lead: 5, check: true })].map((x) => x.kind), ["calm", "ahead", "behind", "check"]);
assert(mood({ phase: "final" }).bpm < mood({}).bpm && mood({ hurry: true }).bpm > mood({}).bpm);
// each area has its own song, and the Torre gets faster as it goes up
const songs = ["estudar", "praticar", "torre", "jogar"].map((song) => MC.jazz({ song, phase: "abertura", lead: 0, floor: 0 }, 0));
assert.equal(new Set(songs.map((s) => s.chord.join())).size, 4);
assert.equal(new Set(songs.map((s) => s.bpm)).size, 4);
assert(MC.jazz({ song: "torre", floor: 7 }, 0).bpm > songs[2].bpm);
// the hook comes and goes, stops in check, and every bar fits its 16 steps
for (const song of ["estudar", "praticar", "torre", "jogar"]) {
  const bars = Array.from({ length: 16 }, (_, i) => MC.jazz({ song, phase: "meio-jogo", lead: 0 }, i));
  assert(!bars[0].hook.length && bars[4].hook.length && !bars[12].hook.length, song);
  for (const b of bars) assert(b.bass.length === 16 && b.hook.every(([i, m]) => i >= 0 && i < 16 && m > 60 && m < 85), song);
}
assert(!MC.jazz({ song: "torre", check: true }, 4).hook.length);

// badges of the report
const lab = (fen, san, x) => { const y = new Chess(fen), mv = y.move(san); assert(mv, san); return T.label({ fen, mv, k: "best", before: .6, after: .6, second: .58, ...x }); };
const open = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3";
assert.equal(lab(open, "Bc5", {}), "melhor");
assert.equal(lab(open, "Bc5", { book: true }), "livro");
assert.equal(lab(open, "Bc5", { second: .3 }), "otimo");
assert.equal(lab(open, "Bc5", { second: .3, prev: { captured: "p", to: "c5" } }), "melhor", "retomar é óbvio");
assert.equal(lab(open, "Bc5", { k: "mistake", after: .4, gift: true }), "chance");
assert.equal(lab(open, "Bc5", { k: "blunder", after: .2 }), "capivarada");
assert.equal(lab("6k1/5ppp/8/8/8/8/5PPP/Q3R1K1 w - - 0 1", "Qa8+", {}), "melhor");
assert.equal(lab("r5k1/5ppp/8/8/8/8/5PPP/Q3R1K1 w - - 0 1", "Qxa8#", { before: .8, after: 1, second: .75 }), "melhor");
assert.equal(lab("3r2k1/5ppp/8/8/8/8/1Q3PPP/3R2K1 w - - 0 1", "Qxg7+", { after: .7 }), "brilhante");
assert.equal(lab("7k/8/8/8/8/8/6q1/7K w - - 0 1", "Kxg2", { second: null }), "bom", "lance forçado não tem mérito");
assert.equal(sum.all.length, 7);
assert.deepEqual([sum.all[6].label, sum.all[5].label, sum.both.w.count[sum.all[6].label] >= 1], [sum.all[6].label, "capivarada", true]);
assert(sum.both.w.acc > sum.both.b.acc);

// Torre with the rules of before (the new ones: test/torre.js)
const W = MC.towerOld, start = new Chess().fen();
let run = W.newRun(), f = W.fight(run);
const play = (fen, san) => { const y = new Chess(fen), mv = y.move(san); assert(mv, san); const r = W.move(run, f, fen, mv); f = r.f; return r; };
for (const m of ["e4", "d4", "Nf3"]) play(start, m);
assert.equal(W.mult(run, f), 2, "três lances firmes");
const take = play("4k3/8/8/3p4/8/8/8/3QK3 w - - 0 1", "Qxd5");
assert.deepEqual([take.gain, take.text], [20, "Peão 10, vezes 2 = 20"]);
assert.equal(play("4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1", "Qxd5").broke, true);
assert.equal(W.mult(run, f), 1, "peça solta zera");
run = { ...run, cards: ["embalo", "cavalaria"] }; f = W.fight(run);
assert.equal(play("4k3/8/8/3p4/8/4N3/8/4K3 w - - 0 1", "Nxd5").gain, 60);
const lost = W.end(W.newRun(), f, 0, 20);
assert.deepEqual([lost.run.floor, lost.run.fichas], [0, 2]);
assert.equal(W.end({ ...W.newRun(), fichas: 1 }, f, 0, 20).run, null);
assert.equal(W.end(run, f, .5, 20).run, run);
let up = W.newRun();
for (let i = 0; i < W.size(); i++) {
  assert(new Chess().load((W.rule(up) || {}).fen || start));
  const e = W.end(up, f, 1, 30, rnd);
  assert(e.score > up.score);
  if (i === W.size() - 1) { assert(e.top && !e.run); break; }
  assert(new Set(e.run.offer).size === e.run.offer.length && e.run.offer.length >= 2); // near the top few cards are left
  assert(e.run.offer.every((id) => id === "ficha" || !up.cards.includes(id)), "carta repetida");
  up = W.take(e.run, e.run.offer[0]);
}
assert.equal(W.canHelp({ ...run, cards: ["volta"], floor: 7 }, "volta"), false, "sem ajuda no chefe");
// Torre da Tática: ideas that a move creates
const idea = (fen, san) => T.motifs(fen, new Chess(fen).move(san));
assert.deepEqual(idea("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "Nc7+"), ["garfo"]);
assert.deepEqual(idea("4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1", "Bb5"), ["cravada"]);
assert.deepEqual(idea("4k3/3n4/8/8/B7/8/8/4K3 w - - 0 1", "Bb5"), [], "andar na mesma linha não crava de novo");
assert.deepEqual(idea("r7/8/8/3k4/8/8/8/4KB2 w - - 0 1", "Bg2+"), ["espeto"]);
assert.deepEqual(idea("4k3/8/8/4q3/8/4N3/8/4RK2 w - - 0 1", "Nc4"), ["descoberto"]);
assert.deepEqual(idea("6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1", "Ra8#"), ["corredor"]);
assert.deepEqual(idea("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1", "O-O"), []);
{
  const run = W.newRun("tatica"), f = W.fight(run), fen = "r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", mv = new Chess(fen).move("Nc7+");
  assert.equal(W.move(run, f, fen, mv).gain, 30, "garfo 25 + xeque 5");
  assert.equal(W.move(W.newRun(), f, fen, mv).gain, 5, "na Clássica o golpe não vale pontos");
  const bots = W.TOWERS.tatica.bots;
  assert.deepEqual(bots.map((b) => b.r), T.BOTS.map((b) => b.r));
  for (const b of bots) { assert(new Chess().load(b.rule.fen)); assert(!b.bio.toLowerCase().includes(b.rule.theme.toLowerCase().replace(/s$/, "")), b.id + ": a piada entrega o jogo"); assert(concepts.has(b.rule.concept), b.rule.concept); assert(!T.bot(b.id)); }
  const both = [...bots, ...T.BOTS]; assert.equal(new Set(both.map((b) => b.id)).size, 16); assert(both.every((b) => MC.FACES[b.id]));
  // the taste shows: with two equal moves, Tridente prefers the fork
  let n = 0; for (let i = 0; i < 500; i++) if (T.botMove(fen, [{ move: "d5f4", cp: 0 }, { move: "d5c7", cp: 0 }], { ...bots[1], casual: 0 }, rnd) === "d5c7") n++;
  assert(n > 350, "garfos: " + n);
  P.set("towers.tatica", { run: { ...run, floor: 2 }, best: 2, score: 10, tops: 0, grade: 1, medals: {} }); P.set("towerAt", "tatica");
  const back = MC.parseBackup(MC.makeBackup()).profile;
  assert.deepEqual([back.towers, back.towerAt], [P.get().towers, "tatica"]);
}
assert.equal(W.life("4k3/8/8/8/8/8/8/4K3 w - - 0 1", start, "w"), 0);
assert.deepEqual(MC.sound.syllables("Olá, rei.").list.map((s) => s.v), ["o", "a", "e"]);
console.log(`ok: ${T.BOTS.length} adversários, ${T.GOALS.length} finais, ${threats.length} ameaças`);

if (process.argv[2] === "motor") {
  delete global.window;
  const sf = require("../vendor/stockfish/stockfish.js")();
  const ask = (fen, bot) => new Promise((ok) => {
    const lines = {};
    sf.onmessage = (l) => {
      const m = /multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(String(l));
      if (m) lines[m[1]] = { move: m[4], [m[2]]: +m[3] };
      if (String(l).startsWith("bestmove")) ok(Object.values(lines));
    };
    for (const c of ["ucinewgame", "setoption name MultiPV value " + (bot.depth <= 5 ? 40 : 8), "position fen " + fen, "go depth " + bot.depth]) sf.postMessage(c);
  });
  const val = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  (async () => {
    const pairs = [[2, 0], [4, 2], [6, 4], [7, 5], [3, 1], [7, 4]], part = process.argv[3]; // "motor 0" plays only the first pair
    for (const [hi, lo] of part ? [pairs[part]] : pairs) {
      let points = 0;
      for (let n = 0; n < 4; n++) {
        const x = new Chess(), strong = n % 2 ? "b" : "w", B = part > 3 ? W.TOWERS.tatica.bots : T.BOTS; // the last two pairs are of the Torre da Tática
        for (let ply = 0; ply < 80 && !x.game_over(); ply++) {
          const bot = B[x.turn() === strong ? hi : lo], m = T.botMove(x.fen(), await ask(x.fen(), bot), bot);
          assert(x.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }), m + " " + x.fen());
        }
        const mat = x.board().flat().filter(Boolean).reduce((t, p) => t + val[p.type] * (p.color === strong ? 1 : -1), 0);
        points += x.in_checkmate() ? (x.turn() === strong ? 0 : 1) : mat > 2 ? 1 : mat < -2 ? 0 : .5;
      }
      console.log(`${part > 3 ? "Tática, " : ""}andar ${hi + 1} x andar ${lo + 1}: ${points} de 4`);
      assert(points >= 2, "o mais forte perdeu");
    }
    process.exit(0);
  })();
}
