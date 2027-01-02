"use strict";
// The machine that follows the player, and the opponents of the Torre kept inside the Torre.
const assert = require("node:assert/strict"), fs = require("node:fs"), store = {};
global.window = global; global.document = { getElementById: () => null, documentElement: { setAttribute() {} } };
global.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
global.Chess = require("../vendor/chess/chess.js").Chess;
for (const f of ["core/util", "study/progress/profile", "study/progress/srs", "study/progress/events", "study/coach/coach", "study/coach/tower-old", "study/coach/tower-extra", "study/coach/tower-book", "study/coach/tower", "study/coach/golpes", "study/coach/arena", "study/coach/cup", "study/coach/habit", "study/coach/notebook", "study/content/lessons", "study/progress/backup"]) require("../js/" + f + ".js");
const { MC } = global, T = MC.coach, P = MC.profile, C = MC.cup;

// any level gives a complete opponent, and a higher level never plays worse
let last = null;
for (let r = 50; r <= 2000; r += 25) {
  const m = T.machine(r);
  assert(m.r >= 50 && m.r <= 2000 && m.casual >= 0 && m.temp > 0 && Number.isInteger(m.depth), JSON.stringify(m));
  if (last) assert(m.casual <= last.casual && m.temp <= last.temp && m.depth >= last.depth, `nível ${r}`);
  last = m;
}
assert.deepEqual([T.machine(-9).r, T.machine(9999).r], [50, 2000]);

// it goes up with a win, down with a defeat, stays with a draw or a win with help
const p = { intro: { exp: "casual" }, test: null, machine: null };
assert.equal(T.level(p), 600);
assert.deepEqual([T.adapt(p, 1, false).r, T.adapt(p, 0, false).r, T.adapt(p, .5, false).r, T.adapt(p, 1, true).r], [700, 500, 600, 600]);
assert.equal(T.adapt({ ...p, machine: { r: 900, n: 20 } }, 1, false).r, 930);
assert.equal(T.level({ ...p, test: { r: 820 } }), 820);

// the campeonato is played by seven machines around the player, and none of them is an opponent of the Torre
for (const r of [50, 700, 2000]) {
  const c = C.start("blitz", 3, r), foes = c.players.filter((x) => x.id !== C.YOU);
  assert(foes.length === 7 && foes.every((x) => !T.bot(x.id) && x.r >= 50 && x.r <= 2000));
  assert.match(C.bot(c, foes[0].id).name, /^Máquina \d$/);
}
// the level survives the backup
P.set("machine", { r: 740, n: 6 });
assert.deepEqual(MC.parseBackup(MC.makeBackup()).profile.machine, { r: 740, n: 6 });

// the names of the Torre appear in no other screen
const play = fs.readFileSync(__dirname + "/../js/screens/play/play.js", "utf8"), cup = fs.readFileSync(__dirname + "/../js/screens/play/cup.js", "utf8") + fs.readFileSync(__dirname + "/../js/study/coach/cup.js", "utf8");
assert(!/coach\.BOTS|coach\.bot\(/.test(play + cup), "adversário da Torre fora da Torre");
console.log("ok: máquina de 50 a 2000, campeonato e backup");
