#!/usr/bin/env node
// Writes data/library/treino.json: board exercises for each concept, taken from the lichess puzzles (CC0) and from positions made here.
// Every answer is calculated from the rules or is the solution of the puzzle, so nothing is typed by hand. Same input, same file.
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const { Chess } = require("../vendor/chess/chess.js");
global.window = { MC: {} }; global.Chess = Chess;
require("../js/study/content/narrate.js");
const { MC } = window, json = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const index = json("data/library/index.json"), all = index.modules.flatMap((m) => json("data/library/" + m.file)), byId = Object.fromEntries(all.map((c) => [c.id, c]));
const MAX = { 1: 1150, 2: 1400, 3: 1650, 4: 1900, 5: 2300 }, FILES = "abcdefgh", COLOR = { w: "brancas", b: "pretas" }, ART = { p: "o peão", n: "o cavalo", b: "o bispo", r: "a torre", q: "a dama", k: "o rei" };
const NAMES = { p: "peão", n: "cavalo", b: "bispo", r: "torre", q: "dama", k: "rei" };
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(rnd() * a.length)];
const mix = (a) => a.map((x) => [rnd(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

// ---------- positions ----------
function read(fen) { const g = new Chess(fen), at = {}; g.board().forEach((r, i) => r.forEach((p, j) => { if (p) at[FILES[j] + (8 - i)] = p; })); return { g, fen, at, turn: g.turn() }; }
const F = (s) => FILES.indexOf(s[0]), R = (s) => +s[1], sq = (f, r) => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? FILES[f] + r : null), other = (c) => (c === "w" ? "b" : "w");
const list = (P, c, t) => Object.keys(P.at).filter((s) => P.at[s].color === c && (!t || t.includes(P.at[s].type)));
const DIR = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] }, L8 = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
DIR.q = [...DIR.r, ...DIR.b];
function reach(at, s) { // squares a piece attacks, its own pieces included
  const p = at[s], f = F(s), r = R(s);
  if (p.type === "p") return [sq(f - 1, r + (p.color === "w" ? 1 : -1)), sq(f + 1, r + (p.color === "w" ? 1 : -1))].filter(Boolean);
  if (p.type === "n") return L8.map(([a, b]) => sq(f + a, r + b)).filter(Boolean);
  if (p.type === "k") return DIR.q.map(([a, b]) => sq(f + a, r + b)).filter(Boolean);
  return DIR[p.type].flatMap(([a, b]) => { const o = []; for (let i = 1; ; i++) { const x = sq(f + a * i, r + b * i); if (!x) return o; o.push(x); if (at[x]) return o; } });
}
const attackers = (at, s, c) => Object.keys(at).filter((x) => at[x].color === c && x !== s && reach(at, x).includes(s));
const pawns = (P, c) => list(P, c, "p"), up = (c) => (c === "w" ? 1 : -1), ahead = (c, a, b) => (R(b) - R(a)) * up(c) > 0;
const isolated = (P, c) => pawns(P, c).filter((s) => !pawns(P, c).some((x) => Math.abs(F(x) - F(s)) === 1));
const doubled = (P, c) => pawns(P, c).filter((s) => pawns(P, c).some((x) => x !== s && x[0] === s[0]));
const passed = (P, c) => pawns(P, c).filter((s) => !pawns(P, other(c)).some((x) => Math.abs(F(x) - F(s)) <= 1 && ahead(c, s, x)) && !pawns(P, c).some((x) => x[0] === s[0] && ahead(c, s, x)));
const guardedByPawn = (P, s, c) => attackers(P.at, s, c).some((x) => P.at[x].type === "p");
const backward = (P, c) => pawns(P, c).filter((s) => {
  const near = pawns(P, c).filter((x) => Math.abs(F(x) - F(s)) === 1), stop = sq(F(s), R(s) + up(c));
  return near.length && near.every((x) => ahead(c, s, x)) && stop && guardedByPawn(P, stop, other(c)) && !pawns(P, other(c)).some((x) => x[0] === s[0] && ahead(c, s, x));
});
const islands = (P, c) => { const has = [...FILES].map((f) => pawns(P, c).some((s) => s[0] === f)); return has.filter((h, i) => h && !has[i - 1]).length; };
const emptyFiles = (P, colors) => [...FILES].filter((f) => !Object.keys(P.at).some((s) => s[0] === f && P.at[s].type === "p" && colors.includes(P.at[s].color)));
const dark = (s) => (F(s) + R(s)) % 2 === 1, WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const worth = (P, c) => list(P, c).reduce((t, s) => t + WORTH[P.at[s].type], 0);
const kit = (P, c) => list(P, c, "nbrq").map((s) => P.at[s].type).sort().join("");

