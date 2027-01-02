// node test/explica.js [part parts] — Magno explains every exercise, every lesson and a share of the puzzles: nothing missing, nothing given away, nothing false.
const assert = require("assert");
const { Chess } = require("../vendor/chess/chess.js");
const store = {};
Object.assign(global, { Chess, window: { MC: {} }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem() {} }, document: { getElementById: () => null, addEventListener() {}, documentElement: { setAttribute() {} } } });
for (const f of ["core/util", "study/progress/profile", "study/progress/srs", "study/progress/events", "study/coach/coach", "study/content/drills", "study/content/lessons", "study/content/narrate", "study/content/library", "study/content/explain"]) require("../js/" + f + ".js");
const { MC } = window, L = MC.library, X = MC.explain, data = (f) => require("../data/library/" + f), index = data("index.json"), set = require("../data/puzzles/puzzles-offline.json");
L.fill(index, index.modules.map((m) => data(m.file)), data("pratica.json"), data("integrados.json"), data("treino.json"), data("fixacao.json"));
let seed = 11;
const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n;
const words = (t) => t.split(/\s+/).length;
const text = (blocks) => blocks.map((b) => [b.h, ...(b.p || []), ...(b.ol || [])].join(" ")).join(" ");
const whole = (id, blocks) => {
  const t = text(blocks);
  assert(blocks.length && blocks.every((b) => b.h && ((b.p && b.p.length) || (b.ol && b.ol.length))), id + ": bloco vazio");
  assert(!/undefined|null|NaN|\[object|  |\.\.|\. \./.test(t.replace(/\.\.\./g, "")), id + ": " + t);
  return t;
};
const says = (t, san) => t.split(/[\s,.:;?!()]+/).includes(san);

const [part, parts] = [+process.argv[2] || 0, +process.argv[3] || 1], mine = (list) => list.filter((_, i) => i % parts === part); // the parts run at the same time in tools/conferir.sh
let least = 999;
function check(x, id) {
  const before = whole(id, X.before(x, true)), after = whole(id, X.after(x));
  assert(/Na sua partida/.test(after), id);
  assert(words(after) >= 25, `${id}: explicação curta: ${after}`);
  least = Math.min(least, words(after));
  // the one sentence Magno says beside the board: always there, short, and before the answer it gives nothing away
  const first = X.lead(X.before(x, true)), last = X.lead(X.after(x));
  assert(first && first.text && words(first.text) <= 45 && last && last.text, id + ": sem a frase do Magno");
  if (x.kind === "move" && !x.idea) assert(!x.accept.some((s) => says(first.text, s)), `${id}: a frase entrega a resposta`);
  if (x.kind !== "move") return;
  if (!x.idea) assert(!x.accept.some((s) => says(before, s)), `${id}: entrega a resposta`);
  const g = L.game(x.start), legal = g.moves(), fen = g.fen();
  [...x.accept.slice(0, 1), ...(x.then || [])].forEach((s) => assert(g.move(s), id));
  assert.equal(/Por que é mate/.test(after), g.in_checkmate(), id + ": mate");
  const others = legal.filter((s) => !x.accept.includes(s) && !s.endsWith("#"));
  if (others.length) {
    const bad = others[rnd(others.length)], t = whole(id, X.miss(x, fen, bad, x.accept[0]));
    assert(t.startsWith("Por que não " + bad) && words(t) >= 15, `${id}: ${t}`);
    const said = X.wrong(fen, bad, x.accept[0]), h = new Chess(fen); h.move(bad);
    if (/dá mate\.$/.test(said.why)) assert(h.moves().some((s) => s.endsWith("#")), id);
    assert(!says(said.ask, x.accept[0]), id);
  }
}
const all = [...L.exercises, ...L.integrated.flatMap((g) => g.steps)];
mine(all).forEach((x) => check(x, x.id));
for (const x of all.filter((y) => y.kind === "choice")) x.options.forEach((o, i) => { if (i !== x.right) whole(x.id, X.miss(x, L.game(x.start).fen(), o, x.options[x.right])); });
for (const x of all.filter((y) => y.kind === "square")) assert(/está/.test(text(X.miss(x, L.game(x.start).fen(), "e4", x.squares[0]))), x.id);
for (const p of mine(set.filter((_, i) => i % 25 === 0))) check(X.asExercise(p), p.id);
for (const t of Object.keys(MC.THEMES)) assert(X.TIPS[t], "tema sem conselho: " + t);

// the advice changes from one exercise to the next of the same topic
for (const c of L.all) assert(new Set(c.path.map(X.advice)).size >= 3, c.id);

// lessons: each one with something to take away, each reading step with what to look at
for (const l of MC.LESSONS) {
  assert(l.use && words(l.use) >= 15, l.id);
  for (const s of l.steps) {
    whole(l.id, X.lesson(l, s));
    if (!s.ok) { assert(words(s.see) >= 20, l.id); continue; }
    for (const san of s.ok) assert(text(X.lessonDone(l, s, { played: [san] })).includes(l.use), l.id);
    assert(!s.ok.some((m) => says(text(X.lesson(l, s)), m)), l.id + ": entrega a resposta");
  }
}

// known positions, word by word
const mated = new Chess("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"); mated.move("Rd8#");
assert.equal(X.mate(mated)[1], "O rei em g8 não tem casa: f7, g7 e h7 estão ocupadas por peças dele mesmo; a torre em d8 vigia f8 e h8.");
assert(/Qxh1\+.*Você perde 5 pontos/.test(X.wrong("r3k2r/ppp2ppp/2n2nb1/3p4/7P/1P2P3/PBPPBPq1/RN1QK2R w KQkq - 1 14", "Ba3", "Bf3").why));
assert(/afogamento/.test(X.wrong("7k/8/5K2/8/8/8/6Q1/8 w - - 0 1", "Qg6", "Qg7#").why));
assert(/Se gxf6|se gxf6/.test(text(X.after({ kind: "move", start: "r4rk1/ppq2ppp/5n2/6B1/8/2PQ4/PPB2PPP/4R1K1 w - - 0 1", accept: ["Bxf6"], then: [], comps: [] }))));

// Reflexos: the count of the exchange agrees with the rule that judged the answer
for (let i = 0; i < 300 / parts; i++) { const q = MC.drills.safety(set, () => rnd(9973) / 9973); if (q) whole(q.fen, X.safety(q)); }
console.log(`explica, parte ${part + 1} de ${parts}: ${all.length} exercícios, ${Math.ceil(set.length / 25)} puzzles e ${MC.LESSONS.length} aulas; a explicação mais curta tem ${least} palavras`);
