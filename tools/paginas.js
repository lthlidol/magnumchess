#!/usr/bin/env node
// Writes the pages with an address of their own (/glossario/, /aberturas/...) and sitemap.xml, from the same content the site uses.
// They are plain text for search engines and links; studying happens in the site. "--conferir" only checks that they are up to date.
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const SITE = "https://lthlidol.github.io/magnumchess/";
global.window = { MC: {} };
require("../js/study/content/lessons.js");
const { MC } = window, json = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const go = (address, text) => `<p><a href="../#${address}">${esc(text)}</a></p>`;
const numbered = (moves) => moves.split(" ").map((m, i) => (i % 2 ? m : `${i / 2 + 1}. ${m}`)).join(" ");
const block = (title, body) => `<div class="block"><h2>${esc(title)}</h2>${body}</div>`;
const dl = (pairs) => `<dl class="glossary">${pairs.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join("\n")}</dl>`;

const lib = json("data/library/index.json").modules.map((m) => ({ ...m, list: json("data/library/" + m.file) }));
const levels = [...new Set(MC.LESSONS.map((l) => l.level))];
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const privacy = /<section class="section doc" id="tab-privacidade">([\s\S]*?)<\/section>/.exec(html)[1].replaceAll('href="#', 'href="../#');

const PAGES = {
  aulas: { title: "Aulas de xadrez para iniciantes", text: `${MC.LESSONS.length} aulas interativas e gratuitas, do valor das peças aos finais. Você aprende movendo as peças.`,
    body: go("aulas", "Fazer as aulas no tabuleiro") + levels.map((v) => block(v, dl(MC.LESSONS.filter((l) => l.level === v).map((l) => [esc(l.title), esc(l.steps[0].text)])))).join("\n") },
  aberturas: { title: "Aberturas de xadrez explicadas", text: "A ideia de cada abertura em poucas palavras, com os primeiros lances.",
    body: go("aberturas", "Explorar a árvore de aberturas no tabuleiro") + block("Principais aberturas", dl(MC.OPENING_IDEAS.map((o) => [`${esc(o.name)}: ${esc(numbered(o.moves))}`, esc(o.idea)]))) },
  biblioteca: { title: "Biblioteca de conceitos de xadrez", text: `${lib.reduce((n, m) => n + m.list.length, 0)} conceitos de tática, estratégia e finais, cada um com exemplo e exercícios.`,
    body: go("biblioteca", "Abrir a Biblioteca com busca e exercícios") + lib.map((m) => block(m.title, dl(m.list.map((c) => [`<a href="../#biblioteca/${c.id}">${esc(c.name)}</a>`, `${esc(c.def)} ${esc(c.why)}`])))).join("\n") },
  glossario: { title: "Glossário de xadrez", text: "Os termos do xadrez em português simples, de abertura a zugzwang.",
    body: go("glossario", "Buscar no glossário do site") + block("Termos", dl(Object.entries(MC.GLOSSARY).map(([t, d]) => [esc(t), esc(d)]))) },
  privacidade: { title: "Privacidade", text: "O que o MagnumChess guarda, onde fica e como apagar.", body: privacy, whole: true },
};

const page = (id, p) => `<!DOCTYPE html>
<html lang="pt-br" data-theme="dark">
<!-- made by tools/paginas.js: do not edit -->
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
  <title>${esc(p.title)} | MagnumChess</title>
  <meta name="description" content="${esc(p.text)}">
  <link rel="canonical" href="${SITE}${id}/">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="MagnumChess">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:url" content="${SITE}${id}/">
  <meta property="og:title" content="${esc(p.title)}">
  <meta property="og:description" content="${esc(p.text)}">
  <meta property="og:image" content="${SITE}assets/social.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="../assets/icons/icon-192.png">
  <link rel="stylesheet" href="../css/tokens.css">
  <link rel="stylesheet" href="../css/style.css">
</head>
<body>
  <header class="top"><a class="logo" href="../" aria-label="MagnumChess, início"><img src="../assets/icons/icon-192.png" alt="" width="32" height="32">MagnumChess</a></header>
  <main class="section doc on">
${p.whole ? p.body : `    <header class="intro"><h1>${esc(p.title)}</h1><p>${esc(p.text)}</p></header>
    <div class="panel"><div class="block">${p.body.replace(/<\/p>/, "</p></div>\n")}</div>`}
    <nav class="row" aria-label="Outras páginas">${Object.entries(PAGES).filter(([k]) => k !== id).map(([k, q]) => `<a href="../${k}/">${esc(q.title)}</a>`).join("\n")}</nav>
  </main>
</body>
</html>
`;

const files = Object.fromEntries(Object.entries(PAGES).map(([id, p]) => [id + "/index.html", page(id, p)]));
files["sitemap.xml"] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["", ...Object.keys(PAGES).map((k) => k + "/")].map((k) => `  <url><loc>${SITE}${k}</loc></url>`).join("\n")}\n</urlset>\n`;
const old = Object.entries(files).filter(([f, text]) => !fs.existsSync(path.join(root, f)) || fs.readFileSync(path.join(root, f), "utf8") !== text);
if (process.argv[2] === "--conferir") {
  if (old.length) { console.error("Rode node tools/paginas.js: " + old.map(([f]) => f).join(", ")); process.exit(1); }
} else for (const [f, text] of old) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); console.log(f); }