// ---------- the puzzles, and what each one shows ----------
const puzzles = json("data/puzzles/puzzles-offline.json").map((p) => {
  const g = new Chess(p.fen), start = read(p.fen), moves = p.solution.map((u) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" }));
  return { ...p, P: start, moves, end: read(g.fen()), sans: moves.map((m) => m.san) };
});
const has = (t) => (p) => p.themes.includes(t), first = (p) => p.moves[0], last = (p) => p.moves.at(-1), mate = (p) => p.end.g.in_checkmate(), foe = (p) => other(p.P.turn);
const king = (P, c) => list(P, c, "k")[0], near = (a, b) => Math.max(Math.abs(F(a) - F(b)), Math.abs(R(a) - R(b))) === 1;
const after = (p, n) => { const g = new Chess(p.fen); p.moves.slice(0, n).forEach((m) => g.move(m)); return read(g.fen()); };
const only = (w, b) => (p) => { const k = [kit(p.P, "w"), kit(p.P, "b")].join("/"); return k === w + "/" + b || k === b + "/" + w; };
function pins(P, c, back) { // pieces of colour c pinned to a more valuable one of the types in back
  return list(P, c, "nbrp").filter((s) => list(P, other(c), "brq").some((a) => {
    if (!reach(P.at, a).includes(s)) return false;
    const at = { ...P.at }; delete at[s];
    return list(P, c, back).some((k) => reach(at, a).includes(k) && !reach(P.at, a).includes(k)) && WORTH[P.at[s].type] < 9;
  }));
}
const discovered = (p, i) => { const Q = after(p, i + 1), k = king(Q, Q.turn); return attackers(Q.at, k, other(Q.turn)); };
const smothered = (p) => mate(p) && last(p).piece === "n" && reach(p.end.at, king(p.end, foe(p))).every((s) => p.end.at[s] && p.end.at[s].color === foe(p));
const castledKing = (p) => { const k = king(p.P, foe(p)); return R(k) === (foe(p) === "b" ? 8 : 1) && "ghbc".includes(k[0]); };

// a pawn that steps into contact with an enemy pawn
const touches = (p) => { const m = first(p); return m.piece === "p" && !m.captured && [-1, 1].some((d) => { const s = sq(F(m.to) + d, R(m.to) + up(m.color)), a = s && p.P.at[s]; return a && a.type === "p" && a.color !== m.color; }); };

const T = {}; // concept -> [[filter, how many, what to look for]]
const say = (id, ...r) => (T[id] = [...(T[id] || []), r]);
say("captura", (p) => has("hangingPiece")(p) && first(p).captured && p.sans.length === 1, 2, "Há uma captura que ganha material.");
say("captura", (p) => has("hangingPiece")(p) && first(p).captured, 3, "Capture a peça certa.");
say("valor", (p) => has("hangingPiece")(p) && "rq".includes(first(p).captured), 3, "Ganhe a peça mais valiosa que está ao alcance.");
for (const [id, t] of [["cavalo", "n"], ["bispo", "b"], ["torre", "r"], ["dama", "q"], ["rei", "k"]]) say(id, (p) => first(p).piece === t && first(p).captured && first(p).captured !== "p", 2, `Ganhe material com ${ART[t]}.`);
say("peao", (p) => first(p).piece === "p" && first(p).captured, 2, "Ganhe material com um peão.");
say("xeque-mate", has("mateIn1"), 4, "Dê mate em 1.");
say("promocao", (p) => has("promotion")(p) && first(p).promotion, 3, "Promova na hora certa.");
say("en-passant", (p) => p.moves.some((m, i) => i % 2 === 0 && m.flags.includes("e")), 2, "Há uma captura especial de peão no caminho.");
say("peca-indefesa", has("hangingPiece"), 3, "Ache a peça sem defesa.");
say("ataque-duplo", (p) => has("fork")(p) && first(p).piece === "q", 4, "Ataque dois alvos com a dama.");
say("garfo", (p) => has("fork")(p) && first(p).piece === "n", 3, "Dê um garfo de cavalo.");
say("garfo", (p) => has("fork")(p) && first(p).piece === "p", 1, "O peão também dá garfo.");
say("cravada-absoluta", (p) => has("pin")(p) && pins(p.P, foe(p), "k").length > 0, 4, "Uma peça está presa ao próprio rei. Aproveite.");
say("cravada-relativa", (p) => pins(p.P, foe(p), "q").length > 0 && !pins(p.P, foe(p), "k").length && has("pin")(p), 3, "Uma peça está cravada contra a dama. Aproveite.");
say("espeto", has("skewer"), 4, "Ataque a peça da frente para ganhar a de trás.");
say("ataque-descoberto", (p) => has("discoveredAttack")(p) && !has("discoveredCheck")(p), 3, "Tire uma peça da frente e revele o ataque.");
say("xeque-duplo", (p) => p.moves.some((m, i) => i % 2 === 0 && /[+#]/.test(m.san) && discovered(p, i).length === 2), 4, "Procure o xeque duplo.");
say("ataque-descoberto", has("discoveredCheck"), 1, "Revele um xeque.");
say("remocao-defensor", (p) => {
  if (p.moves.length < 3 || !first(p).captured || !p.moves[2].captured || p.moves[2].to === first(p).to) return false;
  const a = p.P.at, d = first(p).to, x = p.moves[2].to; return a[x] && attackers(a, x, foe(p)).includes(d) && attackers(a, x, foe(p)).length === 1;
}, 4, "Tire o defensor e depois ganhe o que ele guardava.");
say("sobrecarga", (p) => {
  if (p.moves.length < 3 || !first(p).captured || p.moves[1].to !== first(p).to || !p.moves[2].captured) return false;
  const d = p.moves[1].from, x = p.moves[2].to; return x !== first(p).to && p.P.at[x] && reach(p.P.at, d).includes(x) && p.P.at[d].type !== "k";
}, 4, "Um defensor tem duas tarefas. Force uma delas.");
say("desvio", has("deflection"), 4, "Tire o defensor da casa que ele guarda.");
say("atracao", has("attraction"), 4, "Traga uma peça adversária para a casa ruim.");
say("lance-silencioso", has("quietMove"), 4, "O lance certo não é xeque nem captura.");
say("peca-presa", has("trappedPiece"), 4, "Uma peça está sem saída. Ganhe-a.");
say("sacrificio", (p) => has("sacrifice")(p) && mate(p), 4, "Entregue material e dê mate.");
say("destruicao-roque", (p) => has("sacrifice")(p) && castledKing(p) && first(p).captured === "p" && near(first(p).to, king(p.P, foe(p))), 4, "Quebre os peões que protegem o rei.");
say("presente-grego", (p) => first(p).piece === "b" && ["h7", "h2"].includes(first(p).to) && first(p).captured === "p", 3, "O bispo começa o ataque.");
say("combinacao", has("mateIn3"), 4, "Junte os temas: mate em 3.");
say("calculo", (p) => has("mateIn2")(p), 4, "Calcule até o fim: mate em 2.");
say("corredor", has("backRankMate"), 4, "A última fileira está fraca.");
say("abafado", smothered, 4, "O cavalo termina, com o rei cercado pelas próprias peças.");
say("dama-apoiada", (p) => mate(p) && has("mateIn1")(p) && last(p).piece === "q" && near(last(p).to, king(p.end, foe(p))), 4, "Encoste a dama no rei, com apoio.");
say("mate-arabe", (p) => mate(p) && last(p).piece === "r" && near(last(p).to, king(p.end, foe(p))) && attackers(p.end.at, last(p).to, p.P.turn).some((s) => p.end.at[s].type === "n"), 4, "Torre e cavalo dão mate juntos.");
say("mate-boden", (p) => mate(p) && last(p).piece === "b" && list(p.end, p.P.turn, "b").length === 2, 3, "Os bispos dão mate juntos.");
say("bateria", (p) => mate(p) && last(p).piece === "q" && attackers(p.end.at, last(p).to, p.P.turn).some((s) => p.end.at[s].type === "b"), 4, "Dama na frente, bispo atrás.");
say("escada", (p) => mate(p) && "rq".includes(last(p).piece) && has("mateIn2")(p) && p.moves.every((m, i) => i % 2 || "rq".includes(m.piece)) && !castledKing(p), 3, "Duas peças pesadas empurram o rei.");
say("bloqueio-tatico", (p) => mate(p) && p.moves.length === 3 && p.moves[1].captured && p.moves[1].piece !== "k" && near(p.moves[1].to, king(p.end, foe(p))), 4, "Force uma peça adversária a tapar a fuga do rei.");
say("coluna-diagonal", (p) => mate(p) && /[rq]/.test(last(p).piece) && list(p.end, p.P.turn, "b").some((s) => reach(p.end.at, s).some((x) => x === last(p).to || near(x, king(p.end, foe(p))))) && castledKing(p) && p.moves.length === 3, 3, "Coluna e diagonal miram o mesmo rei.");
say("sinais-tatica", (p) => has("fork")(p) && /\+/.test(first(p).san), 3, "Dois sinais juntos: rei exposto e peça solta.");
say("contagem", (p) => first(p).captured && p.moves.length >= 3 && p.moves[1].to === first(p).to && p.moves[2].to === first(p).to, 3, "Há trocas na mesma casa. Conte atacantes e defensores e comece.");
say("setima", (p) => first(p).piece === "r" && R(first(p).to) === (p.P.turn === "w" ? 7 : 2) && R(first(p).from) !== R(first(p).to), 4, "Leve a torre à fileira ideal.");
say("rei-centro", (p) => ["e8", "e1", "d8", "d1"].includes(king(p.P, foe(p))) && list(p.P, foe(p), "q").length && (mate(p) || has("sacrifice")(p)), 4, "O rei ficou no centro. Castigue.");
say("ataque-rei", (p) => castledKing(p) && has("mateIn2")(p) && !has("backRankMate")(p), 4, "Todas as peças contra o rei: mate em 2.");
say("restringir-rei", (p) => has("quietMove")(p) && mate(p), 3, "Primeiro feche a saída do rei.");
say("defesa", has("defensiveMove"), 4, "Defenda da forma mais forte.");
say("contra-ataque", (p) => p.P.g.in_check() && has("defensiveMove")(p), 2, "Saia do problema com o melhor lance.");
say("unico-lance", (p) => has("defensiveMove")(p), 2, "Só um lance segura a posição.");
say("posicao-dificil", (p) => has("defensiveMove")(p), 3, "Parece ruim. Ache o recurso.");
say("rei-peoes", (p) => has("pawnEndgame")(p) && first(p).piece === "k", 4, "Final de reis e peões. O rei decide.");
say("rei-ativo", (p) => (has("pawnEndgame")(p) || has("rookEndgame")(p)) && first(p).piece === "k", 3, "Use o rei.");
const opposed = (P) => { const a = king(P, "w"), b = king(P, "b"); return (a[0] === b[0] && Math.abs(R(a) - R(b)) === 2) || (a[1] === b[1] && Math.abs(F(a) - F(b)) === 2); };
say("oposicao", (p) => has("pawnEndgame")(p) && first(p).piece === "k" && opposed(after(p, 1)), 4, "Tome a oposição.");
say("corrida-promocao", (p) => has("pawnEndgame")(p) && first(p).piece === "p" && passed(p.P, "w").length && passed(p.P, "b").length, 3, "Os dois lados correm. Conte os lances.");
say("ruptura-promocao", (p) => has("pawnEndgame")(p) && touches(p) && !passed(p.P, p.P.turn).length && p.moves.some((m) => m.promotion), 3, "Abra a barreira de peões.");
say("ruptura", (p) => touches(p) && !passed(p.P, p.P.turn).length && Object.keys(p.P.at).filter((s) => p.P.at[s].type === "p").length >= 5, 3, "Rompa com um peão.");
say("zugzwang", (p) => has("zugzwang")(p), 4, "Deixe o adversário só com lances ruins.");
say("subpromocao", (p) => p.moves.some((m, i) => i % 2 === 0 && m.promotion && m.promotion !== "q"), 3, "Pense bem antes de pedir a dama.");
say("finais-torre", has("rookEndgame"), 4, "Final de torres.");
say("corte-rei", (p) => has("rookEndgame")(p) && first(p).piece === "r" && !/[+x]/.test(first(p).san), 3, "A torre prende o rei ou para o peão.");
say("torre-ativa", (p) => has("rookEndgame")(p) && first(p).piece === "r", 3, "Ative a torre.");
say("finais-dama", only("q", "q"), 4, "Final de damas.");
say("bispos-mesma-cor", (p) => only("b", "b")(p) && dark(list(p.P, "w", "b")[0]) === dark(list(p.P, "b", "b")[0]), 3, "Final de bispos da mesma cor.");
say("bispos-opostos", (p) => only("b", "b")(p) && dark(list(p.P, "w", "b")[0]) !== dark(list(p.P, "b", "b")[0]), 3, "Bispos de cores opostas.");
say("finais-cavalo", only("n", "n"), 4, "Final de cavalos.");
say("bispo-vs-cavalo", only("b", "n"), 4, "Bispo contra cavalo.");
say("dama-vs-torre", (p) => only("q", "r")(p), 3, "Dama contra torre.");
say("torre-vs-peao", (p) => only("r", "")(p), 3, "Torre contra peões.");
say("dama-vs-peao", (p) => only("q", "")(p), 3, "Dama contra peões.");
say("torre-vs-menor", (p) => only("r", "b")(p) || only("r", "n")(p), 3, "Torre contra peça menor.");
say("pecas-maiores", (p) => [kit(p.P, "w"), kit(p.P, "b")].every((k) => /^q?r+$|^qr*$/.test(k) && k.includes("q")) && !only("q", "q")(p), 4, "Só há damas e torres. Olhe o rei.");
say("passado-dama", (p) => [kit(p.P, "w"), kit(p.P, "b")].every((k) => k.includes("q") && k.length < 3) && passed(p.P, p.P.turn).some((s) => (p.P.turn === "w" ? R(s) >= 6 : R(s) <= 3)), 3, "O peão avançado e a dama trabalham juntos.");
say("passado", (p) => has("promotion")(p) && first(p).piece === "p" && !first(p).promotion, 2, "Faça o peão passado andar.");
say("simplificacao", (p) => first(p).captured && p.moves.length >= 3 && first(p).piece === first(p).captured && first(p).piece !== "p" && !mate(p), 3, "Troque na hora certa.");
say("comparar-candidatos", (p) => has("mateIn2")(p) && p.P.g.moves().filter((m) => m.includes("+")).length >= 3, 3, "Há vários xeques. Compare antes de escolher.");
say("momento-critico", (p) => has("sacrifice")(p) && p.moves.length >= 5, 3, "Momento crítico: pare e calcule.");
say("apuro-tempo", has("mateIn1"), 4, "Poucos segundos: xeques primeiro.");
say("impulsividade", (p) => has("fork")(p) && !first(p).captured && p.moves.length >= 3 && p.P.g.moves().filter((m) => m.includes("x")).length >= 4, 3, "Há várias capturas à vista. Nenhuma é a melhor.");
say("apuro-rival", (p) => has("mateIn2")(p), 3, "Você tem tempo: ache o lance com calma.");
say("apos-erro", (p) => worth(p.P, p.P.turn) < worth(p.P, foe(p)) && has("fork")(p), 3, "Você está com menos material. Olhe a posição de novo.");
say("iniciativa", (p) => p.moves.length >= 5 && p.moves.every((m, i) => i % 2 || /[+#]/.test(m.san)), 3, "Não deixe o adversário respirar.");
say("coordenacao", (p) => mate(p) && p.moves.length === 3 && new Set(p.moves.filter((m, i) => i % 2 === 0).map((m) => m.piece)).size === 2, 3, "Duas peças juntas resolvem.");
say("devolver-material", (p) => has("defensiveMove")(p) && has("sacrifice")(p), 2, "Entregue algo para resolver a posição.");
say("sacrificio-qualidade", (p) => first(p).piece === "r" && /[nb]/.test(first(p).captured || "") && p.moves.length >= 3 && p.moves[1].to === first(p).to, 4, "Dê a torre por uma peça menor.");
say("armadilhas-abertura", (p) => +p.fen.split(" ")[5] <= 10, 4, "Partida curta: alguém errou na abertura. Castigue.");
say("dama-cedo", (p) => +p.fen.split(" ")[5] <= 14 && list(p.P, foe(p), "q").some((s) => Math.abs(R(s) - (foe(p) === "w" ? 1 : 8)) >= 3) && /q/.test(p.moves.map((m, i) => (i % 2 ? "" : m.captured || "")).join("")), 3, "A dama saiu cedo e ficou em perigo.");
say("lance-intermediario", (p) => p.moves.length >= 3 && first(p).captured !== "q" && /\+/.test(first(p).san) && !first(p).captured && p.moves[2].captured && attackers(p.P.at, p.moves[2].to, p.P.turn).length && !has("fork")(p), 2, "Antes de capturar, há um xeque que melhora tudo.");
say("limpeza", (p) => mate(p) && p.moves.length === 5 && has("sacrifice")(p) && p.moves[4].to !== first(p).to && [2, 4].some((i) => p.moves[i].to === first(p).from), 3, "Tire a sua peça do caminho.");
say("revisar-partida", (p) => has("hangingPiece")(p) && p.moves.length === 3, 3, "Ache o que o adversário deixou passar.");
say("causa-do-erro", (p) => has("fork")(p) && p.moves.length === 3, 3, "O último lance adversário foi um erro. Mostre por quê.");
say("partida-classica", (p) => has("sacrifice")(p) && mate(p) && p.moves.length === 5, 3, "Ache a combinação, como nas partidas dos mestres.");

// ---------- exercises read from the board: the answer is a rule ----------
const used = new Set(), out = {};
const add = (id, x) => { (out[id] = out[id] || []).push({ id: `${id}-t${out[id].length + 1}`, ...x }); };
const boards = mix(puzzles.filter((p) => p.rating < 1900 && !p.P.g.in_check()).map((p) => p.P)); // real games
// make(P) gives {kind, ask, why, ...} or null. Boards with a right number of pieces come first for beginners
function scan(id, n, make, size = [0, 32]) {
  let got = 0;
  const seen = new Set();
  for (const P of boards) {
    const n0 = Object.keys(P.at).length;
    if (got === n) return;
    if (n0 < size[0] || n0 > size[1] || used.has(id + P.fen)) continue;
    const x = make(P);
    if (!x || seen.has(x.vary)) continue; // vary = answers must differ, when it is given
    if (x.vary !== undefined) seen.add(x.vary);
    delete x.vary;
    add(id, { start: P.fen, rule: true, ...x });
    used.add(id + P.fen);
    got++;
  }
  if (got < n) console.log(`aviso: ${id} tem só ${got} de ${n}`);
}
const COLORS = ["w", "b"], side = (P, f, min = 1, max = 3) => { for (const c of COLORS) { const a = f(P, c); if (a.length >= min && a.length <= max) return [c, a]; } return null; };
const square = (ask, squares, why) => ({ kind: "square", ask, squares, why });
const names = (a) => new Intl.ListFormat("pt-BR").format(a);
const choice = (ask, right, wrong, why) => { const o = mix([right, ...wrong]); return { kind: "choice", ask, options: o, right: o.indexOf(right), why }; };
const count = (ask, n, why) => { const o = [n, n + 1, n > 0 ? n - 1 : n + 2].sort((a, b) => a - b); return { kind: "choice", ask, options: o.map(String), right: o.indexOf(n), why, vary: n }; };
const click = (f, one, many, why, min, max) => (P) => { const r = side(P, f, min, max); return r && square(`Clique ${r[1].length > 1 ? many : one} das ${COLOR[r[0]]}.`, r[1], why(r[1], r[0])); };

scan("isolado", 4, click(isolated, "no peão isolado", "num peão isolado", (a) => `Isolado: ${names(a)}. Não há peão da mesma cor nas colunas vizinhas.`, 1, 2), [14, 28]);
scan("dobrado", 4, click(doubled, "num peão dobrado", "num peão dobrado", (a) => `Dobrados: ${names(a)}. Estão na mesma coluna.`, 2, 2), [14, 28]);
scan("passado", 3, click(passed, "no peão passado", "num peão passado", (a) => `Passado: ${names(a)}. Nenhum peão adversário pode mais pará-lo.`, 1, 2), [8, 24]);
scan("atrasado", 4, click(backward, "no peão atrasado", "num peão atrasado", (a) => `Atrasado: ${names(a)}. Os vizinhos passaram, e a casa da frente é controlada por peão adversário.`, 1, 1), [14, 30]);
scan("passado-protegido", 4, click((P, c) => passed(P, c).filter((s) => guardedByPawn(P, s, c)), "no peão passado protegido", "num peão passado protegido", (a) => `${names(a)}: passado e defendido por outro peão.`, 1, 1), [8, 28]);
scan("passado-distante", 4, click((P, c) => { const a = Object.keys(P.at).filter((s) => P.at[s].type === "p"); return passed(P, c).filter((s) => a.length > 2 && a.every((x) => x === s || Math.abs(F(x) - F(s)) >= 3)); }, "no peão passado distante", "num peão passado distante", (a) => `${names(a)}: está a três colunas ou mais de todos os outros peões.`, 1, 1), [6, 24]);
scan("conectados", 4, click((P, c) => passed(P, c).filter((s) => passed(P, c).some((x) => Math.abs(F(x) - F(s)) === 1 && Math.abs(R(x) - R(s)) <= 1)), "num dos passados conectados", "num dos passados conectados", (a) => `${names(a)}: passados em colunas vizinhas, um ajuda o outro.`, 2, 3), [6, 28]);
scan("ilhas", 4, (P) => { const c = pick(COLORS), n = islands(P, c); return pawns(P, c).length > 3 ? count(`Quantas ilhas de peões têm as ${COLOR[c]}?`, n, `São ${n}: grupos de colunas vizinhas com peões das ${COLOR[c]}, separados por colunas sem peões delas.`) : null; }, [14, 28]);
scan("maioria", 4, (P) => {
  if (Object.keys(P.at).some((s) => P.at[s].type === "p" && "de".includes(s[0]))) return null;
  const n = (c, f) => pawns(P, c).filter((s) => f.includes(s[0])).length, q = n("w", "abc") - n("b", "abc"), k = n("w", "fgh") - n("b", "fgh");
  if ((q > 0) === (k > 0)) return null;
  return { ...choice("Em que ala as brancas têm mais peões que as pretas?", q > 0 ? "Na ala da dama" : "Na ala do rei", [q > 0 ? "Na ala do rei" : "Na ala da dama", "Nas duas alas"], `Ala da dama: ${n("w", "abc")} contra ${n("b", "abc")}. Ala do rei: ${n("w", "fgh")} contra ${n("b", "fgh")}.`), vary: P.fen };
}, [8, 26]);
scan("peao-fraco", 4, click((P, c) => pawns(P, c).filter((s) => attackers(P.at, s, other(c)).length && !attackers(P.at, s, c).length), "no peão atacado e sem nenhuma defesa", "num peão atacado e sem nenhuma defesa", (a) => `${names(a)}: há quem o ataque e ninguém que o defenda.`, 1, 1), [14, 28]);
scan("bloqueio-peao", 4, (P) => { for (const c of COLORS) for (const s of passed(P, c)) { const b = sq(F(s), R(s) + up(c)); if (b && P.at[b] && P.at[b].color !== c) return square(`Clique na peça que bloqueia o peão passado das ${COLOR[c]}.`, [b], `${ART[P.at[b].type][0].toUpperCase() + ART[P.at[b].type].slice(1)} de ${b} está na casa da frente do peão de ${s}.`); } return null; }, [6, 28]);
scan("cadeia", 4, click((P, c) => pawns(P, c).filter((s) => !guardedByPawn(P, s, c) && pawns(P, c).some((x) => reach(P.at, s).includes(x) && pawns(P, c).some((y) => reach(P.at, x).includes(y)))), "na base da cadeia de peões", "na base da cadeia de peões", (a) => `${names(a)}: defende o peão da frente e nenhum peão o defende.`, 1, 1), [16, 30]);
scan("pendentes", 4, click((P, c) => { const r = c === "w" ? 4 : 5, h = (f) => pawns(P, c).some((s) => s[0] === f); return P.at["c" + r] && P.at["d" + r] && ["c", "d"].every((f) => P.at[f + r].type === "p" && P.at[f + r].color === c) && !h("b") && !h("e") ? ["c" + r, "d" + r] : []; }, "num dos peões pendentes", "num dos peões pendentes", (a) => `${names(a)}: lado a lado, sem peões da mesma cor nas colunas b e e.`, 2, 2));
const lines = (P, c) => (c ? emptyFiles(P, c).filter((f) => !emptyFiles(P, "wb").includes(f)) : emptyFiles(P, "wb"));
const onFile = (fs_) => fs_.flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => f + r));
scan("coluna-aberta", 2, (P) => { const f = lines(P); return f.length === 1 ? square("Clique em qualquer casa da coluna aberta.", onFile(f), `A coluna ${f[0]} não tem peões.`) : null; }, [16, 30]);
scan("coluna-aberta", 2, (P) => { const f = lines(P, "w"); return f.length === 1 ? square("Clique em qualquer casa da coluna semiaberta das brancas.", onFile(f), `Na coluna ${f[0]} só há peão preto: as torres brancas podem atacá-lo.`) : null; }, [16, 30]);
scan("bispo-bom-mau", 4, (P) => { const x = COLORS.flatMap((c) => list(P, c, "b").map((s) => [s, pawns(P, c).filter((p) => dark(p) === dark(s)).length, pawns(P, c).length])); if (x.length !== 2) return null; const [a, b] = x.sort((p, q) => q[1] - p[1]); return a[1] >= 5 && b[1] <= 3 ? square("Clique no bispo mais preso pelos próprios peões.", [a[0]], `O bispo de ${a[0]} tem ${a[1]} dos seus ${a[2]} peões na cor de casa dele.`) : null; }, [14, 30]);
scan("par-bispos", 4, (P) => { const [w, b] = COLORS.map((c) => list(P, c, "b").length === 2); if (w && b) return null; return { ...choice("Quem tem o par de bispos?", w ? "As brancas" : b ? "As pretas" : "Ninguém", ["As brancas", "As pretas", "Ninguém"].filter((o) => o !== (w ? "As brancas" : b ? "As pretas" : "Ninguém")), `Brancas: ${list(P, "w", "b").length}. Pretas: ${list(P, "b", "b").length}. O par exige os dois.`), vary: rnd() < .5 ? P.fen : w + "/" + b }; }, [14, 30]);
scan("diagonais", 4, (P) => { const big = ["a1", "b2", "c3", "d4", "e5", "f6", "g7", "h8"], light = ["h1", "g2", "f3", "e4", "d5", "c6", "b7", "a8"], c = list(P, "w", "bq").concat(list(P, "b", "bq")).filter((s) => [big, light].some((d) => d.includes(s) && reach(P.at, s).filter((x) => d.includes(x)).length >= 5)); return c.length === 1 ? square("Clique na peça que domina uma das grandes diagonais.", c, `De ${c[0]} ela alcança pelo menos cinco casas da grande diagonal.`) : null; }, [14, 30]);
const mobile = (P, s) => reach(P.at, s).filter((x) => !P.at[x] || P.at[x].color !== P.at[s].color).length;
const extreme = (types, sign, gap) => (P) => { for (const c of mix(COLORS)) { const a = list(P, c, types).map((s) => [mobile(P, s), s]).sort((x, y) => (x[0] - y[0]) * sign); if (a.length >= 2 && Math.abs(a[0][0] - a[1][0]) >= gap) return [c, a]; } return null; };
const mob = (types, sign, gap, ask) => (P) => { const r = extreme(types, sign, gap)(P); return r && square(ask(COLOR[r[0]]), [r[1][0][1]], `De ${r[1][0][1]} ela alcança ${r[1][0][0]} casa${r[1][0][0] === 1 ? "" : "s"}; a seguinte, em ${r[1][1][1]}, ${r[1][1][0]}.`); };
scan("atividade", 4, mob("nbr", -1, 3, (c) => `Entre cavalos, bispos e torres, clique na peça das ${c} que alcança mais casas.`), [14, 30]);
scan("pior-peca", 4, mob("nbr", 1, 2, (c) => `Entre cavalos, bispos e torres, clique na peça das ${c} que alcança menos casas.`), [16, 30]);
scan("torre-ativa", 2, mob("r", -1, 5, (c) => `Clique na torre mais ativa das ${c}.`), [10, 30]);
scan("cavalo-dominado", 4, (P) => { const c = P.turn, s = list(P, c, "n").find((x) => "ah".includes(x[0])); if (!s) return null; const safe = reach(P.at, s).filter((x) => !(P.at[x] && P.at[x].color === c) && !attackers(P.at, x, other(c)).length); return count(`Quantas casas livres de ataque alcança o cavalo de ${s}?`, safe.length, safe.length ? `Só ${names(safe)}.` : "Nenhuma: todas estão ocupadas ou atacadas."); }, [12, 30]);
scan("restricao", 3, (P) => { const c = P.turn, s = pick(list(P, c, "n")); if (!s) return null; const safe = reach(P.at, s).filter((x) => !(P.at[x] && P.at[x].color === c) && !attackers(P.at, x, other(c)).length); return safe.length <= 2 ? count(`Quantas casas livres de ataque alcança o cavalo de ${s}?`, safe.length, safe.length ? `Só ${names(safe)}.` : "Nenhuma: ele está restringido.") : null; }, [16, 32]);
const outposts = (P, c) => [5, 6].map((r) => (c === "w" ? r : 9 - r)).flatMap((r) => [...FILES].map((f) => f + r)).filter((s) => !pawns(P, c).includes(s) && !pawns(P, other(c)).includes(s) && guardedByPawn(P, s, c) && !pawns(P, other(c)).some((x) => Math.abs(F(x) - F(s)) === 1 && ahead(c, s, x)));
for (const id of ["posto-avancado", "casa-fraca"]) scan(id, 4, (P) => { if (used.has("out" + P.fen)) return null; const r = side(P, outposts, 1, 2); if (!r) return null; used.add("out" + P.fen); return square(id === "casa-fraca" ? `Clique numa casa fraca do campo ${r[0] === "w" ? "preto" : "branco"}: um peão ${r[0] === "w" ? "branco" : "preto"} a vigia e nenhum peão ${r[0] === "w" ? "preto" : "branco"} pode mais defendê-la.` : `Clique na casa que serve de posto avançado para as ${COLOR[r[0]]}: apoiada por peão e fora do alcance dos peões adversários.`, r[1], `${names(r[1])}: apoio de peão, e nenhum peão adversário das colunas vizinhas pode mais atacar ali.`); }, [18, 30]);
const mid = ["d4", "e4", "d5", "e5"];
scan("centro", 4, (P) => { const n = pawns(P, "w").filter((s) => mid.includes(s)).length + pawns(P, "b").filter((s) => mid.includes(s)).length; return count("Quantos peões, das duas cores, ocupam as quatro casas do centro?", n, `São ${n}. O centro é d4, e4, d5 e e5.`); }, [20, 32]);
function center(P) {
  const w = pawns(P, "w").filter((s) => "de".includes(s[0])), b = pawns(P, "b").filter((s) => "de".includes(s[0]));
  if (!w.length && !b.length) return "Aberto: sem peões";
  if ([...w, ...pawns(P, "w")].some((s) => (mid.includes(s) || s === "c4" || s === "f4") && reach(P.at, s).some((x) => mid.includes(x) && P.at[x] && P.at[x].type === "p" && P.at[x].color === "b"))) return "Em tensão: peões podem se capturar";
  if (w.length === 2 && b.length === 2 && w.every((s) => P.at[sq(F(s), R(s) + 1)] && b.includes(sq(F(s), R(s) + 1)))) return "Fechado: peões travados";
  return null;
}
const KINDS = ["Aberto: sem peões", "Fechado: peões travados", "Em tensão: peões podem se capturar"];
for (const [id, k] of [["centro-aberto", 0], ["centro-fechado", 1], ["centro-dinamico", 2]]) { scan(id, 2, (P) => (center(P) === KINDS[k] ? choice("Como está o centro, nas colunas d e e?", KINDS[k], KINDS.filter((x) => x !== KINDS[k]), ["Não há peão nas colunas d e e: as linhas estão livres.", "Os peões das colunas d e e estão frente a frente e não podem andar.", "Há peões no centro que podem ser capturados por outros peões."][k]) : null)); scan(id, 1, (P) => { const c = center(P); return c && c !== KINDS[k] ? choice("Como está o centro, nas colunas d e e?", c, KINDS.filter((x) => x !== c), "Olhe só os peões das colunas d e e, e se algum deles pode ser capturado por outro peão.") : null; }); }
scan("vantagem", 4, (P) => { const w = worth(P, "w"), b = worth(P, "b"), d = Math.abs(w - b), t = w > b ? "As brancas" : "As pretas", o = w > b ? "As pretas" : "As brancas"; return { ...choice("Some as peças. Quem tem mais material?", d ? `${t}, por ${d}` : "Material igual", d ? [`${o}, por ${d}`, "Material igual"] : ["As brancas, por 1", "As pretas, por 1"], `Brancas ${w}, pretas ${b}. Peão 1, cavalo e bispo 3, torre 5, dama 9.`), vary: d }; }, [8, 20]);
scan("compensacao", 3, (P) => { const w = worth(P, "w"), b = worth(P, "b"), d = w - b; return d === 1 || d === -1 ? { ...choice("Quem entregou um peão e precisa de compensação?", d > 0 ? "As pretas" : "As brancas", [d > 0 ? "As brancas" : "As pretas", "Ninguém: o material é igual"], `Brancas ${w}, pretas ${b}.`), vary: P.fen } : null; }, [14, 26]);
scan("contagem", 3, (P) => { const c = P.turn, t = pick(list(P, other(c)).filter((s) => P.at[s].type !== "k")), n = t && attackers(P.at, t, c), m = t && attackers(P.at, t, other(c)); if (!t || !n.length || !m.length || n.length + m.length < 3) return null;
  const at = { ...P.at }; [...n, ...m].filter((s) => "brqp".includes(at[s].type)).forEach((s) => delete at[s]); if (attackers(at, t, c).length + attackers(at, t, other(c)).length !== [...n, ...m].filter((s) => "nk".includes(P.at[s].type)).length) return null; // a piece behind another would change the count
  return { ...count(`Quantas peças das ${COLOR[c]} atacam a casa ${t}?`, n.length, `Atacam: ${names(n)}. Defendem: ${names(m)}.`), vary: t }; }, [18, 30]);
scan("peca-indefesa", 3, (P) => { const c = P.turn, a = list(P, other(c), "nbrq"), l = a.filter((s) => !attackers(P.at, s, other(c)).length); return a.length >= 4 && l.length === 1 ? square(`Clique na única peça das ${COLOR[other(c)]} sem defesa, sem contar peões.`, l, `${names(l)}: nenhuma outra peça a defende.`) : null; }, [16, 30]);
scan("sinais-tatica", 2, (P) => { const c = P.turn, a = list(P, other(c), "nbrq"), l = a.filter((s) => !attackers(P.at, s, other(c)).length); return a.length >= 4 && l.length === 2 ? square(`Clique numa das duas peças das ${COLOR[other(c)]} sem defesa, sem contar peões.`, l, `${names(l)}: soltas, são o primeiro sinal de um golpe.`) : null; }, [16, 30]);
scan("desenvolvimento", 4, (P) => { const c = pick(COLORS), r = c === "w" ? 1 : 8, h = ["b", "g"].filter((f) => (P.at[f + r] || {}).type === "n" && P.at[f + r].color === c).length + ["c", "f"].filter((f) => (P.at[f + r] || {}).type === "b" && P.at[f + r].color === c).length; return count(`Quantos cavalos e bispos das ${COLOR[c]} ainda estão na casa inicial?`, h, h ? `São ${h}. Cada um deles pede um lance.` : "Nenhum: todos saíram ou foram trocados."); }, [24, 32]);
scan("principios", 2, (P) => { const w = COLORS.map((c) => { const r = c === "w" ? 1 : 8; return ["b", "g", "c", "f"].filter((f) => P.at[f + r] && P.at[f + r].color === c && "nb".includes(P.at[f + r].type)).length; }); const d = w[0] - w[1]; return list(P, "w", "nb").length === list(P, "b", "nb").length && Math.abs(d) >= 2 ? { ...choice("Quem desenvolveu mais cavalos e bispos?", d < 0 ? "As brancas" : "As pretas", [d < 0 ? "As pretas" : "As brancas", "Os dois lados igual"], `Ainda em casa: ${w[0]} das brancas e ${w[1]} das pretas.`), vary: d < 0 } : null; }, [24, 32]);
const shelter = (P, c) => { const k = king(P, c), r = c === "w" ? 1 : 8; return k === "g" + r || k === "h" + r ? ["f", "g", "h"].filter((f) => { const s = f + (c === "w" ? 2 : 7); return P.at[s] && P.at[s].type === "p" && P.at[s].color === c; }).length : null; };
scan("seguranca-rei", 4, (P) => { const c = pick(COLORS), n = shelter(P, c); return n === null ? null : count(`Dos peões f, g e h das ${COLOR[c]}, quantos ainda estão na casa inicial, protegendo o rei?`, n, n === 3 ? "Os três: abrigo inteiro." : `${n} de 3. Cada um que falta deixa casas sem guarda.`); }, [18, 32]);
scan("peoes-roque", 4, (P) => { const c = pick(COLORS), n = shelter(P, c); if (n !== 2) return null; const s = pawns(P, c).filter((x) => "fgh".includes(x[0]) && R(x) !== (c === "w" ? 2 : 7)); return s.length === 1 ? square(`Clique no peão do roque das ${COLOR[c]} que já avançou.`, s, `${s[0]}: as casas ao lado dele perderam um guarda.`) : null; }, [18, 32]);
scan("casas-cor", 3, (P) => { for (const c of mix(COLORS)) { const b = list(P, c, "b"); if (b.length !== 1 || shelter(P, c) === null) continue; const d = dark(b[0]); return { ...choice(`As ${COLOR[c]} só têm um bispo. Em que cor de casa falta bispo para defender?`, d ? "Nas claras" : "Nas escuras", [d ? "Nas escuras" : "Nas claras", "Nas duas"], `O bispo de ${b[0]} anda nas casas ${d ? "escuras" : "claras"}.`), vary: d }; } return null; }, [16, 30]);
scan("casas-cor", 1, (P) => { const b = list(P, "b", "b"); return b.length === 1 && shelter(P, "b") !== null ? choice("As pretas só têm um bispo. Em que cor de casa falta bispo para defender?", dark(b[0]) ? "Nas claras" : "Nas escuras", [dark(b[0]) ? "Nas escuras" : "Nas claras", "Nas duas"], `O bispo de ${b[0]} anda nas casas ${dark(b[0]) ? "escuras" : "claras"}.`) : null; }, [16, 30]);
scan("roques-opostos", 4, (P) => { const w = king(P, "w"), b = king(P, "b"), wing = (s, r) => (R(s) !== r ? null : "gh".includes(s[0]) ? "k" : "abc".includes(s[0]) ? "q" : null), a = wing(w, 1), c = wing(b, 8); if (!a || !c) return null; return { ...choice("Os reis estão em alas opostas?", a !== c ? "Sim" : "Não, na mesma ala", [a !== c ? "Não, na mesma ala" : "Sim", "Um deles ficou no centro"], `Reis em ${w} e ${b}.`), vary: rnd() < .5 ? P.fen : a === c }; }, [18, 32]);
scan("fianqueto", 4, (P) => { const s = [["g2", "w"], ["b2", "w"], ["g7", "b"], ["b7", "b"]].filter(([x, c]) => P.at[x] && P.at[x].type === "b" && P.at[x].color === c).map(([x]) => x); return s.length && s.length < 3 ? square(s.length > 1 ? "Clique num bispo em fianqueto." : "Clique no bispo em fianqueto.", s, `${names(s)}: na grande diagonal, atrás do peão do cavalo.`) : null; }, [20, 32]);
scan("espaco", 4, (P) => { const n = COLORS.map((c) => pawns(P, c).filter((s) => (c === "w" ? R(s) >= 4 : R(s) <= 5)).length); if (Math.abs(n[0] - n[1]) < 2) return null; return { ...choice("Quem tem mais peões na própria quarta fileira ou além dela?", n[0] > n[1] ? "As brancas" : "As pretas", [n[0] > n[1] ? "As pretas" : "As brancas", "Igual"], `Brancas ${n[0]}, pretas ${n[1]}. É um bom sinal de espaço.`), vary: rnd() < .5 ? P.fen : n[0] > n[1] }; }, [20, 32]);
scan("avaliar-posicao", 2, (P) => { const f = lines(P); return f.length === 1 ? square("Primeiro fato: clique em qualquer casa da coluna aberta.", onFile(f), `Coluna ${f[0]}: sem peões.`) : null; }, [18, 28]);
scan("avaliar-posicao", 2, click(isolated, "no peão isolado", "num peão isolado", (a) => `${names(a)}: sem vizinhos, é um alvo.`, 1, 1), [18, 28]);
scan("fraquezas", 3, click((P, c) => isolated(P, c).filter((s) => !passed(P, c).includes(s) && attackers(P.at, s, other(c)).length), "no peão isolado que já está sob ataque", "num peão isolado que já está sob ataque", (a) => `${names(a)}: sem apoio de peão e atacado.`, 1, 1), [14, 28]);
scan("cor-dos-peoes", 3, (P) => { const x = COLORS.flatMap((c) => list(P, c, "b").length === 1 ? [[c, list(P, c, "b")[0]]] : []); if (!x.length) return null; const [c, b] = pick(x), n = pawns(P, c).filter((s) => dark(s) === dark(b)).length; return pawns(P, c).length > 2 ? count(`Quantos peões das ${COLOR[c]} estão na mesma cor de casa do bispo de ${b}?`, n, n ? `São ${n}: eles tapam as diagonais do próprio bispo.` : "Nenhum: o bispo está livre.") : null; }, [6, 18]);

// what mate the side not to move threatens: it is the position with the turn given back to it
const swap = (fen) => fen.replace(/ ([wb]) (\S+) \S+ /, (_, t, c) => ` ${other(t)} ${c} - `);
const threats = puzzles.filter((p) => has("mateIn1")(p) && !p.P.g.in_check()).map((p) => { const g = new Chess(), fen = swap(p.fen); return g.load(fen) ? { fen, g, by: p.P.turn, back: p.fen, rating: p.rating } : null; }).filter((x) => x && !x.g.in_check() && x.g.moves().length > 3).sort((a, b) => a.rating - b.rating);
const mates = (fen) => { const g = new Chess(fen); return g.moves({ verbose: true }).filter((m) => m.san.endsWith("#")); };
let at = 0;
for (const id of ["achar-ameaca", "achar-ameaca", "achar-ameaca", "achar-ameaca", "seguranca-rei", "profilaxia", "profilaxia", "ataque-rei"]) {
  const t = threats[at++], m = mates(t.back), to = [...new Set(m.map((x) => x.to))];
  add(id, { start: t.fen, rule: true, ...square(`As ${COLOR[t.by]} ameaçam mate em 1. Clique na casa onde a peça delas daria mate.`, to, `A ameaça é ${names([...new Set(m.map((x) => x.san))])}.`) });
}
const NEED = { "unico-lance": 2 };
for (const [id, n] of Object.entries(NEED)) {
  let got = 0;
  for (; got < n && at < threats.length; at++) {
    const t = threats[at], was = mates(t.back).map((m) => m.san), still = (g) => was.some((s) => { const m = g.move(s, { sloppy: true }); if (!m) return false; const end = g.in_checkmate(); g.undo(); return end; });
    const safe = t.g.moves({ verbose: true }).filter((m) => { const g = new Chess(t.fen); g.move(m); return !still(g) && !mates(g.fen()).length; }); // the same mate first: it is the quick answer
    if (safe.length !== 1) continue;
    add(id, { start: t.fen, rule: true, kind: "move", ask: `As ${COLOR[t.by]} ameaçam mate em 1. Só um lance das ${COLOR[t.g.turn()]} evita. Ache-o.`, accept: [safe[0].san], then: [], why: `A ameaça era ${names([...new Set(mates(t.back).map((x) => x.san))])}. ${MC.tellMove(t.g, safe[0].san)}` });
    got++;
  }
  if (got < n) console.log(`aviso: ${id} tem só ${got} de ${n} defesas`);
}

// checks: leave it in one of the three ways
const checks = mix(puzzles.filter((p) => p.P.g.in_check() && p.rating < 1500).map((p) => p.P));
for (const [way, ask, n] of [["take", "Saia do xeque capturando a peça que ataca.", 2], ["block", "Saia do xeque colocando uma peça no caminho.", 2], ["run", "Aqui só o rei resolve: saia do xeque.", 1]]) {
  let got = 0;
  for (const P of checks) {
    const k = king(P, P.turn), a = attackers(P.at, k, other(P.turn));
    if (a.length !== 1 || used.has("chk" + P.fen)) continue;
    const m = P.g.moves({ verbose: true }), by = { take: m.filter((x) => x.to === a[0]), run: m.filter((x) => x.piece === "k" && x.to !== a[0]) };
    by.block = m.filter((x) => x.piece !== "k" && !by.take.includes(x) && !x.flags.includes("e"));
    if (!by[way].length || (way === "run" && by.run.length !== m.length)) continue;
    used.add("chk" + P.fen);
    add("xeque", { start: P.fen, rule: true, kind: "move", ask, accept: by[way].map((x) => x.san), then: [], why: `Quem dá xeque é a peça de ${a[0]}.${way === "run" ? " Não há captura nem bloqueio." : ""}` });
    if (++got === n) break;
  }
}
// reading and writing moves
for (const f of [(m) => m.flags === "c" && m.piece === "n", (m) => m.san.includes("+") && m.piece === "q", (m) => /^[NR][a-h][a-h]/.test(m.san)]) { const P = boards.find((x) => !used.has("not" + x.fen) && x.g.moves({ verbose: true }).some(f)), m = P.g.moves({ verbose: true }).find(f); used.add("not" + P.fen); add("notacao", { start: P.fen, rule: true, kind: "move", ask: `Jogue o lance ${m.san}.`, accept: [m.san], then: [], why: MC.tellMove(P.g, m.san) }); }
for (const s of ["d5", "b7", "g2", "h6"]) add("coordenadas", { start: "", rule: true, ...square(`Clique na casa ${s}.`, [s], `Coluna ${s[0]}, fileira ${s[1]}.`) });
const OLD = { a: "TD", b: "CD", c: "BD", d: "D", e: "R", f: "BR", g: "CR", h: "TR" };
for (const [f, r, c] of [["f", 3, "w"], ["c", 3, "b"], ["d", 4, "b"]]) { const s = f + (c === "w" ? r : 9 - r); add("notacao-descritiva", { start: "", rule: true, ...square(`As ${COLOR[c]} jogam uma peça para ${r}${OLD[f]}. Clique nessa casa.`, [s], `Coluna ${f}, ${r}ª fileira contada do lado das ${COLOR[c]}: ${s}.`) }); }
// castling and en passant asked straight from the rules
for (const [id, flag, ask, n] of [["roque", "k", "Faça o roque curto.", 1], ["roque", "q", "Faça o roque longo.", 1], ["en-passant", "e", "Capture en passant.", 3]]) for (const P of boards.filter((x) => x.g.moves({ verbose: true }).some((m) => m.flags.includes(flag))).slice(0, n)) { const m = P.g.moves({ verbose: true }).filter((x) => x.flags.includes(flag)); add(id, { start: P.fen, rule: true, kind: "move", ask, accept: m.map((x) => x.san), then: [], why: MC.tellMove(P.g, m[0].san) }); }
scan("roque", 2, (P) => { const c = P.turn, r = c === "w" ? 1 : 8, right = P.fen.split(" ")[2].includes(c === "w" ? "K" : "k"); if (!right || P.at["f" + r] || P.at["g" + r]) return null; const bad = ["f" + r, "g" + r].filter((s) => attackers(P.at, s, other(c)).length); return { ...choice(`As ${COLOR[c]} podem fazer o roque curto agora?`, bad.length ? "Não, o rei passaria ou pararia em casa atacada" : "Sim", bad.length ? ["Sim", "Não, há uma peça no caminho"] : ["Não, o rei passaria ou pararia em casa atacada", "Não, há uma peça no caminho"], bad.length ? `Está atacada: ${names(bad)}.` : `As casas f${r} e g${r} estão livres e sem ataque.`), vary: !!bad.length }; });
// where a piece can go
for (const [id, t] of [["cavalo", "n"], ["bispo", "b"], ["torre", "r"], ["dama", "q"], ["rei", "k"]]) scan(id, 2, (P) => { const s = list(P, P.turn, t)[0], m = s && P.g.moves({ square: s, verbose: true }).map((x) => x.to); return m && m.length >= 2 && m.length <= 6 ? square(`Clique numa casa para onde ${ART[t]} de ${s} pode ir.`, [...new Set(m)], `Pode ir para ${names([...new Set(m)].sort())}.`) : null; }, [6, 18]);
scan("peao", 3, (P) => { const m = P.g.moves({ verbose: true }).filter((x) => x.piece === "p"), s = m.length && m[0].from, a = m.filter((x) => x.from === s); return s && a.some((x) => x.captured) && a.length <= 3 && !a.some((x) => x.promotion) ? square(`Clique numa casa para onde o peão de ${s} pode ir agora.`, a.map((x) => x.to), `Pode ir para ${names(a.map((x) => x.to))}: em frente se está livre, na diagonal se captura.`) : null; }, [10, 24]);

// ---------- endings made here ----------
function place(pieces, turn, ok) { // [["Q","w"]...] at random until ok(P)
  for (let i = 0; i < 200000; i++) {
    const at = {};
    for (const [t, c] of pieces) { let s; do s = sq(Math.floor(rnd() * 8), 1 + Math.floor(rnd() * 8)); while (at[s] || (t === "p" && "18".includes(s[1]))); at[s] = { type: t, color: c }; }
    const w = Object.keys(at).find((s) => at[s].type === "k" && at[s].color === "w"), b = Object.keys(at).find((s) => at[s].type === "k" && at[s].color === "b");
    if (near(w, b) || attackers(at, turn === "w" ? b : w, turn).length) continue;
    const rows = [8, 7, 6, 5, 4, 3, 2, 1].map((r) => [...FILES].map((f) => (at[f + r] ? (at[f + r].color === "w" ? at[f + r].type.toUpperCase() : at[f + r].type) : "1")).join("").replace(/1+/g, (m) => m.length)).join("/");
    const P = read(`${rows} ${turn} - - 0 1`);
    if (ok(P)) return P;
  }
  throw new Error("no position: " + pieces);
}
const W = (...t) => [["k", "w"], ["k", "b"], ...t.map((x) => [x, "w"])];
const mateNow = (P) => P.g.moves().filter((m) => m.endsWith("#"));
for (const [id, set, n, ask] of [["mate-dama", ["q"], 3, "Rei e dama: dê mate em 1."], ["mate-torre", ["r"], 3, "Rei e torre: dê mate em 1."], ["mate-dois-bispos", ["b", "b"], 4, "Dois bispos: dê mate em 1."], ["mate-bispo-cavalo", ["b", "n"], 4, "Bispo e cavalo: dê mate em 1."], ["escada", ["r", "r"], 2, "Complete a escada: mate em 1."], ["excesso-confianca", ["q", "r"], 1, "Dê mate em 1, sem afogar."]]) for (let i = 0; i < n; i++) { const P = place(W(...set), "w", (x) => /[ah18]/.test(king(x, "b")) && mateNow(x).length === 1 && (set[0] !== "b" || set[1] !== "b" || new Set(list(x, "w", "b").map(dark)).size === 2)); add(id, { start: P.fen, rule: true, kind: "move", ask, accept: mateNow(P), then: [], why: MC.tellMove(P.g, mateNow(P)[0]) }); }
const verdict = (P) => (P.g.in_checkmate() ? "Xeque-mate" : P.g.in_stalemate() ? "Afogamento: empate" : "Nenhum dos dois: ainda há lance"), V = ["Xeque-mate", "Afogamento: empate", "Nenhum dos dois: ainda há lance"];
for (const [id, set, wanted] of [["afogamento", ["q"], [1, 2, 0]], ["afogamento", ["r", "p"], [1]], ["xeque-mate", ["q", "r"], [2, 0]], ["mate-dama", ["q"], [1]], ["mate-torre", ["r"], [0]], ["excesso-confianca", ["q", "q"], [1]]]) for (const w of wanted) { const P = place(W(...set), "b", (x) => (w === 2 || /[ah18]/.test(king(x, "b"))) && verdict(x) === V[w] && (w !== 2 || x.g.moves().length === 1)); add(id, { start: P.fen, rule: true, ...choice("Vez das pretas. O que é esta posição?", V[w], V.filter((x) => x !== V[w]), w === 0 ? "Há xeque e nenhuma saída." : w === 1 ? "Não há xeque, e as pretas não têm nenhum lance legal." : `Ainda existe um lance: ${P.g.moves()[0]}.`) }); }
for (const [set, yes] of [[["b"], true], [["p"], false], [["n"], true], [["r"], false]]) { const P = place(W(...set), "w", (x) => x.g.insufficient_material() === yes && !mateNow(x).length); add("material-insuficiente", { start: P.fen, rule: true, ...choice("O que as regras dizem deste final?", yes ? "Empate automático" : "O jogo continua: o mate é possível", [yes ? "O jogo continua: o mate é possível" : "Empate automático", "Vitória das brancas na hora"], yes ? "Uma peça menor sozinha não dá mate." : set[0] === "p" ? "O peão ainda pode virar dama." : "Rei e torre dão mate.") }); }
for (const f of ["c", "e", "f"]) { const r = pick([2, 3, 4]), P = place(W("p"), "w", (x) => P0(x) && pawns(x, "w")[0] === f + r); function P0(x) { return R(king(x, "w")) <= r && R(king(x, "b")) >= 6; } const k = [-1, 0, 1].map((d) => sq(FILES.indexOf(f) + d, r + 2)); add("casas-chave", { start: P.fen, rule: true, ...square(`Clique numa das casas-chave do peão de ${f}${r}.`, k, `${names(k)}: duas fileiras à frente do peão.`) }); }
// a lone king and a running pawn, played out: the pawn only runs, the king only chases
function catches(P) { let s = pawns(P, "w")[0], k = king(P, "b"), r = R(s), white = P.turn === "w"; const goal = s[0] + 8; for (;;) { if (white) { r += r === 2 ? 2 : 1; if (r >= 8) { return near(k, goal); } } else { const f = F(k) + Math.sign(F(s) - F(k)), t = s[0] === k[0] ? r : 8; k = sq(f, R(k) + Math.sign((F(s) === F(k) ? r : t) - R(k))); if (k === s[0] + r) return true; } white = !white; } }
const inside = (P) => { const s = pawns(P, "w")[0], r = R(s) === 2 ? 3 : R(s), n = 8 - r - (P.turn === "w" ? 1 : 0), k = king(P, "b"); return Math.max(Math.abs(F(k) - F(s)), 8 - R(k)) <= n + (P.turn === "b" ? 1 : 0); };
for (const [turn, yes] of [["w", true], ["w", false], ["b", true], ["b", false]]) { const P = place(W("p"), turn, (x) => { const s = pawns(x, "w")[0], k = king(x, "b"), w = king(x, "w"); return R(s) >= 3 && R(s) <= 5 && R(w) === 1 && Math.abs(F(w) - F(s)) > 3 && R(k) >= R(s) && Math.abs(F(k) - F(s)) >= 3 && inside(x) === yes && catches(x) === yes; }); add("quadrado", { start: P.fen, rule: true, ...choice(`Vez das ${COLOR[turn]}. O rei preto alcança o peão que corre sozinho?`, yes ? "Sim, está no quadrado" : "Não, está fora do quadrado", [yes ? "Não, está fora do quadrado" : "Sim, está no quadrado", "Só se o peão parar no meio"], `O quadrado tem o lado do caminho do peão até a oitava fileira. O rei preto ${yes ? "está dentro ou entra jogando" : "fica fora"}.`) }); }

// ---------- openings ----------
const op = all.filter((c) => c.opening && c.opening.split(" ").length >= 2);
// topics that came later are made last: the exercises that already exist keep their ids, and the reader's record stays true
const LATE = ["escandinava", "alekhine", "pirc"], special = op.filter((c) => !["abertas", "fechadas", "semifechadas", ...LATE].includes(c.id)), numbered = (m) => m.map((s, i) => (i % 2 ? s : `${i / 2 + 1}. ${s}`)).join(" ");
function quiz(c) {
  const foes = mix(special.filter((x) => x !== c && !c.opening.startsWith(x.opening) && !x.opening.startsWith(c.opening))).slice(0, 2);
  add(c.id, { start: c.opening, rule: true, ...choice("Que abertura é esta?", c.name, foes.map((x) => x.name), `${numbered(c.opening.split(" "))}.`) });
  const m = c.opening.split(" "); if (m.length > 1) add(c.id, { start: "", rule: true, kind: "line", ask: `Jogue os primeiros lances: ${c.name}.`, line: m, why: `${numbered(m)}.` });
}
special.forEach(quiz);
const FAM = { abertas: ["e4 e5", "e4 e5 Nf3 Nc6", "e4 e5 f4"], semiabertas: ["e4 c5", "e4 e6 d4 d5", "e4 d5"], fechadas: ["d4 d5", "d4 d5 c4 c6", "d4 d5 Nf3 Nf6"], semifechadas: ["d4 Nf6 c4 g6", "d4 f5", "d4 Nf6 c4 e6 Nc3 Bb4"], irregulares: ["b3 e5", "f4 d5", "Nf3 d5 g3"] };
for (const [id, list_] of Object.entries(FAM)) for (const s of list_) { const o = mix(Object.keys(FAM).filter((x) => x !== id)).slice(0, 2); add(id, { start: s, rule: true, ...choice("A que família pertence esta partida?", byId[id].name, o.map((x) => byId[x].name), `${numbered(s.split(" "))}. ${byId[id].def}`) }); }
for (const [a, b] of [["Nf3 d5 d4", "d4 d5 Nf3"], ["c4 e6 Nc3 d5 d4", "d4 d5 c4 e6 Nc3"], ["d4 e6 e4", "e4 e6 d4"], ["Nf3 Nc6 e4 e5", "e4 e5 Nf3 Nc6"]]) { const f = (s) => { const g = new Chess(); s.split(" ").forEach((m) => g.move(m)); return g.fen().split(" ").slice(0, 3).join(" "); }; if (f(a) !== f(b)) throw new Error(a + " / " + b); add("transposicao", { start: "", rule: true, kind: "line", ask: `Chegue à posição de ${numbered(b.split(" "))} por outra ordem: ${numbered(a.split(" "))}.`, line: a.split(" "), why: "Outra ordem, mesma posição." }); }

for (const s of ["e4 e5 Bc4 Nc6 Qh5 Nf6", "e4 e5 Qh5 Nc6 Bc4 d6", "f3 e5 g4"]) { const P = read((() => { const g = new Chess(); s.split(" ").forEach((m) => g.move(m)); return g.fen(); })()), m = mateNow(P); add("mate-pastor", { start: s, rule: true, kind: "move", ask: `${P.turn === "w" ? "Brancas" : "Pretas"} jogam. Dê mate em 1.`, accept: m, then: [], why: MC.tellMove(P.g, m[0]) }); }

// ---------- topics that no puzzle theme covers ----------
for (const t of ["Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8", "e4 e5 Nf3 Nc6 Ng1 Nb8 Nf3 Nc6", "d4 d5 Bf4 Bf5 Bc1 Bc8 Bf4 Bf5 Bc1 Bc8 Bf4 Bf5"]) {
  const g = new Chess(), key = () => g.fen().split(" ").slice(0, 4).join(" "), seen = [key()]; t.split(" ").forEach((m) => { g.move(m); seen.push(key()); });
  const n = seen.filter((k) => k === key()).length;
  add("repeticao", { start: t, rule: true, ...choice(`${numbered(t.split(" "))}. Quantas vezes a posição do tabuleiro já apareceu?`, `${n} ${n === 1 ? "vez" : "vezes"}`, [n + 1, n === 1 ? 3 : n - 1].map((x) => `${x} ${x === 1 ? "vez" : "vezes"}`), n >= 3 ? "Três vezes com o mesmo lado a jogar: já se pode pedir empate." : `Foram ${n}. O empate só pode ser pedido na terceira.`) });
}
for (const [half, set] of [[92, ["r"]], [84, ["b", "n"]], [70, ["q"]]]) { const P = place(W(...set), "w", (x) => !x.g.in_check() && !mateNow(x).length), left = 50 - half / 2; add("cinquenta", { start: P.fen.replace("- - 0 1", `- - ${half} 90`), rule: true, ...choice(`Já foram ${half / 2} lances de cada lado sem captura e sem lance de peão. Quantos faltam para o empate poder ser pedido?`, `${left}`, [`${left * 2}`, `${left + 25}`], `São 50 de cada lado: 50 menos ${half / 2} dá ${left}. Uma captura ou um lance de peão recomeça a conta.`) }); }
scan("competicao", 2, (P) => { const m = P.g.moves({ verbose: true }), s = pick(list(P, P.turn, "nbr")), a = s && [...new Set(m.filter((x) => x.from === s).map((x) => x.to))]; return a && a.length && a.length < 5 ? square(`Peça tocada, peça jogada: você tocou ${{ n: "no cavalo", b: "no bispo", r: "na torre" }[P.at[s].type]} de ${s}. Clique numa casa para onde é obrigado a ir.`, a, `Os lances legais dessa peça vão para ${names(a)}.`) : null; }, [14, 28]);
scan("competicao", 2, (P) => { const m = P.g.moves({ verbose: true }).filter((x) => x.captured), t = m.length && m[0].to, a = m.filter((x) => x.to === t); return t && a.length < 3 && !a[0].promotion ? { kind: "move", ask: `Você tocou na peça adversária de ${t}. A regra obriga a capturá-la: jogue.`, accept: a.map((x) => x.san), then: [], why: "Peça adversária tocada tem de ser capturada, se houver captura legal." } : null; }, [14, 28]);
for (const [gap, ok] of [[3, true], [5, true], [2, false], [4, false]]) { const P = place(W("p"), "b", (x) => { const w = king(x, "w"), b = king(x, "b"); return w[0] === b[0] && R(b) - R(w) === gap + 1 && pawns(x, "w")[0][0] !== w[0]; }); add("oposicao-distante", { start: P.fen, rule: true, ...choice("Vez das pretas. As brancas têm a oposição distante?", ok ? "Sim" : "Não", [ok ? "Não" : "Sim", "Não existe à distância"], `Há ${gap} casas entre os reis na mesma coluna: número ${gap % 2 ? "ímpar" : "par"}. ${ok ? "Quem não joga tem a oposição." : "A oposição pede número ímpar."}`) }); }
for (const [f, good] of [["h", true], ["h", false], ["a", true], ["a", false]]) { const goal = f + "8", P = place(W("b", "p"), "w", (x) => pawns(x, "w")[0][0] === f && R(pawns(x, "w")[0]) < 6 && dark(list(x, "w", "b")[0]) === dark(goal) === good && R(king(x, "b")) > 6 && Math.abs(F(king(x, "b")) - F(goal)) < 3 && !x.g.in_check()); add("bispo-errado", { start: P.fen, rule: true, ...choice(`O bispo controla a casa de promoção, ${goal}?`, good ? "Sim, é o bispo certo" : "Não, é o bispo errado", [good ? "Não, é o bispo errado" : "Sim, é o bispo certo", "Depende de quem joga"], `${goal} é casa ${dark(goal) ? "escura" : "clara"}, e o bispo anda nas ${dark(list(P, "w", "b")[0]) ? "escuras" : "claras"}.`) }); }
scan("raio-x", 4, (P) => { for (const c of mix(COLORS)) for (const s of list(P, c, "brq")) for (const b of reach(P.at, s).filter((x) => P.at[x] && P.at[x].color !== c && "nbrp".includes(P.at[x].type))) { const at = { ...P.at }; delete at[b]; const t = reach(at, s).find((x) => at[x] && at[x].color !== c && !reach(P.at, s).includes(x)); if (t && "rq".includes(at[t].type)) return square(`${ART[P.at[s].type][0].toUpperCase() + ART[P.at[s].type].slice(1)} de ${s} ataca ${b}. Clique na peça que recebe o raio X, atrás dela.`, [t], `Se ${b} sair da frente, o alvo é ${ART[at[t].type]} de ${t}.`); } return null; }, [14, 28]);
scan("torre-atras", 4, (P) => { for (const c of COLORS) for (const s of passed(P, c)) { const r = list(P, "w", "r").concat(list(P, "b", "r")).filter((x) => x[0] === s[0] && ahead(c, x, s) && reach(P.at, x).includes(s)); if (r.length) return square(`Clique na torre que está atrás do peão passado de ${s}.`, r, `${r[0]}: na mesma coluna, do lado de onde o peão vem. ${P.at[r[0]].color === c ? "Apoia o avanço e ganha casas a cada passo." : "Freia o peão sem ficar presa na frente dele."}`); } return null; }, [6, 24]);
const lever = (files) => (P) => { const m = P.g.moves({ verbose: true }).filter((x) => x.piece === "p" && !x.captured && files.includes(x.to[0]) && "3456".includes(x.to[1]) && [-1, 1].some((d) => { const t = sq(F(x.to) + d, R(x.to) + up(x.color)); return t && P.at[t] && P.at[t].type === "p" && P.at[t].color !== x.color && mid.includes(t); }) && attackers(P.at, x.to, x.color).length >= attackers(P.at, x.to, other(x.color)).length); return m.length === 1 && !P.g.in_check() ? { kind: "move", ask: "Ache o avanço de peão que ataca o centro adversário e está apoiado.", accept: m.map((x) => x.san), then: [], why: `${m[0].san} ataca um peão do centro, e a casa ${m[0].to} tem apoio suficiente.` } : null; };
for (const [id, n, files] of [["ruptura-central", 3, "cdef"], ["flanco-centro", 3, "cdef"], ["pequeno-centro", 2, "cdef"]]) { const f = lever(files); scan(id, n, (P) => { if (used.has("lev" + P.fen)) return null; const x = f(P); if (x) used.add("lev" + P.fen); return x; }, [22, 32]); }
scan("superprotecao", 3, (P) => { const t = pick(mid), a = attackers(P.at, t, "w"); return P.at[t] && P.at[t].color === "w" && a.length >= 2 ? { ...count(`Quantas peças e peões brancos defendem a casa ${t}?`, a.length, `Defendem: ${names(a)}.`) } : null; }, [22, 32]);
const wing = (P, c, f) => list(P, c, "p").filter((s) => f.includes(s[0])).length;
scan("ataque-minoria", 3, (P) => { const w = wing(P, "w", "abc"), b = wing(P, "b", "abc"); return w === 2 && b === 3 || w === 3 && b === 2 ? { ...choice("Ala da dama, colunas a, b e c: quem tem a minoria?", w < b ? "As brancas" : "As pretas", [w < b ? "As pretas" : "As brancas", "Igual"], `Brancas ${w}, pretas ${b}. O lado com menos peões avança para criar uma fraqueza.`), vary: P.fen } : null; }, [18, 30]);
scan("tempestade", 3, (P) => { for (const c of COLORS) { const k = king(P, other(c)); if (!"gh".includes(k[0]) || !"abcd".includes(king(P, c)[0]) || R(k) !== (c === "w" ? 8 : 1)) continue; const a = pawns(P, c).filter((s) => "fgh".includes(s[0])).sort((x, y) => (R(y) - R(x)) * up(c)); if (a.length > 1 && R(a[0]) !== R(a[1]) && (R(a[0]) - (c === "w" ? 2 : 7)) * up(c) >= 2) return square(`Roques opostos. Clique no peão das ${COLOR[c]} mais avançado contra o rei.`, [a[0]], `${a[0]}: é ele que abre linhas primeiro.`); } return null; });
scan("rei-migra", 2, (P) => { for (const c of COLORS) { const k = king(P, c), n = Math.max(Math.abs(F(k) - 4), Math.abs(R(k) - (c === "w" ? 1 : 8))); if (list(P, c, "q").length && R(k) !== (c === "w" ? 1 : 8) && n >= 2 && R(king(P, other(c))) === (c === "w" ? 8 : 1)) return square("Um dos reis já saiu da primeira fileira dele, com damas no tabuleiro. Clique nele.", [k], `Rei em ${k}. Longe do abrigo, cada linha aberta conta.`); } return null; }, [16, 30]);
scan("sacrificio-posicional", 3, (P) => { const r = COLORS.map((c) => list(P, c, "r").length), m = COLORS.map((c) => list(P, c, "nb").length); return Math.abs(r[0] - r[1]) === 1 && r[0] - r[1] === m[1] - m[0] && list(P, "w", "q").length === list(P, "b", "q").length ? { ...choice("Torre contra peça menor. Quem entregou a qualidade?", r[0] < r[1] ? "As brancas" : "As pretas", [r[0] < r[1] ? "As pretas" : "As brancas", "Ninguém"], `Torres: ${r[0]} brancas e ${r[1]} pretas. Peças menores: ${m[0]} e ${m[1]}. Quem ficou com a peça menor precisa de compensação que dure.`), vary: P.fen } : null; }, [12, 28]);
scan("sacrificio-peao", 2, (P) => { const w = worth(P, "w"), b = worth(P, "b"), c = w < b ? "w" : "b", home = (k) => { const r = k === "w" ? 1 : 8; return ["b", "g", "c", "f"].filter((f) => P.at[f + r] && P.at[f + r].color === k && "nb".includes(P.at[f + r].type)).length; }; return Math.abs(w - b) === 1 && home(other(c)) - home(c) >= 2 && !passed(P, c).length && list(P, c, "b").length < 2 ? { ...choice(`As ${COLOR[c]} têm um peão a menos. O que receberam em troca?`, "Peças desenvolvidas antes", ["Um peão passado", "O par de bispos"], `Cavalos e bispos ainda em casa: ${home(c)} das ${COLOR[c]} e ${home(other(c))} das ${COLOR[other(c)]}.`), vary: P.fen } : null; }, [20, 32]);
scan("equilibrio", 3, (P) => { const w = worth(P, "w"), b = worth(P, "b"); return w === b && kit(P, "w") !== kit(P, "b") ? { ...choice("Some as peças. O material está igual, mesmo com peças diferentes?", "Sim, igual em pontos", ["As brancas têm mais", "As pretas têm mais"], `As duas contas dão ${w}. Peças diferentes pedem planos diferentes.`), vary: P.fen } : null; }, [12, 26]);
scan("escolher-plano", 2, (P) => { const f = lines(P, "w"); return f.length === 1 && list(P, "w", "r").length === 2 && !list(P, "w", "r").some((s) => s[0] === f[0]) ? square("Plano para as torres brancas: clique em qualquer casa da coluna semiaberta delas.", onFile(f), `Coluna ${f[0]}: sem peão branco, com peão preto como alvo.`) : null; }, [18, 30]);
scan("escolher-plano", 2, (P) => { const a = isolated(P, "b").concat(backward(P, "b")); return a.length === 1 && attackers(P.at, a[0], "w").length ? square("Plano das brancas: atacar a fraqueza. Clique no peão preto mais fraco.", a, `${a[0]}: sem apoio de outro peão e já sob ataque.`) : null; }, [18, 30]);
scan("troca-estrategica", 2, (P) => { const w = list(P, "w", "b"), b = list(P, "b", "b"); if (w.length !== 1 || b.length !== 1) return null; const same = dark(w[0]) === dark(b[0]); return { ...choice("Os dois bispos podem ser trocados um pelo outro?", same ? "Sim, andam na mesma cor" : "Não, andam em cores opostas", [same ? "Não, andam em cores opostas" : "Sim, andam na mesma cor", "Só depois de promover"], `${w[0]} é casa ${dark(w[0]) ? "escura" : "clara"}; ${b[0]}, ${dark(b[0]) ? "escura" : "clara"}.`), vary: same }; }, [12, 28]);
scan("ataque-dama", 2, (P) => { const q = (c) => list(P, c, "nbrq").filter((s) => reach(P.at, s).some((x) => "abc".includes(x[0]) && (c === "w" ? R(x) >= 6 : R(x) <= 3))).length, w = q("w"), b = q("b"); return Math.abs(w - b) >= 2 ? { ...choice("Quem tem mais peças mirando o campo adversário na ala da dama?", w > b ? "As brancas" : "As pretas", [w > b ? "As pretas" : "As brancas", "Igual"], `Peças que alcançam as três últimas fileiras nas colunas a, b e c: brancas ${w}, pretas ${b}.`), vary: w > b } : null; }, [18, 30]);
// a capture that wins a piece and loses to a mate in 1
const poison = (n) => { const o = []; for (const P of boards) { if (o.length === n) break; const bad = P.g.moves({ verbose: true }).filter((m) => m.captured && m.captured !== "p" && !attackers(P.at, m.to, other(m.color)).length); if (!bad.length || bad.length > 3 || used.has("poi" + P.fen)) continue; const hit = bad.map((m) => { const g = new Chess(P.fen); g.move(m); return [m, mates(g.fen())]; }).filter((x) => x[1].length); if (hit.length !== 1 || bad.filter((m) => m.to === hit[0][0].to).length !== 1) continue; used.add("poi" + P.fen); o.push([P, hit[0][0], hit[0][1][0].san]); } return o; };
poison(4).forEach(([P, m, end], i) => { const other_ = mix(P.g.moves({ verbose: true }).filter((x) => { if (x.san === m.san) return false; const g = new Chess(P.fen); g.move(x); return !mates(g.fen()).length; })).slice(0, 2); if (other_.length === 2) add(i < 3 ? "peca-envenenada" : "armadilha", { start: P.fen, rule: true, ...choice("Uma destas jogadas ganha uma peça e perde a partida. Qual?", m.san, other_.map((x) => x.san), `Depois de ${m.san} vem ${end}.`) }); });
for (const t of ["n", "b", "n"]) { const P = place([["k", "w"], ["k", "b"], [t, "w"], ["p", "b"]], "w", (x) => { const p = pawns(x, "b")[0]; return R(p) <= 3 && near(king(x, "b"), p) && !near(king(x, "w"), p) && attackers(x.at, p, "w").length === 1 && !x.g.in_check(); }), m = P.g.moves({ verbose: true }).filter((x) => x.captured); add("sacrificio-empate", { start: P.fen, rule: true, kind: "move", ask: "Entregue a peça pelo último peão e garanta o empate.", accept: m.map((x) => x.san), then: [], why: "Sem o peão, as pretas não têm material para dar mate." }); }

// ---------- structures ----------
const pw = (P, c, squares, none) => squares.every((s) => pawns(P, c).includes(s)) && !pawns(P, c).some((s) => none.includes(s[0]));
const STR = { "estrutura-caro": (P) => pw(P, "w", ["d4"], "e") && pw(P, "b", ["c6", "e6"], "d"), "estrutura-maroczy": (P) => pw(P, "w", ["c4", "e4"], "d") && (pw(P, "b", ["d6"], "c") || pw(P, "b", ["d7"], "c")), "estrutura-scheveningen": (P) => pw(P, "w", ["e4"], "d") && pw(P, "b", ["d6", "e6"], "c"), "estrutura-boleslavski": (P) => pw(P, "w", ["e4"], "d") && pw(P, "b", ["d6", "e5"], "c"), "estrutura-carlsbad": (P) => pw(P, "w", ["d4", "e3"], "c") && pw(P, "b", ["c6", "d5"], "e"), "estrutura-india-rei": (P) => pw(P, "w", ["c4", "d5", "e4"], "") && pw(P, "b", ["d6", "e5"], ""), "estrutura-stonewall": (P) => pw(P, "w", ["d4", "e3", "f4"], "") || pw(P, "b", ["d5", "e6", "f5"], "") };
for (const [id, f] of Object.entries(STR)) { let got = 0; for (const P of boards.concat(puzzles.map((p) => p.P))) { if (got === 3) break; if (!f(P) || used.has("str" + P.fen) || Object.keys(STR).some((k) => k !== id && STR[k](P))) continue; used.add("str" + P.fen); got++; add(id, { start: P.fen, rule: true, ...choice("Olhe só os peões do centro. Que estrutura é esta?", byId[id].name, mix(Object.keys(STR).filter((x) => x !== id)).slice(0, 2).map((x) => byId[x].name), byId[id].def) }); } if (got < 3) console.log(`aviso: ${id} tem só ${got} de 3 posições`); }

// ---------- the puzzles of the later topics ----------
const reachesBack = (p) => { const m = p.moves.find((x, i) => i % 2 === 0 && x.piece === "k" && (x.color === "w" ? R(x.to) >= 5 : R(x.to) <= 4)); return !!m; };
say("infiltracao-rei", (p) => has("pawnEndgame")(p) && first(p).piece === "k" && reachesBack(p) && p.moves.some((m, i) => i % 2 === 0 && m.piece === "k" && m.captured === "p"), 3, "Entre com o rei e ataque os peões.");
say("xeque-antes", (p) => has("rookEndgame")(p) && first(p).piece === "r" && /\+/.test(first(p).san) && !first(p).captured && p.moves.length >= 3 && p.moves[2].piece !== "r", 3, "Um xeque de torre prepara o lance seguinte.");
say("uma-diagonal", (p) => first(p).piece === "b" && !first(p).captured && [kit(p.P, "w"), kit(p.P, "b")].every((k) => k.length < 2), 3, "Ache a diagonal em que o bispo faz duas coisas.");
say("ritmo-posicao", (p) => first(p).piece === "p" && p.moves.length >= 3 && passed(p.P, p.P.turn).some((s) => (p.P.turn === "w" ? R(s) >= 6 : R(s) <= 3)) && !mate(p), 3, "Há um peão perto da promoção: a posição pede rapidez.");

// ---------- the puzzles, spread over the levels up to the one of the concept ----------
const taken = new Set();
for (const [id, rules] of Object.entries(T)) for (const [ok, n, hint] of rules) {
  const c = byId[id];
  if (!c) throw new Error("concept " + id);
  const fit = puzzles.filter((p) => !taken.has(p.id) && ok(p)).sort((a, b) => a.rating - b.rating), easy = fit.filter((p) => p.rating <= MAX[c.level]), from = easy.length >= n ? easy : fit;
  if (from.length < n) console.log(`aviso: ${id} tem só ${from.length} de ${n} puzzles`);
  const step = Math.min(from.length, 60) / n; // the easiest ones
  for (let i = 0; i < Math.min(n, from.length); i++) {
    const p = from[Math.floor(i * step)];
    taken.add(p.id);
    const m = p.moves.length > 1 ? ` Solução: ${p.sans.join(" ")}.` : "";
    const ends = mate(p) && p.moves.length === 1 ? mateNow(p.P) : [p.sans[0]];
    add(id, { start: p.fen, rule: true, kind: "move", ask: `${p.P.turn === "w" ? "Brancas" : "Pretas"} jogam. ${hint}`, accept: ends, then: p.sans.slice(1), why: `${MC.tellMove(p.P.g, p.sans[0])}${m}` });
  }
}
// ---------- board exercises of the later topics ----------
op.filter((c) => LATE.includes(c.id)).forEach(quiz);
scan("falange", 3, click((P, c) => pawns(P, c).filter((s) => "cdef".includes(s[0]) && R(s) === (c === "w" ? 4 : 5) && [-1, 1].some((d) => { const x = sq(F(s) + d, R(s)); return "cdef".includes(x[0]) && pawns(P, c).includes(x); })), "num dos peões da falange central", "num dos peões da falange central", (a) => `${names(a)}: lado a lado na mesma fileira.`, 2, 2), [16, 32]);
scan("fixar-peoes", 3, (P) => { for (const c of COLORS) { const b = list(P, c, "b"); if (b.length !== 1) continue; const a = pawns(P, other(c)).filter((s) => { const x = sq(F(s), R(s) - up(c)); return dark(s) === dark(b[0]) && P.at[x] && P.at[x].type === "p" && P.at[x].color === c; }); if (a.length === 1) return square(`As ${COLOR[c]} têm um só bispo. Clique no peão adversário que está parado por um peão e na cor desse bispo.`, a, `${a[0]}: não pode avançar e está ao alcance da cor do bispo de ${b[0]}.`); } return null; }, [8, 28]);
scan("provocacao", 3, (P) => { for (const c of COLORS) { const h = c === "w" ? 1 : 8, u = up(c), g = (f, n) => f + (h + n * u), has_ = (s) => P.at[s] && P.at[s].type === "p" && P.at[s].color === c; if (king(P, c) !== g("g", 0) || ![g("f", 1), g("g", 2), g("h", 1)].every(has_) || P.at[g("g", 1)]) continue; const a = [g("f", 2), g("h", 2)].filter((s) => !guardedByPawn(P, s, c)); if (a.length === 2) return square(`O peão das ${COLOR[c]} saiu de ${g("g", 1)} para ${g("g", 2)}. Clique numa casa que ele deixou de guardar.`, a, `O peão guardava ${names(a)}. Nenhum outro peão cobre essas casas.`); } return null; }, [12, 32]);
scan("peca-por-peoes", 3, (P) => { const q = COLORS.map((c) => list(P, c, "nb").length), n = COLORS.map((c) => pawns(P, c).length), rest = (c) => list(P, c, "rq").map((s) => P.at[s].type).sort().join(""), i = q[0] > q[1] ? 0 : 1; const more = n[1 - i] - n[i]; return Math.abs(q[0] - q[1]) === 1 && rest("w") === rest("b") && more >= 2 && more <= 4 ? { ...count(`As ${COLOR[COLORS[i]]} têm uma peça menor a mais. Quantos peões a mais têm as ${COLOR[COLORS[1 - i]]}?`, more, `São ${n[1 - i]} contra ${n[i]}. Em pontos, uma peça menor vale cerca de três peões.`), vary: P.fen } : null; }, [8, 30]);
scan("estrutura-francesa", 3, (P) => (pw(P, "w", ["d4", "e5"], "") && pw(P, "b", ["d5", "e6"], "") ? { ...choice("Olhe só os peões do centro. Que estrutura é esta?", byId["estrutura-francesa"].name, mix(Object.keys(STR)).slice(0, 2).map((x) => byId[x].name), byId["estrutura-francesa"].def), vary: P.fen } : null));
// the side to move has one piece left that can move, and every answer to the right check is a capture that stalemates
for (const [id, ask, places] of [["afogamento-defesa", "As brancas estão perdidas. Ache o lance que força o empate por afogamento.", ["8/q7/7k/p7/8/3Q3p/7P/7K", "8/6q1/7k/8/4p3/7p/4Q2P/7K", "8/1Q6/6q1/8/8/k6p/3p3P/7K"]], ["torre-louca", "Dê o xeque de torre que não pode ser capturado sem afogar o rei branco.", ["8/6R1/8/7r/7k/7p/5q1P/7K", "8/q7/8/1R6/6rk/7p/7P/7K", "8/8/8/2R5/1q4rk/7p/7P/7K"]]]) for (const s of places) {
  const fen = s + " w - - 0 1", accept = new Chess(fen).moves().filter((m) => { const g = new Chess(fen); g.move(m); const back = g.moves(); return g.in_check() && back.length && back.every((y) => { const k = new Chess(g.fen()); k.move(y); return k.in_stalemate(); }); });
  if (!accept.length) throw new Error("no stalemate: " + s);
  add(id, { start: fen, rule: true, kind: "move", ask, accept, then: [], why: "O rei preto precisa capturar. Depois disso, as brancas não têm lance e não estão em xeque: empate." });
}
const lines_ = Object.entries(out).map(([id, l]) => { if (!byId[id]) throw new Error("concept " + id); return l.map((x) => JSON.stringify({ concept: id, ...x, id: x.id })).join(",\n"); });
fs.writeFileSync(path.join(root, "data/library/treino.json"), "[\n" + lines_.join(",\n") + "\n]\n");
const n = Object.values(out).reduce((t, l) => t + l.length, 0), none = all.filter((c) => !out[c.id]).map((c) => c.id);
console.log(`${n} exercícios de tabuleiro em ${Object.keys(out).length} conceitos. Sem nenhum (${none.length}): ${none.join(", ")}`);
