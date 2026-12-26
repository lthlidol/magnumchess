// node tools/posicoes.js <part> <parts> <out dir> — plays games with Stockfish and keeps positions for "Pensar":
// calm ones (no blow to find), what the other side threatens, plans, and mistakes for the student to explain.
// node tools/posicoes.js juntar <out dir> — writes data/library/posicoes.json from the parts.
const fs = require("fs"), path = require("path");
const { Chess } = require("../vendor/chess/chess.js");
const OUT = path.join(__dirname, "../data/library/posicoes.json");
if (process.argv[2] === "juntar") {
  const dir = process.argv[3], all = fs.readdirSync(dir).filter((f) => /^\d+\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
  const join = (k) => { const seen = new Set(); return all.flatMap((x) => x[k]).filter((x) => { const id = x.fen.split(" ").slice(0, 2).join(" "); return !seen.has(id) && seen.add(id); }); };
  const data = { calmas: join("calmas"), ensina: join("ensina") };
  for (const k in data) data[k].forEach((x, i) => (x.id = k[0] + i));
  fs.writeFileSync(OUT, "{" + Object.entries(data).map(([k, v]) => `"${k}":[\n${v.map((x) => JSON.stringify(x)).join(",\n")}\n]`).join(",\n") + "}\n");
  console.log(Object.entries(data).map(([k, v]) => `${k}: ${v.length}`).join(", "), "ameaças:", data.calmas.filter((x) => x.threat).length, "planos:", data.calmas.filter((x) => x.plan).length);
  process.exit();
}
const [part, , dir] = process.argv.slice(2), SECONDS = 55;
global.Chess = Chess;
global.localStorage = { getItem: () => null, setItem() {} };
global.document = { getElementById: () => null };
global.window = { MC: {} };
for (const f of ["core/util", "study/coach/coach"]) require("../js/" + f + ".js");
const { MC } = window, T = MC.coach;
delete global.window; // stockfish.js would take Node for a browser
let seed = 100 + 977 * part;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)];
const tree = require("../data/openings/openings-tree.json"), sf = require("../vendor/stockfish/stockfish.js")();
let lines = {}, done = null;
sf.onmessage = (l) => {
  l = String(l);
  const m = /multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(l);
  if (m) lines[m[1]] = { cp: m[2] === "cp" ? +m[3] : m[3] > 0 ? 10000 : -10000, uci: m[4] };
  if (l.startsWith("bestmove") && done) done(Object.values(lines));
};
const ask = (fen, depth, n) => new Promise((ok) => { lines = {}; done = ok; sf.postMessage("setoption name MultiPV value " + n); sf.postMessage("position fen " + fen); sf.postMessage("go depth " + depth); });
const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
const out = { calmas: [], ensina: [] }, t0 = Date.now(), left = () => Date.now() - t0 < SECONDS * 1000;

async function look(fen) {
  const few = await ask(fen, 9, 3), quiet = few.length === 3 && few[0].cp - few[2].cp <= 40 && Math.abs(few[0].cp) <= 150;
  if (!quiet && rnd() < .75) return; // the full look is slow: most of it goes to the calm ones
  const all = await ask(fen, 9, 40), g = new Chess(fen), best = all[0];
  if (!best || all.length < 12 || g.in_check() || Math.abs(best.cp) > 250) return;
  // what the other side would do with a free move
  const f = fen.split(" "); f[1] = f[1] === "w" ? "b" : "w"; f[3] = "-";
  const free = new Chess(), swap = f.join(" ");
  if (!free.load(swap)) return;
  const [th] = await ask(swap, 9, 1), won = th && T.gain(swap, th.uci), threat = won && th.cp + best.cp >= 150 ? th.uci : "";
  const first = new Chess(fen).move(mv(best.uci)), calm = !first.captured && !/[+#]/.test(first.san) && !T.gain(fen, best.uci) && best.cp - all[2].cp <= 40 && Math.abs(best.cp) <= 150;
  if (calm) {
    const [deep] = await ask(fen, 13, 1); // the same calm when seen from further
    const dm = new Chess(fen).move(mv(deep.uci));
    if (Math.abs(deep.cp) <= 170 && !dm.captured && !/[+#]/.test(dm.san) && !T.gain(fen, deep.uci)) {
      const right = T.idea(fen, deep.uci), used = new Set([right]), wrong = [];
      for (const l of all.slice(3).filter((l) => l.uci !== deep.uci && best.cp - l.cp >= 90 && best.cp - l.cp < 900).sort(() => rnd() - .5)) { const t = T.idea(fen, l.uci); if (t && !used.has(t)) { used.add(t); wrong.push([l.uci, t]); } }
      out.calmas.push({ fen, best: deep.uci, good: all.filter((l) => best.cp - l.cp <= 40).map((l) => l.uci), threat, ...(right && wrong.length >= 2 ? { plan: [[deep.uci, right], ...wrong.slice(0, 3)] } : {}) });
    }
  }
  let kept = null; // a loose piece is the common one: the other mistakes are worth a few tries
  for (const slip of all.filter((l) => best.cp - l.cp >= 220).sort(() => rnd() - .5).slice(0, 4)) {
    const h = new Chess(fen); h.move(mv(slip.uci));
    if (h.game_over()) continue;
    const [r] = await ask(h.fen(), 8, 1), why = T.why(fen, best.uci, h.fen(), r.uci);
    if (!["mate", "indefesa", "garfo", "descoberto"].includes(why.tag)) continue;
    if (!kept || why.tag !== "indefesa") kept = { fen, bad: slip.uci, reply: r.uci, best: best.uci, tag: why.tag };
    if (kept.tag !== "indefesa") break;
  }
  if (kept) out.ensina.push(kept);
}
(async () => {
  while (left()) {
    const g = new Chess();
    for (let node = tree, n = 0; n < 10 && Object.keys(node).length; n++) { const m = pick(Object.keys(node)); g.move(m); node = node[m]; }
    for (let ply = 0; ply < 44 && left() && !g.game_over(); ply++) {
      const all = await ask(g.fen(), 6, 4), near = all.filter((l) => all[0].cp - l.cp <= 45);
      if (!near.length) break;
      g.move(mv(pick(near).uci));
      if (ply > 5 && ply % 3 === 0) await look(g.fen());
    }
  }
  fs.writeFileSync(path.join(dir, part + ".json"), JSON.stringify(out));
  console.log(part, out.calmas.length, out.ensina.length);
  process.exit();
})();
