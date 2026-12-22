"use strict";
// Inteligência: blindfold visualisation, calculation on a frozen board, diagnostic.
(function (MC) {
  const $ = MC.$;
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const setStatus = (pre, t, cls) => { $(pre + "-status").textContent = t; $(pre + "-dot").className = "dot" + (cls ? " " + cls : ""); };
  // "3. Nf3 Nc6 4. Bb5" starting from the side to move in `fen`
  function moveText(fen, sans) {
    const f = fen.split(" ");
    let n = +f[5], white = f[1] === "w";
    return sans.map((s, i) => {
      const t = white ? `${n}. ${s}` : (i === 0 ? `${n}… ${s}` : s);
      if (!white) n++;
      white = !white;
      return t;
    }).join(" ");
  }
  MC.moveText = moveText;

  // ---------- Visualização ----------
  // "Nbd2" and "Nd2" are the same idea: compare piece + target (pawns keep their file)
  const moveKey = (m) => (m.piece === "p" ? m.from[0] : m.piece) + m.to;
  const label = (m) => m.san.replace(/[+#]/, "");

  function randomPath(tree) {
    const path = [];
    for (let node = tree; Object.keys(node).length;) { const m = pick(Object.keys(node)); path.push(m); node = node[m]; }
    return path;
  }
  const movesAlong = (path, side) => {
    const g = new Chess(), out = [];
    path.forEach((san) => { if (g.turn() === side) out.push(...g.moves({ verbose: true })); g.move(san); });
    return out;
  };

  // Question from a real opening line: position, `n` unseen plies, then four moves of
  // which one is legal. It was impossible at the start; the wrong ones were legal earlier.
  MC.makeVision = function (tree, n) {
    for (;;) {
      const path = randomPath(tree);
      if (path.length < n + 2) continue;
      const start = 2 + ((Math.random() * (path.length - n - 1)) | 0);
      const g = new Chess();
      path.slice(0, start).forEach((m) => g.move(m));
      const fen = g.fen(), sans = path.slice(start, start + n);
      sans.forEach((m) => g.move(m));

      const legal = g.moves({ verbose: true }), now = new Set(legal.map(moveKey));
      // what this side could already do when it last had the move on the visible board
      const base = new Chess();
      path.slice(0, n % 2 ? start - 1 : start).forEach((m) => base.move(m));
      const before = new Set(base.moves({ verbose: true }).map(moveKey));
      const fresh = legal.filter((m) => !before.has(moveKey(m)));
      if (!fresh.length) continue;
      const answer = label(pick(fresh));

      const stale = [...shuffle(movesAlong(path.slice(0, start + n), g.turn())), ...shuffle(movesAlong(randomPath(tree), g.turn()))];
      const wrong = [...new Set(stale.filter((m) => !now.has(moveKey(m))).map(label))].slice(0, 3);
      if (wrong.length < 3) continue;
      return { fen, sans, answer, options: shuffle([answer, ...wrong]), final: g.fen() };
    }
  };

  const V = { board: null, game: new Chess(), q: null };

  async function newVision() {
    let tree;
    try { tree = await MC.loadTree(); } catch (e) { setStatus("vi", "Não foi possível carregar as posições.", "err"); return; }
    const q = (V.q = MC.makeVision(tree, +$("vi-n").value));
    V.game.load(q.fen);
    V.board.setLastMove(null);
    V.board.render();
    $("vi-moves").textContent = moveText(q.fen, q.sans);
    $("vi-ask").textContent = `Depois desses lances, qual destes as ${new Chess(q.final).turn() === "w" ? "brancas" : "pretas"} podem jogar?`;
    const box = $("vi-options");
    box.innerHTML = "";
    q.options.forEach((o) => {
      const b = document.createElement("button");
      b.className = "item";
      b.textContent = o;
      b.onclick = () => answerVision(o);
      box.appendChild(b);
    });
    setStatus("vi", "Imagine os lances. O tabuleiro não vai se mexer.", "busy");
  }

  function answerVision(o) {
    const q = V.q, ok = o === q.answer;
    [...$("vi-options").children].forEach((b) => { b.disabled = true; if (b.textContent === q.answer) b.classList.add("on"); });
    V.game.load(q.final);
    const mv = new Chess(q.final).move(q.answer);
    V.board.render();
    V.board.setArrow(mv.from + mv.to);
    if (ok) MC.profile.bump("visSolved");
    // every question is new, so the time is its id; 1, 2, 3-4, 6 and 8 moves are levels 1 to 5
    MC.profile.evidence({ id: "vis:" + Date.now(), ok, by: "vis", d: { 1: 1, 2: 2, 3: 3, 4: 3, 6: 4, 8: 5 }[q.sans.length], t: ["visao"] });
    setStatus("vi", ok ? "Certo! Esta é a posição final." : `O lance possível era ${q.answer}. Esta é a posição final.`, ok ? "ok" : "err");
  }

  MC.initVision = function () {
    if (V.board) return;
    V.board = new MC.Board($("vi-board"), $("vi-arrowLayer"), { getGame: () => V.game, interactive: false });
    $("vi-new").onclick = () => { V.board.setArrow(null); newVision(); };
    $("vi-n").onchange = $("vi-new").onclick;
    newVision();
  };

  // ---------- Cálculo ----------
  const C = { board: null, shown: new Chess(), game: new Chess(), p: null, idx: 0, sans: [], over: true };

  async function newCalc() {
    const pool = (await MC.puzzlesReady).filter((p) => p.solution.length >= 3);
    if (!pool.length) { setStatus("ca", "Não foi possível carregar os exercícios.", "err"); return; }
    C.p = pick(pool);
    C.shown.load(C.p.fen);
    C.game.load(C.p.fen);
    C.idx = 0; C.sans = []; C.over = false;
    C.board.sel = null;
    C.board.flip = C.game.turn() === "b";
    C.board.setLastMove(null);
    C.board.render();
    $("ca-line").textContent = "";
    $("ca-empty").hidden = false;
    setStatus("ca", `${C.game.turn() === "w" ? "Brancas" : "Pretas"} jogam. São ${(C.p.solution.length + 1) / 2} lances seus.`, "busy");
  }

  function showLine() { $("ca-line").textContent = moveText(C.p.fen, C.sans); $("ca-empty").hidden = true; }

  function onCalcSquare(sq) {
    if (C.over) return;
    const from = C.board.sel;
    C.board.sel = from ? null : sq;
    C.board.render();
    if (!from || from === sq) return;
    const r = MC.stepLine(C.game, C.p.solution, C.idx, from, sq);
    if (!r) { setStatus("ca", `${from}–${sq} é ilegal na posição imaginada.`, "err"); return; }
    if (!r.ok) return endCalc(false, `${r.sans[0]} não resolve.`);
    C.idx = r.idx;
    C.sans.push(...r.sans);
    showLine();
    if (r.done) return endCalc(true, "Linha completa!");
    setStatus("ca", "Certo. O adversário respondeu; continue de cabeça.", "busy");
  }

  function endCalc(ok, msg) {
    C.over = true;
    if (!MC.srs.state(C.p.id)) MC.profile.rate(C.p.themes, C.p.rating, ok);
    MC.srs.record(C.p.id, ok);
    MC.profile.evidence({ id: C.p.id, ok, by: "calc", d: MC.ratingLevel(C.p.rating), t: ["calculo", ...C.p.themes] });
    if (ok) MC.profile.bump("calcSolved");
    else {
      for (; C.idx < C.p.solution.length; C.idx++) {
        const u = C.p.solution[C.idx];
        C.sans.push(C.game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" }).san);
      }
    }
    showLine();
    C.shown.load(C.game.fen());
    C.board.render();
    setStatus("ca", msg + (ok ? "" : " Veja a linha completa."), ok ? "ok" : "err");
  }

  MC.initCalc = function () {
    if (C.board) return;
    C.board = new MC.Board($("ca-board"), null, { getGame: () => C.shown, interactive: false, onSquare: onCalcSquare });
    C.board.render();
    $("ca-new").onclick = newCalc;
    $("ca-solve").onclick = () => { if (!C.over) endCalc(false, "Sem problema."); };
    newCalc();
  };

  // ---------- Diagnóstico ----------
  const AREAS = [
    { title: "Mate em 1", theme: "mateIn1", skill: "padroes" },
    { title: "Peças penduradas", theme: "hangingPiece", skill: "visao" },
    { title: "Garfo", theme: "fork", skill: "padroes" },
    { title: "Cravada", theme: "pin", skill: "padroes" },
    { title: "Mate em 2", theme: "mateIn2", skill: "calculo" },
    { title: "Finais", skill: "finais" },
  ];
  const PER_AREA = 2;
  const D = { board: null, game: new Chess(), qs: [], i: 0, idx: 0, score: [], over: true };

  async function startDiag() {
    const all = await MC.puzzlesReady;
    if (!all.length) { setStatus("di", "Não foi possível carregar as perguntas.", "err"); return; }
    const used = new Set();
    D.qs = AREAS.flatMap((a, area) => {
      const pool = a.theme ? all.filter((p) => p.themes.includes(a.theme) && !used.has(p.id)) : MC.ENDGAMES;
      return shuffle(pool).slice(0, PER_AREA).map((p) => { used.add(p.id); return { p, area }; });
    });
    D.score = AREAS.map(() => 0);
    D.i = 0;
    D.over = false;
    $("di-start").textContent = "Recomeçar";
    $("di-result").innerHTML = "";
    showQuestion();
  }

  function showQuestion() {
    const { p } = D.qs[D.i];
    D.game.load(p.fen);
    D.idx = 0;
    D.board.sel = null;
    D.board.opts.interactive = true;
    D.board.flip = D.game.turn() === "b";
    D.board.setLastMove(null);
    D.board.render();
    $("di-skip").disabled = false;
    setStatus("di", `Pergunta ${D.i + 1} de ${D.qs.length}. ${D.game.turn() === "w" ? "Brancas" : "Pretas"} jogam: ache o melhor lance.`, "busy");
  }

  function onDiagMove(from, to) {
    const r = MC.stepLine(D.game, D.qs[D.i].p.solution, D.idx, from, to);
    if (!r) return false;
    if (!r.ok) { answered(false); return true; }
    D.idx = r.idx;
    D.board.setLastMove(r.last);
    if (r.done) answered(true);
    else setStatus("di", "Certo. Continue a sequência.", "busy");
    return true;
  }

  // no feedback per question: it is a test, and answers would teach the next ones
  function answered(ok) {
    const { p, area } = D.qs[D.i];
    if (ok) D.score[area]++;
    MC.profile.rate(p.themes, p.rating, ok);
    MC.profile.evidence({ id: p.id, ok, by: "diag", d: MC.ratingLevel(p.rating), t: AREAS[area].theme ? p.themes : ["finais"] });
    if (++D.i < D.qs.length) return showQuestion();
    D.over = true;
    D.board.opts.interactive = false;
    $("di-skip").disabled = true;
    MC.profile.set("diag", { at: Date.now(), areas: AREAS.map((a, i) => ({ title: a.title, ok: D.score[i], n: PER_AREA })) });
    setStatus("di", "Diagnóstico concluído.", "ok");
    renderDiag();
  }

  function renderDiag() {
    const box = $("di-result"), d = MC.profile.get().diag;
    box.innerHTML = "";
    if (!d) return;
    const add = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; box.appendChild(e); return e; };
    add("h2", "", "Resultado de " + new Date(d.at).toLocaleDateString("pt-BR"));
    d.areas.forEach((a) => add("div", "area " + (a.ok === a.n ? "ok" : a.ok ? "warn" : "err"), `${a.title}: ${a.ok}/${a.n}`));
    add("p", "note", `Elo de treino estimado: ${MC.profile.get().elo.r}. É aproximado: são só ${PER_AREA} perguntas por área.`);
    const min = Math.min(...d.areas.map((a) => a.ok / a.n));
    if (min === 1) { add("p", "", "Nenhuma fraqueza nesta amostra. Treine cálculo e mate em 3."); return; }
    const weak = AREAS[d.areas.findIndex((a) => a.ok / a.n === min)];
    add("p", "", `Comece por: ${weak.title}.`);
    add("button", "primary", "Estudar agora").onclick = () => MC.goTo("competencias/" + weak.skill);
  }

  MC.initDiag = function () {
    if (!D.board) {
      D.board = new MC.Board($("di-board"), null, { getGame: () => D.game, onMove: onDiagMove, interactive: false });
      D.board.render();
      $("di-start").onclick = startDiag;
      $("di-skip").onclick = () => answered(false);
      $("di-skip").disabled = true;
      setStatus("di", `${AREAS.length * PER_AREA} perguntas, uma tentativa cada.`, "");
    }
    if (D.over) renderDiag();
  };
})(window.MC);
