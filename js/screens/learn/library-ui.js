"use strict";
// Screens of the Biblioteca: list with filters, concept page and Desafios.
(function (MC) {
  const $ = MC.$, L = MC.library;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const NEAR = 50; // centipawns: a move this close to the best one is as good; short searches vary by about that much
  // Stockfish's opinion on a move outside the answer list. No answer in 6 s = not good.
  async function asGood(fen, after) {
    if (after.in_checkmate()) return true;
    const ask = (f) => Promise.race([MC.engine.analyze(f, { movetime: 400 }), new Promise((r) => setTimeout(r, 6000, {}))]);
    const uci = (await ask(fen)).bestmove, best = new Chess(fen);
    if (!uci || !best.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })) return false;
    if (best.fen() === after.fen()) return true;
    if (best.in_checkmate()) return false;
    // both seen with the opponent to move: the score of a position and the score after a move are not comparable
    const value = async (g) => { const top = g.in_draw() ? { cp: 0 } : (await ask(g.fen())).top; return top ? -MC.toWhiteCp(top, "w") : null; };
    const a = await value(best), b = await value(after);
    return a !== null && b !== null && a - b <= NEAR;
  }
  MC.asGood = asGood;
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const FAIL = "Não foi possível carregar a biblioteca. Verifique a internet e abra a tela de novo.";
  const STATES = { novo: "não iniciado", estudando: "em estudo", rever: "hora de rever", dominado: "dominado" };
  const DISC = { novo: "s0", estudando: "s1", rever: "s1", dominado: "s2" };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // ---------- One exercise on a board: move, square, choice, line (every move of a sequence, by heart) or order (its moves, shuffled) ----------
  // p = id prefix of the screen; onDone(ok, ms) runs when the exercise ends
  // E.onMiss, if set, runs after each wrong answer
  // test = one try, nothing revealed and nothing recorded here (Diagnóstico)
  function player(p, board, onDone, test) {
    const E = { x: null, game: new Chess(), step: 0, help: 0, failed: false, done: true, checking: false, t0: 0 };
    const say = (t, cls) => { $(p + "-status").textContent = t; $(p + "-dot").className = "dot " + cls; };
    const buttons = () => {
      if (test) return;
      $(p + "-hint").disabled = $(p + "-solve").disabled = E.done;
    };

    const X = MC.explain, card = (list, mood) => MC.magno.card($(p + "-magno"), list, mood);
    const bar = () => { const b = $(p + "-bar"); if (b) { b.hidden = !E.x.line; b.firstElementChild.style.setProperty("--v", E.x.line ? (100 * E.step) / E.x.line.length : 0); } };
    const time = () => Math.min(Date.now() - E.t0, 300000); // a forgotten tab is not study time
    E.load = function (x) {
      if (!test && !E.done && (E.failed || E.help)) L.record(E.x, false, time()); // left after a miss: it still counts
      Object.assign(E, { x, game: x.stars ? L.solo(x.start) : L.game(x.start), step: 0, help: 0, failed: false, shown: false, done: false, checking: false, t0: Date.now(), slip: null });
      E.from = E.game.history().length; // moves that only set the position up
      Object.assign(board.opts, { getGame: () => E.game, interactive: x.kind === "move" || x.kind === "line" || x.kind === "stars", onMove: x.stars ? fetchStar : onMove, onSquare: x.kind === "square" ? onSquare : null });
      board.sel = board.hint = null;
      board.marks = [];
      board.stars = x.stars || [];
      board.flip = E.game.turn() === "b";
      board.setLastMove(null);
      board.setArrow(null);
      board.render();
      $(p + "-ask").textContent = x.ask;
      // the right option comes first in the file, so shuffle
      const order = x.kind === "choice" ? x.options.map((o, i) => ({ o, i, r: Math.random() })).sort((a, b) => a.r - b.r) : [];
      $(p + "-opts").replaceChildren(...order.map(({ o, i }) => { const b = button("item", o, () => choose(b, i)); b.dataset.i = i; return b; }));
      if (x.kind === "order") $(p + "-opts").replaceChildren(...x.line.map((s) => ({ s, r: Math.random() })).sort((a, b) => a.r - b.r).map(({ s }) => { const b = button("item", s, () => pickMove(b, s)); return b; }));
      $(p + "-opts").classList.toggle("moves", x.kind === "order");
      say(x.idea ? "Pergunta sobre a ideia. O tabuleiro só ilustra." : { move: "Faça o lance no tabuleiro.", square: "Clique na casa.", choice: "Escolha uma resposta.", line: `Jogue os ${x.line && x.line.length} lances, um lado e depois o outro.`, order: "Clique nos lances, na ordem em que acontecem.", stars: "Toque na peça e depois na casa." }[x.kind], "busy");
      bar();
      buttons();
      certainty();
      if (!test) card(X.before(x, p === "co"), "pensa"); // in Desafios the name of the topic would give the answer away
    };
    // now and then, before the answer: is it knowledge or a guess? Answering is optional and changes no score
    function certainty() {
      const old = $(p + "-opts").parentNode.querySelector(".sure");
      if (old) old.remove();
      E.sure = "";
      if (test || p === "li" || Math.random() > 1 / 3) return; // the lesson keeps one question on the screen
      const box = el("div", "sure chips"), chips = [["certeza", "Tenho certeza"], ["acho", "Acho que sei"], ["chute", "Vou chutar"]].map(([k, t]) => { const b = button("chip", t, () => { E.sure = k; chips.forEach((c) => { c.classList.toggle("on", c === b); c.setAttribute("aria-pressed", c === b); }); }); b.setAttribute("aria-pressed", "false"); return b; });
      box.append(el("span", "note", "Quanta certeza você tem?"), ...chips);
      $(p + "-opts").before(box);
    }
    function weigh(ok) {
      if (!E.sure) return;
      const all = MC.profile.get().sure, s = all[E.sure] || { ok: 0, n: 0 };
      MC.profile.set("sure", { ...all, [E.sure]: { ok: s.ok + ok, n: s.n + 1 } });
      E.sure = "";
    }

    function endTest(ok, given = "") {
      E.done = true;
      board.opts.interactive = false;
      board.opts.onSquare = null;
      MC.sound.fx("step"); // the same for right and wrong
      onDone(ok, time(), given);
      return ok;
    }
    function miss(text, given) { if (test) return endTest(false, given); E.failed = true; say(text, "err"); if (given) { E.slip = { missed: given, fen: E.game.fen(), want: wanted()[0] }; card(E.said = X.miss(E.x, E.slip.fen, given, E.slip.want), "pensa"); } MC.effects.answer(board, false); if (E.onMiss) E.onMiss(); return false; }

    function finish(late, given) {
      if (test) return endTest(true, given);
      const ok = !E.failed && !E.help;
      E.done = true;
      if (!E.shown) MC.effects.answer(board, true);
      board.opts.interactive = false;
      board.opts.onSquare = null;
      board.hint = null;
      board.setArrow(null);
      board.render();
      weigh(ok);
      const r = L.record(E.x, ok, time());
      const again = E.x.puzzle || E.x.step || E.x.stars ? "" : !r.counted ? " Já contou: a próxima revisão vale de novo." : r.days ? ` Volta em ${plural(r.days, "dia", "dias")}.` : " Fica marcado para rever.";
      say(`${ok ? "Certo!" : late ? "O tempo acabou." : "Resposta mostrada ou com ajuda."}${again}`, ok ? "ok" : "");
      card(X.after(E.x, { ...E.slip, played: E.x.kind === "move" ? E.game.history().slice(E.from) : null }), ok ? "feliz" : "calmo");
      buttons();
      onDone(ok, time());
      return true;
    }

    const wanted = () => (E.x.line ? [E.x.line[E.step]] : E.x.kind !== "move" ? [E.x.kind === "choice" ? E.x.options[E.x.right] : ""] : E.step ? [E.x.then[E.step * 2 - 1]] : E.x.accept);
    // one more move of a line is on the board: say what it does, then wait for the next
    function along(before, mv) {
      board.setLastMove(mv);
      E.step++;
      board.setArrow(null);
      board.setHint(null);
      bar();
      if (E.step === E.x.line.length) return finish();
      MC.sound.fx("step");
      say(`${E.step} de ${E.x.line.length}. ${MC.tellMove(before, mv.san)}`, "busy");
      return true;
    }
    // a move of the line that comes later is not a mistake of idea, only of order
    const later = (san) => E.x.kind === "line" && E.x.line.slice(E.step).includes(san);
    function pickMove(b, san) {
      if (E.done) return;
      if (san !== wanted()[0]) { miss(`${san} não é o ${E.step + 1}º lance. Tente outro.`, san); return; }
      const before = new Chess(E.game.fen());
      b.disabled = true;
      b.classList.add("on");
      b.append(el("span", "count", `${E.step + 1}º`));
      along(before, E.game.move(san));
    }
    function advance(given) { // after a right move: play the reply, or end
      const reply = E.x.then[E.step * 2];
      if (E.game.in_checkmate() || !reply) return finish(false, given);
      board.setLastMove(E.game.move(reply));
      E.step++;
      board.setArrow(null);
      board.setHint(null);
      say(`Certo. A resposta foi ${reply}. Continue.`, "busy");
      return true;
    }
    function onMove(from, to, promotion) {
      if (E.done || E.checking) return false;
      const fen = E.game.fen(), mv = E.game.move({ from, to, promotion });
      if (!mv) return false;
      if (!wanted().includes(mv.san) && !(E.game.in_checkmate() && wanted()[0].endsWith("#"))) {
        const after = new Chess(E.game.fen());
        E.game.undo();
        if (later(mv.san)) { say(`${mv.san} faz parte da sequência, mas vem depois. Não contou como erro.`, "busy"); return false; }
        if (E.x.line) return miss(`${mv.san} não é o ${E.step + 1}º lance. Tente de novo.`, mv.san);
        if (E.x.rule || E.x.puzzle) return miss(`${mv.san} não é a resposta. Tente de novo.`, mv.san); // these have a single answer
        judge(fen, mv.san, after);
        return false;
      }
      if (E.x.line) return along(new Chess(fen), mv);
      board.setLastMove(mv);
      return advance(mv.san);
    }
    // stars: every move of the piece is good; the last star ends it
    function fetchStar(from, to) {
      if (E.done) return false;
      const mv = E.game.moves({ square: from, verbose: true }).find((m) => m.to === to);
      if (!mv) return false;
      E.game.move(mv);
      const fen = E.game.fen().split(" ");
      fen[1] = "w"; fen[3] = "-"; // no opponent: the turn comes back
      E.game = L.solo(fen.join(" "));
      E.step++;
      board.setLastMove(mv);
      board.setArrow(null);
      board.hint = null;
      const n = board.stars.length;
      board.stars = board.stars.filter((s) => s !== to);
      if (!board.stars.length) return finish();
      if (board.stars.length < n) MC.sound.fx("combo");
      say(board.stars.length === 1 ? "Falta uma estrela." : `Faltam ${board.stars.length} estrelas.`, "busy");
      return true;
    }
    // a good move that is not the answer must not count as a mistake
    async function judge(fen, san, after) {
      const x = E.x;
      E.checking = true;
      say(`Conferindo ${san}…`, "busy");
      MC.magno.think(true);
      const good = await asGood(fen, after).catch(() => false);
      MC.magno.think(false);
      if (E.x !== x || !E.checking) return; // another exercise was opened
      E.checking = false;
      if (E.done || E.game.fen() !== fen) return; // the answer was shown meanwhile
      if (good) say(`${san} também é um bom lance, mas o exercício pede outra ideia. Não contou como erro.`, "busy");
      else miss(`${san} não é a resposta. Tente de novo.`, san);
    }
    function onSquare(sq) {
      if (E.done) return;
      if (!E.x.squares.includes(sq)) return miss(`${sq} não é a casa pedida. Tente de novo.`, sq);
      board.marks = E.x.squares;
      finish(false, sq);
    }
    function choose(b, i) {
      if (E.done) return;
      if (test) { endTest(i === E.x.right, E.x.options[i]); return; }
      if (i !== E.x.right) { b.disabled = true; b.append(MC.icon("close")); miss("Não é essa. Tente de novo.", E.x.options[i]); return; }
      mark();
      finish();
    }
    function mark() { $(p + "-opts").querySelectorAll("button").forEach((b) => { const right = +b.dataset.i === E.x.right; b.classList.toggle("on", right); b.disabled = !right; if (right) b.appendChild(MC.icon("check")); }); }

    E.hint = function () {
      if (E.done) return; // also before the first exercise arrives
      E.help++;
      if (E.x.kind === "choice") {
        const wrong = [...$(p + "-opts").children].filter((b) => !b.disabled && +b.dataset.i !== E.x.right);
        if (wrong.length > 1) { wrong[0].disabled = true; say("Uma opção errada saiu da lista.", "busy"); } else E.solve();
      } else if (E.x.kind === "square") {
        if (E.help > 1) E.solve(); else say(`Procure na coluna ${E.x.squares[0][0]}.`, "busy");
      } else if (E.x.kind === "order") {
        const b = [...$(p + "-opts").children].find((x) => !x.disabled && x.firstChild.textContent === wanted()[0]);
        b.focus();
        say(`O ${E.step + 1}º lance é ${wanted()[0]}.`, "busy");
      } else {
        const mv = E.x.stars ? L.route(E.game.fen(), board.stars)[0] : E.game.moves({ verbose: true }).find((m) => m.san === wanted()[0]);
        if (board.hint === mv.from) { board.setArrow(mv.from + mv.to); say("Dica: este é o lance.", "busy"); }
        else { board.setHint(mv.from); say("Dica: mova esta peça.", "busy"); }
      }
    };
    E.solve = function (late) {
      if (E.done) return;
      E.failed = E.shown = true;
      if (E.x.kind === "choice") mark();
      else if (E.x.kind === "square") board.marks = E.x.squares;
      else if (E.x.line) { E.x.line.slice(E.step).forEach((s) => board.setLastMove(E.game.move(s))); E.step = E.x.line.length; bar(); $(p + "-opts").replaceChildren(); }
      else [wanted()[0], ...E.x.then.slice(E.step * 2)].forEach((s) => board.setLastMove(E.game.move(s)));
      finish(late);
    };
    E.skip = () => { if (!E.done) endTest(false); };
    if (test) return E;
    $(p + "-hint").onclick = E.hint;
    $(p + "-solve").onclick = () => E.solve();
    return E;
  }
  MC.exercisePlayer = player;

  // ---------- List ----------
  const FIELDS = ["module", "level", "type", "piece", "state"];

  function conceptItem(c, srs) {
    const st = L.state(c, srs), b = button("item", "", () => MC.openConcept(c.id)), t = el("span", "", c.name);
    t.appendChild(el("small", "", `${c.intl}, ${L.index.levels[c.level - 1].toLowerCase()}`));
    b.append(el("span", "disc " + DISC[st]), t);
    if (st === "rever") b.append(el("span", "count", "rever"));
    b.setAttribute("aria-label", `${c.name}, ${c.intl}, ${L.index.levels[c.level - 1]}: ${STATES[st]}`);
    return b;
  }

  MC.conceptItem = conceptItem;

  function renderList() {
    const f = Object.fromEntries(FIELDS.map((k) => [k, $("bi-" + k).value]));
    f.q = $("bi-q").value;
    const hits = L.search(f), srs = MC.srs.all(), filtered = Object.values(f).some(Boolean);
    $("bi-count").textContent = hits.length ? plural(hits.length, "conceito", "conceitos") : "Nada encontrado. Tente outra palavra ou limpe os filtros.";
    $("bi-clear").hidden = !filtered;
    if (f.q.trim()) { // by relevance, not by module
      $("bi-list").replaceChildren(...hits.map((c) => conceptItem(c, srs)));
      return;
    }
    $("bi-list").replaceChildren(...L.index.modules.map((m) => {
      const list = hits.filter((c) => c.module === m);
      if (!list.length) return null;
      const d = el("details"), s = el("summary", "", m.title), box = el("div");
      s.appendChild(el("span", "note", `${list.filter((c) => L.state(c, srs) === "dominado").length} de ${list.length} dominados`));
      Object.entries(m.subs).forEach(([id, title]) => {
        const sub = list.filter((c) => c.sub === id);
        if (sub.length) box.append(el("h2", "list-title", title), ...sub.map((c) => conceptItem(c, srs)));
      });
      d.open = filtered;
      d.append(s, box);
      return d;
    }).filter(Boolean));
  }

  function renderNext() {
    const s = L.suggest(), box = $("bi-next");
    box.hidden = !s;
    if (!s) return;
    box.replaceChildren(el("p", "note", s.why), button("primary", s.c.name, () => MC.openConcept(s.c.id)));
  }

  // what each book taught, in our words, and the concepts that came from it
  function renderBooks() {
    $("bi-books").replaceChildren(...MC.course.books.map((b) => {
      const d = el("details"), box = el("div"), chips = el("div", "chips");
      chips.append(...links(b.concepts));
      box.append(el("p", "note", b.author), el("p", "", b.learned), chips);
      d.append(el("summary", "", b.title), box);
      return d;
    }));
  }

  function renderProgress() {
    const lib = MC.profile.get().library, srs = MC.srs.all(), sum = (list, k) => list.reduce((t, c) => t + ((lib[c.id] || {})[k] || 0), 0);
    $("bi-stats").replaceChildren(...L.index.modules.map((m) => {
      const list = L.all.filter((c) => c.module === m), n = sum(list, "n"), d = el("div");
      const done = list.filter((c) => L.state(c, srs) === "dominado").length;
      d.append(el("dt", "", m.title), el("dd", "", `${done}/${list.length} dominados` + (n ? `, ${Math.round((100 * sum(list, "ok")) / n)}% de acerto, ${Math.max(1, Math.round(sum(list, "ms") / 60000))} min` : "")));
      return d;
    }));
    const weak = L.all.filter((c) => lib[c.id] && lib[c.id].ok < lib[c.id].n).sort((a, b) => lib[a.id].ok / lib[a.id].n - lib[b.id].ok / lib[b.id].n).slice(0, 5);
    $("bi-weak").replaceChildren(...(weak.length ? weak.map((c) => conceptItem(c, srs)) : [el("p", "note", "Os conceitos em que você errar aparecem aqui.")]));
    const log = MC.profile.get().libLog.slice(0, 10).map((e) => ({ e, c: (L.exById[e.ex] || {}).concept })).filter((r) => r.c);
    $("bi-log").replaceChildren(...log.map(({ e, c }) => el("li", "", `${new Date(e.at).toLocaleDateString("pt-BR")}: ${c.name}, ${e.ok ? "certo" : "errado"}`)));
  }

  MC.initLibrary = async function () {
    if (!L.index) MC.motion.skeleton($("bi-list"), 5);
    $("bi-list").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("bi-list").replaceChildren(el("p", "note", FAIL)); return; }
    if ($("bi-module").options.length === 1) {
      const add = (id, pairs) => pairs.forEach(([v, t]) => $(id).add(new Option(t, v)));
      add("bi-module", L.index.modules.map((m) => [m.id, m.title]));
      add("bi-level", L.index.levels.map((t, i) => [i + 1, t]));
      add("bi-type", [...new Set(L.all.map((c) => c.type))].sort((a, b) => a.localeCompare(b, "pt")).map((t) => [t, t[0].toUpperCase() + t.slice(1)]));
      add("bi-piece", Object.entries(L.PIECES).map(([v, t]) => [v, t[0].toUpperCase() + t.slice(1)]));
      add("bi-state", Object.entries(STATES).map(([v, t]) => [v, t[0].toUpperCase() + t.slice(1)]));
      FIELDS.forEach((k) => ($("bi-" + k).onchange = renderList));
      $("bi-q").oninput = renderList;
      $("bi-clear").onclick = () => { [...FIELDS, "q"].forEach((k) => ($("bi-" + k).value = "")); renderList(); $("bi-q").focus(); };
    }
    renderNext();
    renderBooks();
    renderList();
    renderProgress();
  };

  // ---------- Concept page: examples and exercises share the board ----------
  const C = { c: null, i: 0, steps: [], board: null, ex: null, game: new Chess(), base: "", line: [], ply: 0, free: false };

  function showPly(ply) {
    const e = C.steps[C.i];
    C.ply = Math.max(0, Math.min(C.line.length, ply));
    C.free = false;
    C.game = L.game(C.base);
    let last = null, before = null;
    C.line.slice(0, C.ply).forEach((s, i) => { if (i === C.ply - 1) before = new Chess(C.game.fen()); last = C.game.move(s); });
    const next = C.line[C.ply] && C.game.moves({ verbose: true }).find((m) => m.san === C.line[C.ply]);
    if (C.line.length && C.ply === C.line.length) markSeen();
    C.board.sel = C.board.hint = null;
    C.board.marks = C.ply === C.from ? e.marks || [] : [];
    C.board.setLastMove(last);
    C.board.render();
    C.board.setArrow(next ? next.from + next.to : null);
    navState();
    $("co-status").textContent = !C.line.length ? "" : `Lance ${C.ply} de ${C.line.length}` + (last ? `, ${last.san}. ${MC.tellMove(before, last.san)}` : ".") + (next ? ` A seta mostra o próximo, ${C.line[C.ply]}.` : " Fim do exemplo.");
    $("co-dot").className = "dot";
  }
  function markSeen() { if (!MC.profile.get().seen[C.c.id]) MC.profile.set("seen." + C.c.id, true); }
  function navState() {
    const ex = !!C.steps[C.i].kind;
    $("co-first").disabled = $("co-prev").disabled = ex || (!C.free && C.ply === 0);
    $("co-next").disabled = $("co-last").disabled = ex || (!C.free && C.ply === C.line.length);
  }
  // in an example every legal move may be tried
  function tryMove(from, to, promotion) {
    const mv = C.game.move({ from, to, promotion });
    if (!mv) return false;
    if (!C.free && mv.san === C.line[C.ply]) { showPly(C.ply + 1); return true; }
    C.free = true;
    C.board.marks = [];
    C.board.setArrow(null);
    C.board.setLastMove(mv);
    navState();
    $("co-status").textContent = `${mv.san}: você saiu do exemplo. Teste à vontade; os botões voltam à sequência.`;
    return true;
  }

  // examples with an eye, exercises by number: green = right at the first try, pink = missed and still to recover
  function renderSteps() {
    const srs = MC.srs.all(), exs = C.c.examples.length;
    $("co-steps").replaceChildren(...C.steps.map((x, n) => {
      const st = x.kind && srs["lib:" + x.id], b = button("chip" + (n === C.i ? " on" : "") + (st ? (st.miss ? " err" : " ok") : ""), n < exs ? undefined : n - exs + 1, () => openStep(n));
      if (n < exs) b.append(MC.icon("eye"));
      b.setAttribute("aria-label", (n < exs ? `Exemplo ${n + 1}` : `Exercício ${n - exs + 1}`) + (st ? (st.miss ? ", errado" : ", feito") : ""));
      if (n === C.i) b.setAttribute("aria-current", "step");
      return b;
    }));
  }

  function openStep(i) {
    C.i = i;
    const s = C.steps[i], exercise = !!s.kind, exs = C.c.examples.length;
    renderSteps();
    $("co-help").hidden = !exercise;
    $("co-go").textContent = i < C.steps.length - 1 ? (exercise || i < exs - 1 ? "Continuar" : "Praticar") : C.c.stop.concepts.at(-1) !== C.c ? "Próximo tópico" : "Fechar a parada";
    $("co-go").classList.toggle("primary", !exercise);
    MC.magno.card($("co-magno"));
    $("co-bar").hidden = true;
    renderState();
    if (exercise) { C.ex.load(s); navState(); return; }
    const sure = $("co-opts").parentNode.querySelector(".sure"); // left by the exercise before
    if (sure) sure.remove();
    Object.assign(C.board.opts, { getGame: () => C.game, onMove: tryMove, onSquare: null, interactive: true });
    const g = s.game && L.index.games[s.game];
    C.base = g ? "" : s.start;
    C.line = g ? g.moves.split(" ") : s.line;
    C.from = g ? s.ply : 0;
    C.board.flip = L.game(C.base).turn() === "b";
    $("co-opts").replaceChildren();
    $("co-ask").textContent = (g ? `${g.title}: ${g.players}. ` : "") + s.text;
    showPly(C.from);
  }

  function links(ids) { return ids.map((id) => button("chip", L.byId[id].name, () => MC.openConcept(id))); }

  function renderState() {
    const p = MC.profile.get().library[C.c.id];
    const n = C.i - C.c.examples.length;
    $("co-state").textContent = (n >= 0 ? `Exercício ${n + 1} de ${C.c.path.length}. ` : `${C.c.path.length} exercícios depois do exemplo. `) + `Situação: ${STATES[L.state(C.c)]}.` + (p ? ` Acertos de primeira: ${p.ok} de ${p.n}.` : " Resolva os exercícios para registrar progresso.");
  }

  // the first topic of a stage opens the stage too
  function begin(c) {
    const K = MC.course, stage = K.stages.find((y) => y.courses.includes(c.course)), srs = MC.srs.all();
    if (!stage.courses.some((x) => K.started(x, srs) || K.result(x))) MC.effects.scene("stage", ...stage.title.split(": "));
    MC.effects.scene("begin", "Tópico", c.name);
  }

  MC.openConcept = function (id) { MC.goTo("biblioteca/" + id); };

  MC.initConcept = async function () {
    const id = location.hash.split("/")[1];
    if (!C.board) {
      C.board = new MC.Board($("co-board"), $("co-arrowLayer"), { getGame: () => C.game, onMove: tryMove, choosePromo: true });
      C.ex = player("co", C.board, () => { renderState(); renderSteps(); $("co-go").classList.add("primary"); if (C.i === C.steps.length - 1) MC.effects.scene("done", "Tópico concluído", C.c.name); });
      $("co-first").onclick = () => showPly(0);
      $("co-prev").onclick = () => showPly(C.free ? C.ply : C.ply - 1);
      $("co-next").onclick = () => showPly(C.free ? C.ply : C.ply + 1);
      $("co-last").onclick = () => showPly(C.line.length);
      $("co-flip").onclick = () => C.board.toggleFlip();
      $("co-analyse").onclick = () => MC.openFenInAnalysis(C.board.opts.getGame().fen());
      $("co-go").onclick = () => {
        if (!C.steps[C.i].kind) markSeen();
        if (C.i < C.steps.length - 1) { openStep(C.i + 1); return; }
        const s = C.c.stop;
        if (s.concepts.at(-1) === C.c) MC.closeStop(s); else MC.openTopic(MC.course.after(C.c).id);
      };
      C.board.render();
    }
    $("co-def").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("co-def").textContent = FAIL; return; }
    if (location.hash.split("/")[1] !== id) return; // left while loading
    const c = L.byId[id];
    $("co-body").hidden = $("co-course").hidden = !c;
    if (!c) { $("co-listen").hidden = true; C.c = null; $("co-name").textContent = "Conceito não encontrado"; $("co-def").textContent = "Este endereço não existe na Biblioteca. Volte à lista e use a busca."; return; }
    document.title = c.name + " | MagnumChess";
    $("co-name").textContent = c.name;
    $("co-def").textContent = c.def;
    $("co-course").textContent = `${c.course.name}: ${c.course.concepts.indexOf(c) + 1} de ${c.course.concepts.length}`;
    $("co-course").onclick = () => MC.goTo("curso/" + c.course.id);
    $("co-meta").textContent = `${c.module.title}, ${c.module.subs[c.sub].toLowerCase()}. Dificuldade: ${L.index.levels[c.level - 1].toLowerCase()}. Tipo: ${c.type}.`;
    $("co-names").textContent = `Nome internacional: ${c.intl}.` + (c.aka.length ? ` Também chamado de: ${c.aka.join(", ")}.` : "");
    $("co-why").textContent = c.why;
    $("co-how").textContent = c.how;
    $("co-pass").replaceChildren(...c.steps.map((t) => el("li", "", t)));
    $("co-mistakes").textContent = c.mistakes;
    // theory with an example of the student's own
    const mine = MC.srs.mistakes().find((m) => m.concept === c.id && m.played), own = $("co-own");
    own.hidden = !mine;
    if (mine) own.replaceChildren(el("h2", "", "Um exemplo seu"), MC.miniBoard(mine.fen, null, mine.fen.split(" ")[1] === "b"), el("p", "", `Em ${new Date(mine.at).toLocaleDateString("pt-BR")}, nesta posição, você jogou ${MC.sanOf(mine.fen, mine.played)}. ${MC.coach.why(mine.fen, mine.solution[0], MC.fenAfter(mine.fen, mine.played), mine.reply || null).text}`), button("", "Resolver agora", () => MC.redoMistakes([mine])));
    MC.listen.show($("co-listen"), ["def", "how", "mistakes", "why"].map((k) => [`${c.id}-${k}`, $("co-" + k)]));
    $("co-summary").replaceChildren(...c.summary.map((t) => el("li", "", t)));
    $("co-requires").replaceChildren(...(c.requires.length ? links(c.requires) : [el("p", "note", "Nenhum. Pode começar por aqui.")]));
    $("co-related").replaceChildren(...links(c.related));
    const more = c.unit ? [button("", "Fazer a lição", () => MC.openTopic(c.id))] : [], extra = L.exercises.filter((x) => x.concept === c && !c.path.includes(x)), comp = extra.length && MC.skills.list.find((k) => k.concepts.includes(c.id));
    if (comp) more.push(button("", "Mais exercícios em Desafios", () => MC.openChallenges("c:" + comp.id)));
    if (c.lesson) more.push(button("", "Fazer a aula", () => MC.openLesson(c.lesson)));
    if (c.theme) more.push(button("", "Puzzles deste tema", () => MC.openPuzzles(c.theme)));
    if (c.opening) more.push(button("", "Ver na árvore de aberturas", () => MC.openOpening(c.opening)));
    $("co-more").replaceChildren(...more);
    if (C.c !== c) { C.c = c; C.steps = [...c.examples, ...c.path]; openStep(0); begin(c); }
    renderState();
  };

  // 1 to 9 answer, Enter goes on: in the topics, in Desafios and in the exams
  document.addEventListener("keydown", (e) => {
    const on = document.querySelector(".section.on"), [p, go] = { "tab-conceito": ["co", "co-go"], "tab-desafios": ["de", "de-new"], "tab-prova": ["pr"] }[on && on.id] || [];
    if (!p || e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.target.closest("input, select, textarea, dialog, .board")) return;
    const opts = $(p + "-opts");
    if (/^[1-9]$/.test(e.key)) { const b = opts.children[e.key - 1]; if (b) { e.preventDefault(); b.click(); } }
    else if (e.key === "Enter" && go && (!e.target.closest("button, a, summary") || opts.contains(e.target)) && !$(go).disabled && (p === "co" ? !C.steps[C.i].kind || C.ex.done : D.ex && D.ex.done)) { e.preventDefault(); $(go).click(); }
  });

  // ---------- Desafios ----------
  const D = { board: null, ex: null, x: null, puzzles: [], run: null, left: 0, timer: 0 };
  const SECONDS = [30, 45, 60, 90, 120]; // by level of the exercise

  const same = (x) => !!D.x && x.id === D.x.id;
  // at the level the student is ready for; half the time from the Biblioteca, so the puzzles do not hide it
  function nearest(list, level) {
    const kind = Math.random() < 0.5, part = list.filter((x) => !!x.puzzle === kind), from = part.length ? part : list;
    const gap = Math.min(...from.map((x) => Math.abs(x.level - level))), best = from.filter((x) => Math.abs(x.level - level) === gap);
    return best[(Math.random() * best.length) | 0];
  }
  // ---- against the clock: running out of time is a miss, and the answer also measures "Gestão de tempo"
  const showClock = () => { $("de-clock").lastElementChild.textContent = `${Math.floor(D.left / 60)}:${String(D.left % 60).padStart(2, "0")}`; };
  function stopClock() { clearInterval(D.timer); D.timer = 0; }
  function startClock() {
    stopClock();
    const on = $("de-timed").checked && !!D.x && !D.run;
    $("de-clock").hidden = !on;
    if (!on) return;
    D.left = SECONDS[D.x.level - 1];
    showClock();
    D.timer = setInterval(() => {
      if (!$("tab-desafios").classList.contains("on") || document.hidden) return; // another screen: paused
      D.left--;
      showClock();
      if (D.left <= 0) D.ex.solve(true);
    }, 1000);
  }

  // ---- integrated: one position in steps
  function newRun() {
    const max = +$("de-level").value, done = new Set(MC.profile.get().evid.map((e) => e.id));
    const pool = L.integrated.filter((g) => !max || g.level <= max), fresh = pool.filter((g) => !done.has(g.steps[0].id));
    const from = fresh.length ? fresh : pool.length > 1 && D.run ? pool.filter((g) => g !== D.run.g) : pool;
    if (!from.length) return false;
    D.run = { g: from[(Math.random() * from.length) | 0], i: -1, ok: [] };
    $("de-info").textContent = `${plural(pool.length, "posição", "posições")} neste filtro, ${fresh.length} ainda não ${fresh.length === 1 ? "feita" : "feitas"}.`;
    $("de-help").hidden = false;
    $("de-study").hidden = true;
    nextStep();
    return true;
  }
  function nextStep() {
    const r = D.run;
    D.x = r.g.steps[++r.i];
    D.ex.load(D.x);
    $("de-ask").textContent = `Etapa ${r.i + 1} de ${r.g.steps.length}. ${D.x.ask}`;
    $("de-new").textContent = "Próxima etapa";
    $("de-new").disabled = true;
    MC.sound.fx("step");
    startClock();
  }
  function endStep(ok) {
    const r = D.run, last = r.i === r.g.steps.length - 1;
    r.ok.push(ok);
    $("de-new").disabled = false;
    if (!last) return;
    $("de-new").textContent = "Nova posição";
    MC.effects.scene("done", "Posição resolvida", `${r.ok.filter(Boolean).length} de ${r.ok.length} etapas de primeira`);
    const failed = r.g.steps.filter((s, i) => !r.ok[i]).map((s) => MC.skills.byId[s.comp]);
    $("de-result").replaceChildren(el("h2", "", `${r.ok.filter(Boolean).length} de ${r.ok.length} etapas certas de primeira`),
      el("p", "note", failed.length ? "A posição travou nestas competências. Abra uma para treinar:" : "Você resolveu a posição inteira."),
      ...failed.map((c) => MC.skillItem(c)));
  }

  function advanceChallenge() { if (D.run && D.run.i < D.run.g.steps.length - 1) nextStep(); else nextChallenge(); }
  function nextChallenge() {
    const steps = $("de-task").value === "i";
    $("de-result").replaceChildren();
    $("de-timed").disabled = steps;
    $("de-new").disabled = false;
    if (steps && newRun()) return;
    D.run = null;
    $("de-new").textContent = "Novo desafio";
    pickChallenge();
    startClock();
  }
  function pickChallenge() {
    const task = $("de-task").value, skill = task.startsWith("c:") && MC.skills.byId[task.slice(2)];
    const pool = task === "i" ? [] : skill ? MC.skills.pool(skill, +$("de-level").value, D.puzzles) : task === "rever" ? L.due() : task.startsWith("d:") ? MC.course.due(MC.course.byId[task.slice(2)]) : task === "erros" ? L.errors() : L.pool(task === "" ? null : +task, +$("de-level").value, D.puzzles);
    const fresh = pool.filter((x) => !same(x) && (x.puzzle ? !MC.srs.state(x.id) : L.counts(x)));
    const from = fresh.length ? fresh : pool.filter((x) => pool.length === 1 || !same(x));
    const empty = !from.length;
    $("de-help").hidden = empty;
    $("de-info").textContent = empty ? "" : `${plural(pool.length, "exercício", "exercícios")} neste filtro, ${fresh.length} para contar agora.`;
    if (empty) {
      MC.magno.card($("de-magno"));
      D.x = null;
      D.board.opts.interactive = false;
      D.board.opts.onSquare = null;
      $("de-opts").replaceChildren();
      $("de-study").hidden = true;
      $("de-ask").textContent = task === "rever" || task.startsWith("d:") ? "Nada para rever agora. Escolha um tipo de desafio." : task === "erros" ? "Nenhum erro para rever agora. O que você acertou hoje volta em outro dia, para confirmar." : "Nenhum exercício com este filtro. Aumente a dificuldade.";
      $("de-status").textContent = "";
      $("de-dot").className = "dot";
      return;
    }
    const cap = MC.ratingLevel(MC.profile.get().elo.r) + 1, fit = +$("de-level").value ? from : from.filter((x) => !x.puzzle || x.level <= cap); // no level chosen: nothing far above the player
    D.x = skill ? nearest(from, MC.skills.target(skill)) : MC.pickOne(fit.length ? fit : from);
    if (D.x.puzzle) D.x = L.fromPuzzle(D.x.puzzle, D.x.task ?? L.taskOf(D.x.puzzle)); // only the chosen one is converted
    D.ex.load(D.x);
    $("de-study").hidden = true; // the concept name would give the answer away
  }

  // the review of one course, opened from the trail: an entry of its own while it is in use
  function reviewOf(task) {
    const old = $("de-task").querySelector('[value^="d:"]');
    if (old) old.remove();
    $("de-task").add(new Option("Rever: " + MC.course.byId[task.slice(2)].name, task), 1);
  }
  MC.openChallenges = async function (task) { MC.goTo("desafios"); await MC.initChallenges(); if (L.index) { if (task.startsWith("d:")) reviewOf(task); $("de-task").value = task; nextChallenge(); } };

  let starting = null;
  MC.initChallenges = function () { return (starting = starting || startChallenges()); };
  async function startChallenges() {
    D.board = D.board || new MC.Board($("de-board"), $("de-arrowLayer"), { getGame: () => new Chess(), interactive: false, choosePromo: true });
    D.board.render();
    $("de-ask").textContent = "Carregando desafios…";
    try { await L.load(); } catch (e) { starting = null; $("de-ask").textContent = FAIL; return; }
    D.puzzles = await MC.puzzlesReady;
    D.ex = player("de", D.board, (ok) => {
      if (D.run) { endStep(ok); return; }
      if (D.timer) { stopClock(); MC.profile.evidence({ id: "t:" + D.x.id, ok, by: "puz", d: D.x.level, t: ["relogio"] }); }
      const c = D.x.concept;
      $("de-study").hidden = !c;
      if (c) { $("de-study").textContent = "Estudar: " + c.name; $("de-study").onclick = () => MC.openConcept(c.id); }
    });
    L.index.challenges.forEach((t, i) => $("de-task").add(new Option(t, i)));
    const group = document.createElement("optgroup");
    group.label = "Por competência, no seu ponto";
    group.append(...MC.skills.list.filter(MC.skills.measurable).map((c) => new Option(c.name, "c:" + c.id)));
    $("de-task").appendChild(group);
    L.index.levels.forEach((t, i) => $("de-level").add(new Option("Até " + t.toLowerCase(), i + 1)));
    $("de-task").onchange = $("de-level").onchange = $("de-timed").onchange = nextChallenge;
    $("de-new").onclick = advanceChallenge;
    nextChallenge();
  }
})(window.MC);
