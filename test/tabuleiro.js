// node test/tabuleiro.js — the rules the board relies on, the run of puzzles, and pieces that are told apart without colour.
process.env.TZ = "America/Sao_Paulo";
const assert = require("assert"), fs = require("fs"), { Chess } = require("../vendor/chess/chess.js");
const moves = (fen, from) => new Chess(fen).moves({ square: from, verbose: true }).map((m) => m.san);

// castling: both sides, never through an attacked square, never out of check, never after the rook is gone
assert.deepEqual(moves("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "e1").filter((m) => m.startsWith("O")).sort(), ["O-O", "O-O-O"]);
assert.deepEqual(moves("4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1", "e1").filter((m) => m.startsWith("O")), ["O-O-O"]);
assert.deepEqual(moves("4k3/4r3/8/8/8/8/8/R3K2R w KQ - 0 1", "e1").filter((m) => m.startsWith("O")), []);
assert.deepEqual(moves("4k3/8/8/8/8/8/8/R3K3 w Q - 0 1", "e1").filter((m) => m.startsWith("O")), ["O-O-O"]);
// en passant: only right after the double step, and the pawn leaves the board. Undo puts everything back
{
  const g = new Chess("4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1"), before = g.fen();
  g.move("d5");
  assert(g.move({ from: "e5", to: "d6" }).flags.includes("e"));
  assert.equal(g.get("d5"), null);
  g.undo(); g.undo();
  assert.equal(g.fen(), before);
  g.move("d5"); g.move("Kd1"); g.move("Kd8");
  assert.equal(g.move({ from: "e5", to: "d6" }), null);
}
// promotion: four pieces, by step and by capture
assert.equal(moves("6k1/4P3/8/8/8/8/8/4K3 w - - 0 1", "e7").length, 4);
assert.equal(moves("3r2k1/4P3/8/8/8/8/8/4K3 w - - 0 1", "e7").length, 8);
assert.equal(new Chess("6k1/4P3/8/8/8/8/8/4K3 w - - 0 1").move({ from: "e7", to: "e8", promotion: "n" }).san, "e8=N");

// every piece of every style has its own silhouette, and in the classic one the height grows with the rank: pawn, rook, knight and bishop, queen, king
global.window = { MC: {} };
require("../js/world/sprites.js");
const S = global.window.MC.SPRITES, top = (t) => Math.min(...[...S.classico[t][0].matchAll(/M\d+ (\d+)h/g)].map((m) => +m[1]));
for (const [style, set] of Object.entries(S)) if (style !== "fichas") assert.equal(new Set([..."kqrbnp"].map((t) => set[t][0])).size, 6, style);
assert(top("p") > top("r") && top("r") > top("b") && top("b") >= top("n") && top("n") > top("q") && top("q") > top("k"));
assert(/\.pc\.b :is\(\.pc-edge, \.pc-lines\) \{ fill: var\(--pc-white\)/.test(fs.readFileSync(__dirname + "/../css/style.css", "utf8")), "a preta tem contorno claro");

// days in a row with a puzzle: yesterday still counts today, two days ago does not
const store = {};
global.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
require("../js/study/progress/profile.js");
require("../js/study/progress/events.js");
const P = global.window.MC.profile, day = (back) => new Date(Date.now() - back * 86400000).toLocaleDateString("en-CA");
assert.equal(P.puzzleRun(), 0);
P.bump("puzzlesSolved"); P.bump("puzzlesSolved");
assert.equal(P.puzzleRun(), 1);
P.set("puz", { d: day(1), n: 4 });
assert.equal(P.puzzleRun(), 4);
P.bump("puzzlesSolved");
assert.equal(P.puzzleRun(), 5);
P.set("puz", { d: day(2), n: 4 });
assert.equal(P.puzzleRun(), 0);
console.log("ok: regras, silhuetas e dias de puzzle");
