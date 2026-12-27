// node test/cenas.js — when each show of Magno plays, and when it must not.
const assert = require("assert"), fs = require("fs"), vm = require("vm");
const read = (f) => fs.readFileSync(__dirname + "/../" + f, "utf8");

const heard = {}, node = () => ({ remove() {}, append() {} });
const profile = { settings: { mentor: true }, shows: {} };
let motion = true, day = "2027-01-01", ends = [], played = [];
const window = {
  MC: {
    motion: { on: () => motion }, sound: { hush() {}, duck() {}, fx() {} }, effects: { after: (fn) => fn() },
    profile: { get: () => profile, day: () => day, set: (k, v) => { profile.shows[k.split(".")[1]] = v; } },
    playScene(name, done) { played.push(name); const end = () => done(); ends.push(end); return end; },
  },
};
const document = { hidden: false, addEventListener() {}, getElementById: node, createElement: node, head: { append: (s) => s.onload() } };
vm.runInNewContext(read("js/world/scenes.js"), { window, document, addEventListener: (e, fn) => { heard[e] = fn; }, setInterval() {}, Date, Promise, Set, Error });
const S = window.MC.scenes, tick = () => new Promise((r) => setImmediate(r));
const end = () => { ends.splice(0).forEach((f) => f()); };
const took = async () => { await tick(); const p = played; played = []; end(); return p.join(); };

(async () => {
  // one at a time, and what waits comes after it
  let told = 0;
  assert(S.play("toc") && !S.play("mate"));
  S.then(() => told++);
  await tick();
  assert.equal(told, 0);
  assert.equal(await took(), "toc");
  assert.equal(told, 1);
  S.then(() => told++);
  assert.equal(told, 2, "sem cena, na hora");

  // another screen drops the show and what waited for it, even before the file arrives
  S.play("toc"); S.then(() => told++); S.stop();
  await tick();
  assert(!S.busy() && told === 2 && !played.length);

  // once a day, once a visit
  assert(S.daily("entrada")); await took();
  assert(!S.daily("entrada")); day = "2027-01-02"; assert(S.daily("entrada")); await took();
  assert(S.once("desce")); await took(); assert(!S.once("desce"));

  // three right in a row, then every ten; a mistake starts again; never against the clock
  const row = async (n, ok = true) => { const p = []; for (let i = 0; i < n; i++) { S.answered(ok); p.push(await took()); } return p.filter(Boolean).length; };
  S.enter("puzzles");
  assert.equal(await row(2), 0); await row(1, false); assert.equal(await row(2), 0); assert.equal(await row(1), 1);
  assert.equal(S.row(), 3);
  assert.equal(await row(6), 0); assert.equal(await row(1), 1); assert.equal(S.row(), 10);
  S.enter("reflexos"); assert.equal(await row(12), 0);

  // he sleeps only when nobody is there, away from boards
  const late = Date.now() + 200000;
  S.enter("puzzles"); assert(!S.nap(late)); S.enter("treino"); assert(!S.nap(late));
  S.enter("inicio"); assert(!S.nap()); assert(S.nap(late)); assert.equal(await took(), "cochilo");

  // off means off
  motion = false; assert(!S.play("mate")); motion = true;
  profile.settings.mentor = false; assert(!S.play("cochilo") && S.play("mate")); await took();

  // what is unlocked during an exam waits for its end
  const main = read("js/core/main.js");
  assert(main.indexOf('"pr-skip", "di-skip"') > 0 && main.indexOf('"pr-skip", "di-skip"') < main.indexOf("MC.habit.news()"));

  // every show asked for exists, and the file is kept for offline use
  const shows = read("js/world/shows.js"), names = [...shows.matchAll(/^ {6}(\w+): \{\n {8}ms:/gm)].map((m) => m[1]);
  assert.deepEqual(names, ["entrada", "brilho", "toc", "aplauso", "desce", "cochilo", "mate"]);
  for (const f of fs.readdirSync(__dirname + "/../js", { recursive: true }).filter((x) => x.endsWith(".js")))
    for (const m of read("js/" + f).matchAll(/scenes\.(?:play|once|daily)\("(\w+)"\)/g)) assert(names.includes(m[1]), f + ": " + m[1]);
  assert(read("sw.js").includes('"dist/cenas.js"'));
  const tokens = read("css/tokens.css");
  for (const m of shows.matchAll(/hue\("([\w-]+)"\)/g)) assert(tokens.includes(`--${m[1]}:`), m[1]);
  console.log(`ok: ${names.length} cenas`);
})().catch((e) => { console.error(e); process.exit(1); });
