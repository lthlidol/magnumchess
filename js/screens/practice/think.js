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
    $("vi-new").classList.remove("primary");
    MC.magno.card($("vi-magno"), [{ h: "Por onde começar", p: ["Não guarde o tabuleiro inteiro. Para cada lance, diga só duas coisas: que casa ficou vazia e que casa foi ocupada.", "No fim, volte às opções e descarte as que usam uma peça que saiu do lugar ou um caminho que fechou."] }], "pensa");
    setStatus("vi", "Imagine os lances. O tabuleiro não vai se mexer.", "busy");
  }

  function answerVision(o) {
    const q = V.q, ok = o === q.answer;
    [...$("vi-options").children].forEach((b) => { b.disabled = true; const right = b.textContent === q.answer; if (right) b.classList.add("on"); if (right || b.textContent === o) b.append(MC.icon(right ? "check" : "close")); });
    V.game.load(q.final);
    const mv = new Chess(q.final).move(q.answer);
    V.board.render();
    V.board.setArrow(mv.from + mv.to);
    MC.effects.answer(V.board, ok);
    if (ok) MC.profile.bump("visSolved");
    // every question is new, so the time is its id; 1, 2, 3-4, 6 and 8 moves are levels 1 to 5
    MC.profile.evidence({ id: "vis:" + Date.now(), ok, by: "vis", d: { 1: 1, 2: 2, 3: 3, 4: 3, 6: 4, 8: 5 }[q.sans.length], t: ["visao"] });
    $("vi-new").classList.add("primary");
    const g = new Chess(q.fen), told = q.sans.map((s) => { const b = new Chess(g.fen()); g.move(s); return `${s}: ${MC.tellMove(b, s)}`; });
    MC.magno.card($("vi-magno"), [{ h: "O que mudou no tabuleiro", ol: told },
      { h: `Por que ${q.answer}`, p: [`${MC.tellMove(new Chess(q.final), q.answer)} O caminho está livre na posição final.`] },
      ...(ok ? [] : [{ h: `Por que não ${o}`, p: [`Na posição final nenhuma peça da vez consegue fazer ${o}. Procure no tabuleiro a peça que o faria: ou ela saiu de lá, ou algo fechou o caminho.`] }]),
      { h: "Na sua partida", p: ["Antes de calcular longe, faça isto com dois lances: casa que esvazia, casa que enche. Quando os dois saírem sem esforço, passe a três."] }], ok ? "feliz" : "calmo");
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
    C.p = pick(MC.nearMe(pool));
    C.shown.load(C.p.fen);
    C.game.load(C.p.fen);
    C.idx = 0; C.sans = []; C.over = false;
    C.board.sel = null;
    C.board.flip = C.game.turn() === "b";
    C.board.setLastMove(null);
    C.board.render();
    $("ca-line").textContent = "";
    $("ca-empty").hidden = false;
    $("ca-new").classList.remove("primary");
    MC.magno.card($("ca-magno"), MC.explain.before(MC.explain.asExercise(C.p)), "pensa");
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
    if (!r.ok) return endCalc(false, `${r.sans[0]} não resolve.`, { missed: r.sans[0], fen: C.game.fen(), want: MC.sanOf(C.game.fen(), C.p.solution[C.idx]) });
    C.idx = r.idx;
    C.sans.push(...r.sans);
    showLine();
    if (r.done) return endCalc(true, "Linha completa!");
    MC.sound.fx("step");
    setStatus("ca", "Certo. O adversário respondeu; continue de cabeça.", "busy");
  }

  function endCalc(ok, msg, slip) {
    C.over = true;
    MC.effects.answer(C.board, ok);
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
    $("ca-new").classList.add("primary");
    MC.magno.card($("ca-magno"), MC.explain.puzzle(C.p, { ...slip, played: C.sans }), ok ? "feliz" : "calmo");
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
  // One block for each development level. Every answer is saved, so the test can stop and go on another day.
  const D = { board: null, ex: null, x: null, puzzles: [], block: 0 };
  const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text || ""; return e; };
  const answers = () => { const d = MC.profile.get().diag; return d && d.answers ? d.answers : []; };
  const nextBlock = () => [1, 2, 3, 4].find((b) => MC.skills.question(answers(), b, D.puzzles)) || 0;

  function ask() {
    const S = MC.skills, x = S.question(answers(), D.block, D.puzzles);
    if (!x) { endBlock(); return; }
    D.x = x.puzzle ? MC.library.fromPuzzle(x.puzzle, MC.library.taskOf(x.puzzle)) : x;
    D.ex.load(D.x);
    $("di-skip").disabled = false;
    const t = S.tally(answers()), comps = S.list.filter((c) => c.level === D.block && S.measurable(c));
    const done = comps.reduce((n, c) => n + Math.min(S.MIN, t[c.id] ? t[c.id].n : 0), 0);
    $("di-meta").textContent = `Bloco ${D.block} de 4, ${S.levels[D.block - 1].title.toLowerCase()}: ${Math.round((100 * done) / (comps.length * S.MIN))}% feito.`;
  }

  // no feedback per question: it is a test, and answers would teach the next ones
  function answered(ok, ms) {
    const x = D.x, p = x.puzzle, d = MC.profile.get().diag;
    const e = p ? { id: p.id, ok, by: "diag", d: MC.ratingLevel(p.rating), t: p.themes } : { id: x.id, ok, by: "lib" };
    MC.profile.set("diag", { ...d, answers: [...d.answers, { at: Date.now(), ...e }] });
    if (p) { MC.profile.rate(p.themes, p.rating, ok); MC.profile.evidence(e); } else MC.library.record(x, ok, ms); // a miss comes back in the review
    ask();
  }

  function startBlock() {
    const d = MC.profile.get().diag;
    if (!d || !d.answers || d.end) MC.profile.set("diag", { at: Date.now(), end: 0, answers: [] });
    D.block = nextBlock();
    $("di-start").hidden = true;
    $("di-skip").hidden = false;
    $("di-result").replaceChildren();
    ask();
    MC.effects.scene("stage", `Bloco ${D.block} de 4`, MC.skills.levels[D.block - 1].title);
  }

  function endBlock() {
    MC.effects.scene("stageEnd", "Bloco concluído", `${D.block} de 4`);
    D.block = 0;
    D.x = null;
    if (!nextBlock()) MC.profile.set("diag", { ...MC.profile.get().diag, end: Date.now() });
    renderDiag();
    scrollTo(0, 0);
  }

  function renderDiag() {
    const S = MC.skills, d = MC.profile.get().diag, box = $("di-result"), next = nextBlock(), open = d && d.answers && !d.end;
    D.board.opts.interactive = false;
    D.board.opts.onSquare = null;
    $("di-opts").replaceChildren();
    $("di-skip").hidden = true;
    $("di-start").hidden = false;
    $("di-start").textContent = !open ? (d && d.end ? "Fazer de novo" : "Começar") : answers().length ? `Continuar: bloco ${next} de 4` : "Começar";
    $("di-ask").textContent = d && d.end ? `Diagnóstico concluído em ${new Date(d.end).toLocaleDateString("pt-BR")}.` : open && answers().length ? `${MC.notes.times(answers().length, "resposta salva", "respostas salvas")}. Continue agora ou outro dia.` : "Cerca de 40 perguntas em 4 blocos. A dificuldade se ajusta às suas respostas, e você pode parar e continuar depois.";
    $("di-meta").textContent = "";
    setStatus("di", "", "");
    box.replaceChildren();
    if (!d || !d.answers || !d.answers.length) return;

    const t = S.tally(d.answers), rank = S.ranking().filter((r) => t[r.c.id]);
    box.append(el("h2", "", d.end ? "Seu perfil" : "Resultado até aqui"));
    if (d.end) {
      const names = (l) => l.map((r) => r.c.name.toLowerCase()).join(", ");
      const strong = rank.filter((r) => r.st.score >= 40).slice(0, 3), weak = rank.filter((r) => r.st.score < 70 && !strong.includes(r)).slice(-3).reverse();
      if (strong.length) box.append(el("p", "", `Pontos fortes: ${names(strong)}.`));
      if (weak.length) box.append(el("p", "", `Mais a melhorar: ${names(weak)}.`));
    }
    const list = el("div", "library");
    S.list.filter((c) => t[c.id]).forEach((c) => {
      list.append(MC.skillItem(c), el("p", "note", `Neste diagnóstico: ${t[c.id].ok} de ${t[c.id].n} certas.`));
    });
    box.append(list, el("p", "note", "As notas são estimadas e juntam o diagnóstico com o que você já tinha respondido. Só ficam comprovadas com estudo em vários dias."));
    if (!d.end) return;
    const plan = el("ol", "plan");
    S.recommend().forEach((r) => { const li = el("li", ""), b = el("button", "item"), s = el("span", "", r.c.name); s.append(el("small", "", r.why)); b.append(s); b.onclick = () => MC.goTo("competencias/" + r.c.id); li.append(b); plan.append(li); });
    box.append(el("h2", "", "Por onde começar"), plan, el("h2", "", "Tempo e emoções"), el("p", "note", "Exercícios não mostram os seus hábitos. Responda sobre as suas partidas: não muda a nota nem é avaliação psicológica."), ...S.list.filter((c) => c.habits).map(MC.habits));
  }

  MC.initDiag = async function () {
    if (!D.board) {
      D.board = new MC.Board($("di-board"), $("di-arrowLayer"), { getGame: () => new Chess(), interactive: false, choosePromo: true });
      D.board.render();
      $("di-start").onclick = startBlock;
      $("di-skip").onclick = () => D.ex.skip();
    }
    if (!D.ex) {
      $("di-start").disabled = true;
      try { await MC.library.load(); } catch (e) { $("di-ask").textContent = "Não foi possível carregar as perguntas. Verifique a internet e abra a tela de novo."; return; }
      D.puzzles = await MC.puzzlesReady;
      D.ex = D.ex || MC.exercisePlayer("di", D.board, answered, true);
      $("di-start").disabled = false;
    }
    if (!D.block) renderDiag();
  };
})(window.MC);
