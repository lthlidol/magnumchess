"use strict";
// Academia: interactive lessons, openings tree and glossary.
(function (MC) {
  const $ = MC.$;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  // ---------- Aulas ----------
  const L = { lesson: null, i: 0, game: new Chess(), board: null, solved: false };
  const isDone = (id) => !!MC.profile.get().lessons[id];

  function status(t, cls) { $("ac-status").textContent = t; $("ac-dot").className = "dot" + (cls ? " " + cls : ""); }

  function renderList() {
    const box = $("ac-list");
    box.innerHTML = "";
    let level = null;
    MC.LESSONS.forEach((l) => {
      if (l.level !== level) {
        level = l.level;
        const all = MC.LESSONS.filter((x) => x.level === level);
        box.appendChild(el("h2", "list-title", `${level} ${all.filter((x) => isDone(x.id)).length}/${all.length}`));
      }
      const b = el("button", "item" + (l === L.lesson ? " on" : ""), l.title);
      if (isDone(l.id)) { b.appendChild(MC.icon("check")); b.setAttribute("aria-label", l.title + ", concluída"); }
      if (l === L.lesson) b.setAttribute("aria-current", "true");
      b.onclick = () => openLesson(l);
      box.appendChild(b);
    });
  }

  function openLesson(l) { L.lesson = l; L.i = 0; renderStep(); renderList(); MC.effects.scene("begin", "Aula", l.title); }

  function renderStep() {
    const s = L.lesson.steps[L.i], last = L.i === L.lesson.steps.length - 1;
    L.game.load(s.fen);
    L.solved = !s.ok;
    L.board.opts.interactive = !!s.ok;
    L.board.sel = null;
    L.board.flip = L.game.turn() === "b";
    L.board.setLastMove(null);
    L.board.setHint(null);
    L.board.setArrow(s.arrow);
    $("ac-title").textContent = L.lesson.title;
    $("ac-step").textContent = `Passo ${L.i + 1} de ${L.lesson.steps.length}`;
    $("ac-text").textContent = s.text;
    MC.listen.show($("ac-listen"), [[`aula-${L.lesson.id}-${L.i}`, $("ac-text")]]);
    L.slip = null;
    MC.magno.card($("ac-magno"), MC.explain.lesson(L.lesson, s), "pensa");
    status(s.ok ? "Sua vez: faça o lance no tabuleiro." : "Leia e avance.", s.ok ? "busy" : "");
    $("ac-prev").disabled = L.i === 0;
    $("ac-hint").disabled = !s.ok;
    $("ac-next").disabled = !L.solved;
    $("ac-next").textContent = last ? "Concluir" : "Próximo";
    $("ac-play").hidden = !L.lesson.play;
  }

  function onMove(from, to, promo) {
    if (L.solved) return false;
    const s = L.lesson.steps[L.i];
    const mv = L.game.move({ from, to, promotion: promo });
    if (!mv) return false;
    if (!s.ok.includes(mv.san)) {
      L.game.undo();
      status(`${mv.san} não é o lance pedido. Tente de novo.`, "err");
      L.slip = { missed: mv.san };
      MC.magno.card($("ac-magno"), MC.explain.miss({ kind: "move" }, L.game.fen(), mv.san, s.ok[0]), "pensa");
      MC.effects.answer(L.board, false);
      return false;
    }
    L.solved = true;
    L.board.opts.interactive = false;
    L.board.setLastMove(mv);
    L.board.setHint(null);
    L.board.setArrow(null);
    status(`${mv.san}. Isso mesmo.`, "ok");
    MC.magno.card($("ac-magno"), MC.explain.lessonDone(L.lesson, s, { ...L.slip, played: [mv.san] }), "feliz");
    MC.effects.answer(L.board, true);
    $("ac-hint").disabled = true;
    $("ac-next").disabled = false;
    return true;
  }

  function next() {
    if (L.i < L.lesson.steps.length - 1) { L.i++; renderStep(); MC.sound.fx("step"); return; }
    MC.profile.finishLesson(L.lesson.id);
    MC.effects.scene("done", "Aula concluída", L.lesson.title);
    const following = MC.LESSONS[MC.LESSONS.indexOf(L.lesson) + 1];
    if (following) return openLesson(following);
    renderList();
    MC.effects.scene("stageEnd", "Trilha concluída", "Todas as aulas");
    status("Você chegou ao fim da trilha.", "ok");
  }

  // first press shows the piece, second the move
  function hint() {
    const mv = L.game.moves({ verbose: true }).find((m) => m.san === L.lesson.steps[L.i].ok[0]);
    if (L.board.hint) L.board.setArrow(mv.from + mv.to);
    else L.board.setHint(mv.from);
  }

  MC.initLessons = function () {
    if (!L.board) {
      L.board = new MC.Board($("ac-board"), $("ac-arrowLayer"), { getGame: () => L.game, onMove });
      $("ac-prev").onclick = () => { L.i--; renderStep(); };
      $("ac-next").onclick = next;
      $("ac-hint").onclick = hint;
      $("ac-play").onclick = () => MC.playFen(...L.lesson.play);
      openLesson(MC.LESSONS.find((l) => !isDone(l.id)) || MC.LESSONS[0]);
    }
    renderList(); // progress may have been reset in Perfil
  };

  MC.openLesson = function (id) {
    MC.goTo("aulas");
    openLesson(MC.LESSONS.find((l) => l.id === id));
  };

  // ---------- Aberturas ----------
  let tree = null;
  MC.loadTree = async function () {
    if (tree) return tree;
    const res = await fetch("data/openings/openings-tree.json");
    if (!res.ok) throw new Error("HTTP " + res.status);
    return (tree = await res.json());
  };
  const O = { tree: null, path: [], game: new Chess(), board: null };
  const nodeAt = (path) => path.reduce((n, m) => n && n[m], O.tree);
  const countNodes = (n) => Object.values(n).reduce((sum, c) => sum + 1 + countNodes(c), 0);

  function goPath(path) {
    O.path = path;
    O.game.reset();
    let name = null, mv = null;
    path.forEach((san) => { mv = O.game.move(san); name = MC.openingFor(O.game.fen()) || name; });
    O.board.sel = null;
    O.board.setLastMove(mv);
    O.board.render();

    $("op-name").textContent = name ? `${name.name} (${name.eco})` : "Posição inicial";
    $("op-path").textContent = path.map((m, i) => (i % 2 ? "" : i / 2 + 1 + ". ") + m).join(" ");
    const line = path.join(" ") + " ";
    const idea = MC.OPENING_IDEAS.filter((o) => line.startsWith(o.moves + " ")).sort((a, b) => b.moves.length - a.moves.length)[0];
    $("op-idea").textContent = idea ? `${idea.name}: ${idea.idea}` : "";
    $("op-status").textContent = "";
    $("op-back").disabled = $("op-reset").disabled = !path.length;

    const box = $("op-moves");
    box.innerHTML = "";
    const kids = Object.entries(nodeAt(path)).map(([san, n]) => ({ san, size: countNodes(n) })).sort((a, b) => b.size - a.size);
    kids.forEach(({ san, size }) => {
      O.game.move(san);
      const op = MC.openingFor(O.game.fen());
      O.game.undo();
      const b = el("button", "item");
      b.append(el("strong", "", san), " " + (op ? op.name : ""), el("span", "count", size || ""));
      b.onclick = () => goPath([...path, san]);
      box.appendChild(b);
    });
    if (!kids.length) box.appendChild(el("p", "note", "Fim da linha no livro. Continue na Análise."));
  }

  function onBookMove(from, to, promo) {
    const mv = O.game.move({ from, to, promotion: promo });
    if (!mv) return false;
    O.game.undo();
    if (!nodeAt(O.path)[mv.san]) { $("op-status").textContent = `${mv.san} não está no livro.`; return false; }
    goPath([...O.path, mv.san]);
    return true;
  }

  let opening = null; // shared by whoever needs the book ready
  MC.initOpenings = () => (opening = opening || startOpenings());
  MC.openOpening = async function (moves) {
    MC.goTo("aberturas");
    await MC.initOpenings();
    if (O.tree) goPath(moves.split(" "));
  };

  async function startOpenings() {
    O.board = new MC.Board($("op-board"), null, { getGame: () => O.game, onMove: onBookMove, interactive: false });
    O.board.render();
    $("op-status").textContent = "Carregando livro…";
    MC.motion.skeleton($("op-moves"), 7);
    try {
      [O.tree] = await Promise.all([MC.loadTree(), MC.loadOpenings()]);
    } catch (e) {
      opening = null; // reopening the tab retries
      $("op-moves").innerHTML = "";
      $("op-status").textContent = "Não foi possível carregar o livro de aberturas.";
      return;
    }
    O.board.opts.interactive = true;
    MC.OPENING_IDEAS.forEach((o) => {
      const b = el("button", "chip", o.name);
      b.onclick = () => goPath(o.moves.split(" "));
      $("op-main").appendChild(b);
    });
    $("op-back").onclick = () => goPath(O.path.slice(0, -1));
    $("op-reset").onclick = () => goPath([]);
    $("op-flip").onclick = () => O.board.toggleFlip();
    $("op-open").onclick = () => MC.openFenInAnalysis(O.game.fen());
    goPath([]);
    MC.motion.reveal($("op-moves"));
  }

  // ---------- Glossário ----------
  const plain = MC.plain;

  function renderGlossary() {
    const q = plain($("gl-q").value.trim());
    const dl = $("gl-list");
    dl.innerHTML = "";
    const hits = Object.entries(MC.GLOSSARY).filter(([t, d]) => plain(t + " " + d).includes(q));
    hits.sort((a, b) => a[0].localeCompare(b[0], "pt")).forEach(([t, d]) => dl.append(el("dt", "", t), el("dd", "", d)));
    $("gl-count").textContent = hits.length ? `${hits.length} termo${hits.length > 1 ? "s" : ""}` : "Nenhum termo encontrado.";
  }

  MC.openTerm = function (term) {
    MC.goTo("glossario");
    $("gl-q").value = term;
    renderGlossary();
  };

  MC.initGlossary = function () {
    $("gl-q").oninput = renderGlossary;
    renderGlossary();
  };
})(window.MC);
