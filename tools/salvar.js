// node tools/salvar.js <part> <parts> [first] — finds positions for "Salve a posição": the side to move is under a real threat,
// and only a few moves hold. Each part prints one JSON line per position; all of them, sorted by level, make data/puzzles/salvar.json.
const { Chess } = require("../vendor/chess/chess.js"), [part, parts, first = 0] = process.argv.slice(2).map(Number), LIMIT = Date.now() + 52000;
const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, set = require("../data/puzzles/puzzles-offline.json").filter((p) => p.rating <= 1900).filter((_, i) => i % parts === part).slice(first);
let n = first;
const balance = (g, me) => g.board().flat().reduce((t, p) => t + (p ? V[p.type] * (p.color === me ? 1 : -1) : 0), 0);
const sf = require("../vendor/stockfish/stockfish.js")();
const ask = (fen, depth, multi) => new Promise((ok) => {
  const lines = [];
  sf.onmessage = (l) => { l = String(l); const m = /multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/.exec(l); if (m) lines[m[1] - 1] = { v: m[2] === "cp" ? +m[3] : m[3] > 0 ? 9999 : -9999, pv: m[4].trim().split(" ") }; if (l.startsWith("bestmove")) ok(lines.filter(Boolean)); };
  for (const c of ["ucinewgame", "setoption name MultiPV value " + multi, "position fen " + fen, "go depth " + depth]) sf.postMessage(c);
});
(async () => {
  for (const p of set) {
    if (Date.now() > LIMIT) break;
    n++;
    const f = p.fen.split(" "); f[1] = f[1] === "w" ? "b" : "w"; f[3] = "-";
    const fen = f.join(" "), g = new Chess(), me = f[1];
    if (new Chess(p.fen).in_check() || !g.load(fen) || g.in_check()) continue;
    const start = balance(g, me);
    if (Math.abs(start) > 3) continue;
    const threat = (await ask(p.fen, 8, 1))[0];
    if (!threat || threat.v < 200) continue;
    if ((await ask(fen, 8, 1))[0].v < -150) continue; // nothing to save
    const l = await ask(fen, 12, 10);
    if (l.length < 10 || l[0].v < -70 || l[0].v > 130) continue;
    const good = l.filter((x) => x.v >= l[0].v - 70 && x.v >= -120).length;
    if (good > 4 || l[good].v > l[0].v - 130) continue;
    const h = new Chess(fen); l[0].pv.slice(0, 8).forEach((u) => h.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }));
    if (balance(h, me) < start) continue; // the best line gives something back: not for here
    console.log(JSON.stringify({ id: p.id, fen, rating: p.rating }));
  }
  console.error(n); // where the next run starts
  process.exit(0);
})();
