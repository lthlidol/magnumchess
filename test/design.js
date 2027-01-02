// node test/design.js — design system: contrast, colours only in tokens, labelled fields, ids and icons that exist.
const assert = require("assert"), fs = require("fs");
const read = (f) => fs.readFileSync(__dirname + "/../" + f, "utf8");
const tokens = read("css/tokens.css"), html = read("index.html");
const js = fs.readdirSync(__dirname + "/../js", { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => ({ f, code: read("js/" + f) }));

// the palette: 16 to 32 colours in all, written once. Every other name points at one of them
const PALETTE = Object.fromEntries([...tokens.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/g)].map((m) => [m[1], m[2]]));
assert(Object.keys(PALETTE).length >= 16 && Object.keys(PALETTE).length <= 32, Object.keys(PALETTE).length + " cores na paleta");
assert.equal((tokens.replace(/\/\*[\s\S]*?\*\//g, "").match(/#[0-9a-f]{3,8}\b|rgba?\(|hsl|oklch/gi) || []).length, Object.keys(PALETTE).length, "cor fora da paleta em tokens.css");
const vars = (css) => Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(?:(#[0-9a-f]{6})|var\(--([\w-]+)\));/g)].filter((m) => m[2] || PALETTE[m[3]]).map((m) => [m[1], m[2] || PALETTE[m[3]]]));
const [themes, looks] = tokens.split("/* looks chosen in Perfil */");
const [darkCss, lightCss] = themes.split('html[data-theme="light"]');
const dark = vars(darkCss), light = { ...dark, ...vars(lightCss) };
const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

// WCAG 2.2 AA: 4.5 for text, 3 for outlines and marks
const PAIRS = [];
for (const bg of ["bg", "surface", "surface-2", "bd-1", "bd-2", "bd-3"]) {
  for (const fg of ["text", "text-2", "primary", "title"]) PAIRS.push([fg, bg, 4.5]);
  PAIRS.push(["control", bg, 3]);
}
for (const fg of ["success", "warning", "error"]) PAIRS.push([fg, "surface", 4.5], ...["bg", "bd-1", "bd-2", "bd-3"].map((bg) => [fg, bg, 4.5]));
PAIRS.push(["on-accent", "accent", 4.5], ["text", "error-soft", 4.5], ["sq-text", "sq-light", 4.5], ["sq-text", "sq-dark", 4.5],
  ["mark", "sq-light", 3], ["mark", "sq-dark", 3], ["sq-text", "sq-last-dark", 4.5], ["mark", "sq-last-dark", 3], ["pc-black", "sq-dark", 3], ["hang", "sq-light", 3], ["found", "sq-light", 3], ["found", "sq-dark", 3]);
for (const [name, t] of [["escuro", dark], ["claro", light], ...looks.trim().split("\n").map((l) => [l.split("{")[0], { ...dark, ...vars(l) }])])
  for (const [fg, bg, min] of PAIRS) assert(ratio(t[fg], t[bg]) >= min, `${name}: ${fg} sobre ${bg} = ${ratio(t[fg], t[bg]).toFixed(2)}, mínimo ${min}`);

for (const [k, v] of Object.entries(dark)) if (k.startsWith("cl-") || /^cd-[a-z]+$/.test(k)) assert(ratio(v, dark["mg-ink"]) >= 4.5, k);

// trail: the ink of the icons on every disc
for (const [k, v] of Object.entries(dark)) if (/^mp-(done|now|next-2|light)$/.test(k)) assert(ratio(v, dark["mg-ink"]) >= 4.5, k);

// each stage of the course tints the backdrop with 14% of its ground: the text on it still reads
const blend = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, "0")).join("");
assert(/var\(--g\) 14%/.test(read("css/style.css")));
for (const t of [dark, light]) for (const n of [1, 2, 3, 4]) for (const bg of ["bg", "bd-1", "bd-2", "bd-3"]) assert(ratio(t["text-2"], blend(t[`mp-${n}-ground`], t[bg], .14)) >= 4.5, `etapa ${n} sobre ${bg}`);

// colours live in tokens.css only, and every var() exists
const defined = new Set([...(tokens + read("css/style.css") + read("css/motion.css") + js.map((x) => x.code).join()).matchAll(/["'\s{;](--[\w-]+)["']?\s*[:,]/g)].map((m) => m[1]));
for (const f of ["css/style.css", "css/motion.css"]) {
  const css = read(f);
  assert(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(css.replace(/\/\*[\s\S]*?\*\//g, "")), f + ": cor fora de tokens.css");
  for (const m of css.matchAll(/var\((--[\w-]+)/g)) assert(defined.has(m[1]), `${f}: ${m[1]} não existe`);
}
for (const { f, code } of js) assert(!/["'][^"']*#[0-9a-f]{6}\b/i.test(code), f + ": cor fora de tokens.css");

// what is typed or loaded is shown as text: no markup may be built from a value, except the board's own drawing
for (const { f, code } of js) if (f !== "core/board.js") assert(!/(?:inner|outer)HTML\s*=(?!\s*"")|insertAdjacentHTML|document\.write|\beval\(|new Function/.test(code), f + ": use textContent");
const tags = [...html.matchAll(/<script src="([^"]+)"(?: defer)?><\/script>/g)].map((m) => m[1]);
const joined = Object.values(require("../tools/juntar.js").PARTS).flat();
for (const { f } of js) if (f !== "core/first.js") assert(joined.includes(f.replace(/\.js$/, "")), `js/${f} não está na lista de tools/juntar.js`);
for (const f of tags) assert(fs.existsSync(__dirname + "/../" + f) && read("sw.js").includes(`"${f}"`), f + ": falta o arquivo ou o lugar em sw.js");
assert(/Content-Security-Policy/.test(html) && !/<script(?![^>]*\bsrc=)/.test(html) && !/\son\w+=/.test(html), "script solto na página");

// every palette that can be chosen has its colours
const habit = js.find((x) => x.f.endsWith("habit.js")).code, palettes = /palette: \[([\s\S]*?)\n {4}\]/.exec(habit)[1];
for (const m of palettes.matchAll(/id: "([\w-]+)"/g)) assert(m[1] === "original" || read("css/tokens.css").includes(`html[data-palette="${m[1]}"]`), "paleta sem cores: " + m[1]);

// markup
const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(ids).size, ids.length, "id repetido");
for (const { f, code } of js) for (const m of code.matchAll(/\$\("([\w-]+)"\)/g)) assert(ids.includes(m[1]), `${f}: #${m[1]} não existe no HTML`);
for (const m of html.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)) {
  if (/hidden|type="checkbox"|aria-label=/.test(m[0])) continue; // checkboxes sit inside their label
  assert(html.includes(`<label for="${/ id="([^"]+)"/.exec(m[0])[1]}"`), "campo sem rótulo: " + m[0]);
}
for (const m of (html + js.map((x) => x.code.replace(/MC\.icon\("([\w-]+)"\)/g, 'href="#i-$1"')).join()).matchAll(/href="#i-([\w-]+)"/g)) assert(ids.includes("i-" + m[1]), "ícone " + m[1]);
assert.equal((html.match(/<section /g) || []).length, (html.match(/<h1/g) || []).length, "cada tela tem um título");
console.log(`ok: ${PAIRS.length * 2} contrastes, ${ids.length} ids`);
