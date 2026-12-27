// node test/guiada.js — where the Revisão guiada stops, and how it names who is ahead.
const assert = require("assert"), fs = require("fs"), vm = require("vm");
const window = { MC: { coach: { LABELS: {} }, $() {} } };
vm.runInNewContext(fs.readFileSync(__dirname + "/../js/screens/play/guided.js", "utf8"), { window, Chess: class {} });
const { stops, edge } = window.MC.guided, m = (color, label, drop = 0) => ({ color, label, drop }), list = (...a) => [...stops(...a)];

// only the player's own moves, in the order of the game
const game = [m("w", "livro"), m("b", "capivarada", .5), m("w", "chance", .2), m("b", "bom"), m("w", "melhor"), m("b", "erro", .3), m("w", "brilhante"), m("b", "melhor"), m("w", "imprecisao", .08)];
assert.deepEqual(list(game, "w"), [3, 7, 9]);
assert.deepEqual(list(game, "b"), [2, 6]);
assert.deepEqual(list([m("w", "bom")], "w"), []);

// a long game stops at most 12 times: every serious mistake stays, the smallest slips go
const long = Array.from({ length: 80 }, (_, i) => (i % 2 ? m("b", "bom") : i < 20 ? m("w", "erro", .2) : m("w", "imprecisao", i / 1000)));
const at = list(long, "w");
assert.equal(at.length, 12);
assert.deepEqual(at.slice(0, 10), [1, 3, 5, 7, 9, 11, 13, 15, 17, 19]);
assert.deepEqual(at.slice(10), [77, 79]);

assert.deepEqual([.95, .7, .5, .3, .05].map((p) => edge(p)[0]), [2, 1, 0, -1, -2]);
assert.equal(edge(.3)[1], "Desvantagem");
console.log("ok: revisão guiada");
