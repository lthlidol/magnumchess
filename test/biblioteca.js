// node test/biblioteca.js — data/library/*.json: links, fields, legality of every position and line, then Stockfish on the answers.
// node test/biblioteca.js rapido — the same without Stockfish.
const assert = require("assert"), fs = require("fs"), { spawn } = require("child_process");
const { Chess } = require("../vendor/chess/chess.js");
const DIR = __dirname + "/../data/library/", index = JSON.parse(fs.readFileSync(DIR + "index.json"));
const all = index.modules.flatMap((m) => JSON.parse(fs.readFileSync(DIR + m.file)).map((c) => ({ ...c, module: m })));
const practice = JSON.parse(fs.readFileSync(DIR + "pratica.json"));
const integrated = JSON.parse(fs.readFileSync(DIR + "integrados.json"));
const training = JSON.parse(fs.readFileSync(DIR + "treino.json")), fixing = JSON.parse(fs.readFileSync(DIR + "fixacao.json"));
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// start = FEN, or SAN moves from the initial position ("" = initial position)
function load(start, tag) {
  const g = new Chess();
  if (start.includes("/")) {
    assert(g.load(start), `${tag}: FEN inválido ${start}`);
    const other = new Chess();
    other.load(start.replace(/ ([wb]) (\S+) \S+ /, (_, t) => ` ${t === "w" ? "b" : "w"} - - `));
    assert(!other.in_check(), tag + ": quem não joga está em xeque");
    assert.deepEqual([(start.split(" ")[0].match(/K/g) || []).length, (start.split(" ")[0].match(/k/g) || []).length], [1, 1], tag + ": reis");
  } else play(g, start.split(" ").filter(Boolean), tag);
  return g;
}
function play(g, sans, tag) {
  for (const s of sans) {
    const m = g.move(s);
    assert(m, `${tag}: ${s} ilegal em ${g.fen()}`);
    assert.equal(m.san, s, `${tag}: escreva ${m.san}, não ${s}`);
  }
}
const quick = () => {
  const ids = new Set(all.map((c) => c.id)), names = new Map(), exIds = new Set(), errs = [];
  const check = (f) => { try { f(); } catch (e) { errs.push(e.message.split("\n")[0]); } };
  global.window = { MC: {} };
  require("../js/study/content/lessons.js");
  const lessons = new Set(window.MC.LESSONS.map((l) => l.id));
  delete global.window;
  const tree = require("../data/openings/openings-tree.json"), themes = new Set(require("../data/puzzles/puzzles-offline.json").flatMap((p) => p.themes));
  check(() => assert.equal(ids.size, all.length, "id repetido"));
  for (const [id, g] of Object.entries(index.games)) check(() => { const x = load(g.moves, id); assert(x.in_checkmate(), id + ": não termina em mate"); });
  const skills = JSON.parse(fs.readFileSync(DIR + "competencies.json"));
  check(() => {
    assert.equal(skills.list.length, 15);
    for (const s of skills.list) {
      assert(s.name && s.def && s.topics.length && skills.levels[s.level - 1], s.id);
      s.concepts.forEach((id) => assert(ids.has(id), `${s.id}: conceito ${id}`));
      s.lessons.forEach((id) => assert(lessons.has(id), `${s.id}: aula ${id}`));
      s.tasks.forEach((t) => assert(index.challenges[t], `${s.id}: desafio ${t}`));
      s.goals.forEach((g) => assert(g.text && g.right > 0 && g.right <= 60 && g.days > 0 && g.level >= 1 && g.level <= 5, s.id + ": meta"));
    }
    const has = (key) => new Set(skills.list.flatMap((s) => s[key]));
    assert.deepEqual([...ids].filter((id) => !has("concepts").has(id)), [], "conceito sem competência");
    assert.deepEqual([...lessons].filter((id) => !has("lessons").has(id)), [], "aula sem competência");
  });
  const exercise = (x) => {
    assert(!exIds.has(x.id), x.id + ": repetido"); exIds.add(x.id);
    assert(index.challenges[x.task] && x.ask && x.why, x.id + ": campos");
    const g = load(x.start, x.id);
    if (x.kind === "choice") { assert(x.options.length >= 3 && new Set(x.options).size === x.options.length && x.options[x.right], x.id + ": opções"); }
    else if (x.kind === "square") { assert(x.squares.length, x.id); x.squares.forEach((s) => assert(/^[a-h][1-8]$/.test(s), x.id)); }
    else if (x.kind === "line") { assert(x.line.length > 1, x.id); play(g, x.line, x.id); }
    else {
      for (const m of x.accept) { play(g, [m], x.id); g.undo(); }
      if (x.then.length) { assert.equal(x.accept.length, 1, x.id); assert(x.then.length % 2 === 0, x.id + ": a linha termina no lance do aluno"); play(g, [x.accept[0], ...x.then], x.id); }
      const mates = load(x.start, x.id).moves().filter((m) => m.endsWith("#"));
      if (x.accept[0].endsWith("#")) assert.deepEqual([...x.accept].sort(), mates.sort(), x.id + ": falta um mate");
    }
  };
  for (const c of all) {
    check(() => {
      for (const k of ["id", "name", "intl", "sub", "type", "def", "why", "how", "mistakes"]) assert(c[k], `${c.id}: falta ${k}`);
      assert(c.module.subs[c.sub], `${c.id}: subcategoria ${c.sub}`);
      assert(c.level >= 1 && c.level <= index.levels.length, c.id + ": nível");
      assert(c.summary.length >= 3 && c.examples.length && c.exercises.length, c.id + ": resumo, exemplo ou exercício");
      for (const n of [c.name, ...c.aka].map(plain)) { assert(!names.has(n) || names.get(n) === c.id, `${c.id}: "${n}" já está em ${names.get(n)}`); names.set(n, c.id); }
      for (const r of [...c.related, ...c.requires]) assert(ids.has(r) && r !== c.id, `${c.id}: ligação ${r}`);
      if (c.lesson) assert(lessons.has(c.lesson), `${c.id}: aula ${c.lesson}`);
      if (c.theme) assert(themes.has(c.theme), `${c.id}: tema ${c.theme}`);
      if (c.opening) c.opening.split(" ").reduce((n, m) => (assert(n[m], `${c.id}: ${m} fora da árvore`), n[m]), tree);
    });
    // a prerequisite chain must end
    check(() => { const seen = new Set(); (function up(id) { assert(id !== c.id || !seen.size, c.id + ": pré-requisito circular"); if (seen.has(id)) return; seen.add(id); all.find((x) => x.id === id).requires.forEach(up); })(c.id); });
    c.examples.forEach((e, i) => check(() => {
      const tag = `${c.id} exemplo ${i + 1}`;
      assert(e.text, tag + ": sem texto");
      if (e.game) return assert(index.games[e.game] && e.ply < index.games[e.game].moves.split(" ").length, tag);
      play(load(e.start, tag), e.line, tag);
      e.marks.forEach((s) => assert(/^[a-h][1-8]$/.test(s), `${tag}: casa ${s}`));
    }));
    for (const x of c.exercises) check(() => exercise(x));
  }
  for (const x of practice) check(() => { assert(all.some((c) => c.id === x.concept), x.id + ": conceito"); assert(x.level >= 1 && x.level <= 5, x.id + ": nível"); exercise(x); });
  for (const x of training) check(() => { assert(ids.has(x.concept) && x.rule, x.id); exercise({ task: 0, ...x }); });
  for (const id of ids) check(() => { assert.equal(fixing[id].steps.length, 3, id); fixing[id].ask.forEach((x) => exercise({ ...x, kind: "choice", task: 0, start: "" })); });
  for (const g of integrated) check(() => {
    assert.equal(new Set(g.steps.map((s) => s.comp)).size, g.steps.length, g.id);
    g.steps.forEach((s) => { assert(skills.list.some((c) => c.id === s.comp), g.id); exercise({ task: 0, ...s, id: `${g.id}-${s.comp}`, start: g.start }); });
    const [see, , choose, line] = g.steps, by = (sq) => load(g.start, g.id).get(sq);
    see.squares.forEach((sq) => assert(by(sq) && by(sq).color !== load(g.start, g.id).turn(), `${g.id}: ${sq}`));
    assert.equal(choose.options[choose.right], line.accept[0], g.id);
  });
  index.challenges.forEach((n, i) => { if (!all.some((c) => c.exercises.some((x) => x.task === i))) errs.push("desafio sem exercício: " + n); });
  return errs;
};

