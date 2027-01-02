#!/usr/bin/env node
// Writes what the page downloads: the files of js/ in three scripts, dist/base.js, dist/telas.js and dist/cenas.js, the small file with the positions of the day, and the version of sw.js.
// Run it after every change in the files of the site. "--conferir" only checks that they are up to date.
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
// in the order they run
const PARTS = {
  base: [
    "core/motion", "world/sprites", "core/util", "core/app", "core/engine", "core/board",
    "study/progress/profile", "study/progress/srs", "study/progress/events", "study/coach/coach", "study/coach/tower-old", "study/coach/tower-extra", "study/coach/tower-book", "study/coach/tower", "study/coach/golpes", "study/coach/arena",
    "study/coach/cup", "study/coach/habit", "study/coach/notebook", "study/coach/review-plan", "study/coach/own-book", "study/content/drills", "world/sound",
    "world/world", "world/effects", "world/scenes", "study/content/lessons", "study/progress/backup", "study/content/narrate",
    "study/content/library", "study/content/explain", "study/progress/skills", "study/content/course", "study/content/compose",
  ],
  telas: [
    "screens/practice/reflex", "screens/home/welcome", "screens/practice/daily-review", "screens/play/analysis", "screens/play/review-panels", "screens/play/review", "screens/practice/puzzles",
    "screens/play/play", "screens/play/tower", "screens/play/cup", "screens/play/report", "screens/play/guided", "screens/practice/lab",
    "screens/learn/academy", "screens/practice/think", "screens/practice/mind", "screens/practice/arena", "screens/progress/growth", "screens/progress/collection", "screens/progress/notebook-ui",
    "screens/learn/listen", "screens/learn/library-ui", "screens/progress/skills-ui", "screens/learn/course-ui", "screens/learn/scale", "screens/learn/unit-ui",
    "screens/learn/college", "screens/home/title", "screens/home/home", "core/main",
  ],
  cenas: ["world/shows"], // only when Magno puts on the first show
};
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const out = {};
for (const p in PARTS) out[`dist/${p}.js`] = PARTS[p].map((f) => read(`js/${f}.js`)).join("\n");
// the mates in 1, only with what Início needs: one a day, in this order
out["data/puzzles/do-dia.json"] = JSON.stringify(JSON.parse(read("data/puzzles/puzzles-offline.json")).filter((p) => p.themes.includes("mateIn1")).map(({ fen, solution }) => ({ fen, solution })));

// sw.js knows the fingerprint of every file, so a version is kept whole or not at all. One changed letter makes a new version
const sum = (data) => require("crypto").createHash("sha256").update(data).digest("hex").slice(0, 16), sw = read("sw.js");
const files = [...JSON.parse(/const FILES = (\[[^\]]*\])/.exec(sw)[1].replace(/,\s*\]$/, "]")).filter((f) => f !== "./"), ...Object.values(JSON.parse(read("data/magno/vozes.json")))];
const sums = JSON.stringify(Object.fromEntries(files.map((f) => [f, sum(out[f] || fs.readFileSync(path.join(root, f)))])));
out["sw.js"] = sw.replace(/^const VERSION = .*$/m, `const VERSION = "${sum(sums + sw.replace(/^const (VERSION|SUMS) = .*$/gm, ""))}";`).replace(/^const SUMS = .*$/m, () => `const SUMS = ${sums};`);

module.exports = { PARTS };
if (require.main === module) {
  fs.mkdirSync(path.join(root, "dist"), { recursive: true });
  for (const f in out) {
    const now = fs.existsSync(path.join(root, f)) ? read(f) : "";
    if (now === out[f]) continue;
    if (process.argv[2] === "--conferir") { console.error(f + ": desatualizado. Rode node tools/juntar.js"); process.exitCode = 1; } else fs.writeFileSync(path.join(root, f), out[f]);
  }
}
