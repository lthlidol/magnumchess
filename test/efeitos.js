// Efeitos da Revisão: cada marca do relatório tem o seu som, e cada som existe no sintetizador.
const fs = require("fs"), assert = require("assert");
const read = (f) => fs.readFileSync(__dirname + "/../" + f, "utf8");
const coach = read("js/study/coach/coach.js"), block = coach.slice(coach.indexOf("LABELS: {"), coach.indexOf("\n    },", coach.indexOf("LABELS: {")));
const labels = [...block.matchAll(/^\s+(\w+): \{ name:/gm)].map((m) => m[1]);
const stamp = read("js/world/effects.js"), sound = read("js/world/sound.js");
const map = Object.fromEntries([...stamp.match(/const STAMP = \{([^}]*)\}/)[1].matchAll(/(\w+): "(\w+)"/g)].map((m) => [m[1], m[2]]));
assert(labels.length >= 10, "marcas: " + labels);
for (const l of labels) assert(l === "livro" || map[l], `${l} não tem som no relatório`);
for (const name of new Set([...Object.values(map), "card", "note"])) assert(sound.includes(`    ${name}: [`), `som ${name} não existe em sound.js`);
for (const k of Object.keys(map)) assert(labels.includes(k), `${k} não é uma marca`);
assert(/ok: \[\[72, 79\]/.test(sound), "sanity");
console.log(`ok: ${labels.length} marcas, ${Object.keys(map).length} com som, sons conferidos`);