// every position where the student has to find a move
const makeJobs = () => [...all.flatMap((c) => c.exercises), ...practice, ...integrated.flatMap((g) => g.steps.map((s) => ({ ...s, id: `${g.id}-${s.comp}`, start: g.start })))].filter((x) => x.kind === "move" && !x.rule).flatMap((x) => {
  const g = load(x.start, x.id), out = [{ tag: x.id, fen: g.fen(), ok: x.accept }];
  if (x.then.length) { g.move(x.accept[0]); for (let i = 0; i < x.then.length; i += 2) { g.move(x.then[i]); out.push({ tag: `${x.id} lance ${i / 2 + 2}`, fen: g.fen(), ok: [x.then[i + 1]] }); g.move(x.then[i + 1]); } }
  return out;
});

// an accepted move must be within 1 pawn of the best; moves just as good that are not accepted are reported
function engine(part, of) {
  const list = makeJobs().filter((_, i) => i % of === part), sf = require("../vendor/stockfish/stockfish.js")();
  let i = -1, lines, bad = 0;
  const next = () => {
    if (++i === list.length) process.exit(bad ? 1 : 0);
    lines = {};
    sf.postMessage("ucinewgame");
    sf.postMessage("position fen " + list[i].fen);
    sf.postMessage("go depth 14 movetime 2500");
  };
  sf.onmessage = (l) => {
    l = String(l);
    const m = /multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(l);
    if (m) lines[m[1]] = { cp: m[2] === "cp" ? +m[3] : m[3] > 0 ? 10000 - m[3] : -10000 - m[3], uci: m[4] };
    if (!l.startsWith("bestmove")) return;
    const s = list[i], best = lines[1].cp;
    const found = Object.values(lines).map((x) => ({ cp: x.cp, san: new Chess(s.fen).move({ from: x.uci.slice(0, 2), to: x.uci.slice(2, 4), promotion: x.uci[4] }).san }));
    for (const ok of s.ok) {
      const f = found.find((x) => x.san === ok);
      if (!f || best - f.cp > 100) { bad++; console.log(`FALHA ${s.tag}: ${ok} ${f ? f.cp : "fora do top 6"}; melhor ${found[0].san} ${best}`); }
    }
    // another mate just as short is a missing answer; close scores are only a hint for the author
    const mate = best > 9000, alt = found.filter((x) => !s.ok.includes(x.san) && best - x.cp <= (mate ? 0 : 30));
    if (alt.length) { console.log(`${mate ? "FALHA" : "aviso"} ${s.tag}: também bom ${alt.map((x) => x.san + " " + x.cp).join(", ")} (aceitos ${s.ok}, melhor ${best})`); if (mate) bad++; }
    next();
  };
  sf.postMessage("setoption name MultiPV value 6");
  next();
}

if (process.argv[2] === "motor") engine(+process.argv[3], +process.argv[4]);
else {
  const errs = quick();
  errs.forEach((e) => console.log("FALHA " + e));
  console.log(`regras: ${all.length} conceitos, ${all.flatMap((c) => c.exercises).length + practice.length} exercícios, ${errs.length} falha(s)`);
  if (errs.length) process.exitCode = 1;
  if (!errs.length && process.argv[2] !== "rapido") {
    const N = 4;
    let left = N, failed = 0;
    for (let k = 0; k < N; k++) spawn(process.execPath, [__filename, "motor", k, N], { stdio: "inherit" }).on("exit", (code) => {
      if (code) { failed = 1; process.exitCode = 1; }
      if (!--left) console.log(failed ? "motor: há falhas" : `motor ok: ${makeJobs().length} posições`);
    });
  }
}
