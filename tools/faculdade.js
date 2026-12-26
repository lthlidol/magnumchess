// node tools/faculdade.js problemas <part> <dir>  one minute of search for mate-in-2 problems with a single key
// node tools/faculdade.js juntar <dir>            data/college/problemas.json
const fs = require("fs"), path = require("path"), { Chess } = require("../vendor/chess/chess.js");
global.Chess = Chess; global.window = { MC: {} };
require("../js/study/content/compose.js");
const MC = window.MC, OUT = path.join(__dirname, "../data/college/problemas.json"), [, , cmd, a, b] = process.argv;
if (cmd === "problemas") {
  let seed = 7919 * (+a + 1);
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), end = Date.now() + 55000, found = [];
  const SETS = ["KQN", "KQB", "KRRN", "KQR", "KRBN", "KQNP", "KRBB", "KQBN"];
  while (Date.now() < end) {
    const g = new Chess(); g.clear();
    const free = () => { let s; do s = "abcdefgh"[Math.floor(rnd() * 8)] + (1 + Math.floor(rnd() * 8)); while (g.get(s)); return s; };
    for (const t of SETS[Math.floor(rnd() * SETS.length)]) { let s = free(); while (t === "P" && /[18]/.test(s)) s = free(); g.put({ type: t.toLowerCase(), color: "w" }, s); }
    g.put({ type: "k", color: "b" }, free());
    for (let i = Math.floor(rnd() * 3); i > 0; i--) { let s = free(); while (/[18]/.test(s)) s = free(); g.put({ type: "p", color: "b" }, s); }
    const x = new Chess(); if (!x.load(g.fen())) continue;
    if (MC.compose.legal(x.fen()) || x.in_check() || x.game_over()) continue;
    const r = MC.compose.solve(x.fen(), 2);
    if (r.mate !== 2 || r.keys.length !== 1) continue;
    const m = new Chess(x.fen()).move(r.keys[0]);
    if (m.captured || /[+#]/.test(m.san) || r.replies < 2) continue; // a good key is quiet, and leaves the king a choice
    found.push({ fen: x.fen(), key: m.san, n: r.replies });
  }
  fs.writeFileSync(path.join(b, a + ".json"), JSON.stringify(found));
  console.log(a, found.length);
} else {
  const all = fs.readdirSync(a).flatMap((f) => JSON.parse(fs.readFileSync(path.join(a, f)))), by = {};
  all.sort((x, y) => y.n - x.n).forEach((p) => { const k = p.key[0] + p.fen.split(" ")[0].replace(/[^A-Z]/g, "").split("").sort().join(""); (by[k] = by[k] || []).push(p); });
  const out = []; for (let i = 0; out.length < 16 && Object.values(by).some((l) => l[i]); i++) Object.values(by).forEach((l) => l[i] && out.length < 16 && out.push(l[i])); // different pieces first
  fs.writeFileSync(OUT, JSON.stringify(out.sort((x, y) => x.n - y.n).map((p, i) => ({ id: "p" + i, ...p }))));
  console.log(all.length, "achados,", out.length, "guardados");
}
