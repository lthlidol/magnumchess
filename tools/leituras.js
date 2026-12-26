// node tools/leituras.js [stages]: prints {key: text} with everything Magno reads aloud, in the order of the course. Used by voz.py and by the tests.
// stages: how many stages of the course to include (all by default). Keys are the ones of js/screens/learn/listen.js users: "garfo-def", "aula-garfo-0"
const fs = require("fs"), read = (f) => JSON.parse(fs.readFileSync(__dirname + "/../data/library/" + f));
module.exports = function (stages = 9) {
  global.window = global.window || { MC: {} };
  const MC = window.MC, js = (f) => require(__dirname + "/../js/study/" + f);
  if (!MC.LESSONS) js("content/lessons.js");
  if (!MC.library) js("content/library.js");
  if (!MC.course) js("content/course.js");
  if (!MC.library.index) { const index = read("index.json"); MC.library.fill(index, index.modules.map((m) => read(m.file)), read("pratica.json"), read("integrados.json")); }
  if (!MC.course.list.length) MC.course.fill(read("curso.json"));
  const out = {};
  for (const c of MC.course.stages.slice(0, stages).flatMap((y) => y.courses).flatMap((x) => x.concepts)) {
    for (const k of ["def", "how", "mistakes", "why"]) out[`${c.id}-${k}`] = c[k];
    const l = c.lesson && MC.LESSONS.find((x) => x.id === c.lesson);
    if (l) l.steps.forEach((s, i) => (out[`aula-${l.id}-${i}`] = s.text));
  }
  return out;
};
if (require.main === module) console.log(JSON.stringify(module.exports(+process.argv[2] || undefined)));
