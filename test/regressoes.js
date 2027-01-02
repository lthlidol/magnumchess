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
for (const f of ["core/util", "core/engine", "study/progress/profile", "study/progress/srs", "study/progress/events", "study/coach/coach", "study/coach/tower-old", "study/coach/tower-extra", "study/coach/tower-book", "study/coach/tower", "study/coach/golpes", "study/coach/arena", "study/coach/cup", "study/coach/habit", "study/coach/notebook", "study/content/lessons", "study/progress/backup"]) require("../js/" + f + ".js");
const { MC } = window, P = MC.profile, S = MC.srs;

// mistakes: one record for each position, and the old ones are moved to the new id
assert.equal(new Set(S.mistakes().map((m) => m.id)).size, 2);
assert.deepEqual(S.mistakes().map((m) => Math.round(S.state(m.id).h)), [3, 3]);
const stay = S.state(S.mistakes()[1].id).due;
assert.equal(stay, 5, "quem já usava o site mantém a data da revisão");
assert.deepEqual(Object.keys(S.all()).sort()[0], "abc");
assert.equal(S.state("mis_r1bqkbnrpppp1ppp_4"), null);
const [a, b] = S.mistakes();
S.record(a.id, true);
assert.equal(Math.round(S.state(b.id).h), 3, "rever um erro não mexe no outro");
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
// Lição and Análise: promoting asks for the piece. "Subpromoção" cannot be finished with a queen, and the engine cannot be asked about f8=N
for (const f of ["learn/unit-ui", "play/analysis"]) assert(/new MC\.Board\([^;]*choosePromo: true/.test(fs.readFileSync(`${__dirname}/../js/screens/${f}.js`, "utf8")), "promoção sem escolha em " + f);
// Análise: a move made before the engine finished is never judged against an older position
{
  const els = {}, asked = [], make = () => ({ style: { setProperty() {} }, dataset: {}, value: "", checked: true, setAttribute() {}, replaceChildren() {}, appendChild() {} });
  const M = { ...MC, $: (id) => (els[id] = els[id] || make()), openingFor: () => null, sheet() {}, engine: { analyze: (fen) => new Promise((ok) => asked.push({ fen, ok })) } };
  M.Board = class { constructor(a, b, o) { M.opts = o; this.arrow = null; } render() {} setLastMove() {} setHanging() {} setArrow(u) { this.arrow = M.arrow = u; } };
  global.document.createElement = make;
  new Function("window", fs.readFileSync(__dirname + "/../js/screens/play/analysis.js", "utf8"))({ MC: M });
  const wait = () => new Promise((ok) => setImmediate(ok)), say = (i, best, cp = 20) => { const line = { multipv: 1, move: best, cp }; asked[i].ok({ bestmove: best, lines: [line], top: line }); return wait(); }, said = () => els["a-feedback"].textContent;
  M.initAnalysis();
  await say(0, "e2e4");
  M.opts.onMove("e2", "e4"); M.opts.onMove("a7", "a5"); // the second one stops the search of the first, which still answers
  await say(1, "c7c6");
  assert.equal(M.arrow, "e2e4", "seta de uma posição que já passou");
  await say(2, "d2d4");
  assert.equal(said(), "", "a5 comparado com a posição inicial");
  M.opts.onMove("f2", "f3");
  await say(3, "e7e5", 60);
  assert(said().endsWith("Melhor era d4"), said());
}
// a phone of 320 px: the five buttons of Análise and the top of the Curso fit
{
  const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
  assert(/@media \(max-width: 360px\) \{[^@]*\.ctrl \{ gap/.test(css), "botões da Análise em 320 px");
  assert(css.lastIndexOf("@media (max-width: 360px) { .trilha-top") > css.indexOf(".trilha-top { display"), "topo do Curso em 320 px"); // after the rule it changes
}
// front end: the three buttons of the top have one size, the mark of a status stays on its first line, a count never breaks in two
{
  const read = (f) => fs.readFileSync(`${__dirname}/../${f}`, "utf8"), css = read("css/style.css"), html = read("index.html");
  assert(/\.tools \.icon-btn \{ width: 48px; height: 48px; \}/.test(css) && /\.search \{[^}]*height: 48px; width: 48px/.test(read("css/motion.css")), "botões do topo de tamanhos diferentes");
  assert(!/\.board-col > \.status \{[^}]*align-items: end/.test(css), "marcador na última linha");
  assert(/summary \.note \{[^}]*white-space: nowrap/.test(css), "contagem quebrada em duas linhas");
  // on a phone the open search takes the whole bar: motion.css comes later and would win with the same weight
  assert(/\.tools \.search\.open \{ position: absolute;[^}]*width: auto/.test(css), "busca aberta cortando o botão ao lado");
  // Curso: the band of the course stays on top of the page, so the card of a stop opens below it
  assert(/\.leg \.stop-card \{[^}]*scroll-margin-top/.test(css), "título do cartão atrás da faixa da disciplina");
  // a note inside <dl> is not valid: screen readers lose the list
  for (const id of ["cm-intents", "cm-sure", "cm-retired", "ch-record"]) assert(!html.includes(`<dl class="figures" id="${id}"`), "aviso dentro de <dl>: " + id);
  // Curso: who speaks to the computer says what is written on the button
  assert(/\$\{here\}\. Você está aqui/.test(read("js/screens/learn/course-ui.js")), "Começar fora do nome do botão");
}
// a puzzle sent by a friend waits its turn without taking a mistake out of the queue, and its address is only read in Puzzles
{
  const src = fs.readFileSync(`${__dirname}/../js/screens/practice/puzzles.js`, "utf8");
  assert(/redo = sent \? null : P\.queue\.shift\(\)/.test(src) && src.includes("/^#puzzles\\/(.+)/.exec(location.hash)"), "link de puzzle");
}
// responsive: no size falls between two layouts, and Magno covers no board
{
  const read = (f) => fs.readFileSync(`${__dirname}/../${f}`, "utf8"), css = read("css/style.css"), html = read("index.html");
  assert(/\(orientation: landscape\) and \(min-width: 480px\) and \(max-height: 560px\), \(orientation: landscape\) and \(min-width: 480px\) and \(max-width: 959px\)/.test(css), "janela deitada de 480 a 959 px");
  assert(!/\(min-width: 960px\) and \(min-height: 501px\)/.test(css), "os dois desenhos valem ao mesmo tempo entre 501 e 560 px de altura");
  assert(/id="tab-relatorio">\s*<header class="intro">.*<div class="talk"><\/div>/.test(html), "Magno em cima do tabuleiro no Relatório");
  assert(/@media \(max-width: 319px\)/.test(css), "celular dobrável fechado");
}
// the rule of the score of the Torre hid every other counter: missions, achievements and items
{
  const css = fs.readFileSync(`${__dirname}/../css/style.css`, "utf8");
  assert(!/^\.count \{[^}]*display: none/m.test(css) && !/[,}]\s*\.count \{[^}]*display: none/.test(css), "contador de missões e conquistas escondido");
}
// a stuck network left the page blank: nothing of this version may wait for it (test/offline.js tries it)
{
  const read = (f) => fs.readFileSync(`${__dirname}/../${f}`, "utf8");
  assert(/hit \|\| fetch\(e\.request\)/.test(read("sw.js")), "o site espera a rede para abrir");
  assert(!/location\.(origin|host)/.test(read("js/screens/practice/puzzles.js").replace("MC.inApp ? MC.SITE : location.origin", "")), "link do aplicativo que não abre em lugar nenhum");
}
// Android: the Back button did nothing, because WebView.goBack() and the old onBackPressed were not enough
{
  const read = (f) => fs.readFileSync(`${__dirname}/../android/${f}`, "utf8"), java = read("java/io/github/lthlidol/magnumchess/MainActivity.java");
  assert(java.includes("registerOnBackInvokedCallback") && !/web\.goBack\(\)/.test(java) && read("AndroidManifest.xml").includes('enableOnBackInvokedCallback="true"'), "Voltar do Android");
}
// a PGN saved with the invisible mark of Windows was refused, and two games in a file became one
{
  const one = '[Event "a"]\r\n[White "Ana"]\r\n\r\n1. e4 e5 1-0', list = MC.splitPgn("\uFEFF" + one + "\r\n\r\n" + one.replace("Ana", "Rui"));
  assert.equal(list.length, 2);
  assert(list.every((t) => new Chess().load_pgn(t)) && list[1].includes("Rui"));
  assert.deepEqual(MC.splitPgn("1. e4 e5"), ["1. e4 e5"]);
  assert.deepEqual(MC.splitPgn("  \n"), []);
}
console.log("ok: 34 falhas corrigidas conferidas");
})().catch((e) => { console.error(e); process.exit(1); });
