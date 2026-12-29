// node tools/minipartidas.js [part parts] — Stockfish plays both sides of every minipartida and must reach its goal.
const { Chess } = require("../vendor/chess/chess.js"), sf = require("../vendor/stockfish/stockfish.js")();
const [part, of] = [+process.argv[2] || 0, +process.argv[3] || 1];
let done = null;
sf.onmessage = (l) => { const m = /^bestmove (\S+)/.exec(typeof l === "string" ? l : l.data); if (m) done(m[1]); };
const best = (fen) => new Promise((r) => { done = r; sf.postMessage("position fen " + fen); sf.postMessage("go depth 12"); });
(async () => {
  await best(new Chess().fen()); // the engine must be up before there is a window: with one it looks for a page
  Object.assign(global, { Chess, window: { MC: {} }, localStorage: { getItem: () => null, setItem() {} }, document: { addEventListener() {}, documentElement: { setAttribute() {} } }, addEventListener() {} });
  for (const f of ["core/util", "study/coach/coach"]) require(`../js/${f}.js`);
  const T = window.MC.coach;
  let bad = 0;
  for (const m of T.MINIS.filter((_, i) => i % of === part)) {
    const g = new Chess(m.fen), me = g.turn();
    let res = null, n = 0;
    while (res === null) {
      if (g.turn() === me) n++;
      const u = await best(g.fen());
      g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      res = T.goalResult(m, g, me, g.turn() === me ? n : n - 1);
    }
    if (!res) bad++;
    console.log(res ? "ok    " : "FALHOU", m.id, `${n} de ${m.n} lances`);
  }
  process.exit(bad ? 1 : 0);
})();
