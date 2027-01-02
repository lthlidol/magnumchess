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
  const O = { tree: null, path: [], game: new Chess(), board: null, from: "livro", color: "w", mine: null, leak: null };
  const nodeAt = (path) => path.reduce((n, m) => n && n[m], O.tree) || {}; // outside the book there is nothing
  const countNodes = (n) => Object.values(n).reduce((sum, c) => sum + 1 + countNodes(c), 0);
  const own = () => O.from === "minhas" && O.mine;
  const B = MC.ownBook, percent = (x) => `${Math.round(100 * x.pts)}%`;
  const numbered = (path) => path.map((m, i) => (i % 2 ? "" : i / 2 + 1 + ". ") + m).join(" ");

  // the moves that lead on from here: {san, size} from the book, or {san, n, w, d, l, pts} from the own games
  const onward = (path) => (own() ? B.next(B.of(O.mine.games, O.color), path.join(" "))
    : Object.entries(nodeAt(path)).map(([san, n]) => ({ san, size: countNodes(n) })).sort((a, b) => b.size - a.size));

  function resultBar(x) {
    const bar = el("span", "wdl");
    bar.setAttribute("aria-hidden", "true");
    ["w", "d", "l"].forEach((k) => { const i = el("i", k); i.style.setProperty("--n", x[k]); bar.append(i); });
    return bar;
  }
  const wdl = (x) => `${x.w} V, ${x.d} E, ${x.l} D`;

  function goPath(path) {
    O.path = path;
    O.game.reset();
    let name = null, mv = null;
    path.forEach((san) => { mv = O.game.move(san); name = MC.openingFor(O.game.fen()) || name; });
    O.board.sel = null;
    O.board.setLastMove(mv);
    O.board.render();

    $("op-name").textContent = name ? `${name.name} (${name.eco})` : "Posição inicial";
    $("op-path").textContent = numbered(path);
    const line = path.join(" ") + " ";
    const idea = MC.OPENING_IDEAS.filter((o) => line.startsWith(o.moves + " ")).sort((a, b) => b.moves.length - a.moves.length)[0];
    $("op-idea").textContent = idea ? `${idea.name}: ${idea.idea}` : "";
    $("op-status").textContent = "";
    $("op-kept").textContent = "";
    $("op-back").disabled = $("op-reset").disabled = !path.length;
    $("op-rep").hidden = path.length < 3;
    $("op-rep").textContent = `Pôr no repertório de ${side() === "w" ? "brancas" : "pretas"}`;

    const box = $("op-moves"), book = nodeAt(path), kids = onward(path), myTurn = O.game.turn() === O.color;
    box.replaceChildren();
    kids.forEach((x) => {
      O.game.move(x.san);
      const op = MC.openingFor(O.game.fen());
      O.game.undo();
      const b = el("button", "item"), text = el("span");
      text.append(el("strong", "", x.san), " " + (op ? op.name : ""));
      if (own()) {
        text.append(el("small", "", `${MC.notes.times(x.n, "partida", "partidas")}: ${wdl(x)}${myTurn && !book[x.san] && path.length < 8 ? ". Fora do livro" : ""}`), resultBar(x));
        b.append(text, el("span", "count" + (B.isLow(x) ? " low" : ""), percent(x)));
      } else b.append(text, el("span", "count", x.size || ""));
      b.onclick = () => goPath([...path, x.san]);
      box.appendChild(b);
    });
    if (!kids.length) box.appendChild(el("p", "note", !own() ? "Fim da linha no livro. Continue na Análise." : path.length ? "Nenhuma partida sua foi além daqui. Veja no Livro o que costuma vir depois." : "Nenhuma partida sua com esta cor."));
  }
  const side = () => (O.from === "minhas" ? O.color : O.board.flip ? "b" : "w");

  function onBookMove(from, to, promo) {
    const mv = O.game.move({ from, to, promotion: promo });
    if (!mv) return false;
    O.game.undo();
    if (!onward(O.path).some((x) => x.san === mv.san)) { $("op-status").textContent = own() ? `Você ainda não jogou ${mv.san} aqui.` : `${mv.san} não está no livro.`; return false; }
    goPath([...O.path, mv.san]);
    return true;
  }

  // "livro" or "minhas": the same board and the same line, so one can be compared with the other
  function choose(from, keepPath) {
    O.from = from;
    $("op-from").querySelectorAll("button").forEach((b) => { const on = b.dataset.from === from; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    $("op-color").querySelectorAll("button").forEach((b) => { const on = b.dataset.c === O.color; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    const mine = from === "minhas", ready = mine && !!O.mine;
    $("op-mine").hidden = !mine;
    $("op-mainbox").hidden = mine;
    $("op-color").hidden = !ready;
    $("op-legend").textContent = ready ? "À direita, quanto dos pontos você fez com o lance. Empate vale meio." : mine ? "" : "O número é quantas posições o livro tem a partir do lance.";
    if (mine) {
      O.board.flip = O.color === "b";
      if (!ready) $("op-search").open = true;
      tellLeak();
    }
    if (mine && !ready) { goPath([]); $("op-moves").replaceChildren(el("p", "note", "Busque as suas partidas para ver a sua árvore.")); return; }
    goPath(keepPath ? O.path : []);
  }
  function tellLeak() {
    const go = $("op-goleak"), box = $("op-leak"), all = O.mine ? B.total(B.of(O.mine.games, O.color), "") : { n: 0 };
    O.leak = O.mine && B.leak(O.mine.games, O.color);
    go.hidden = !O.leak;
    box.hidden = !O.mine;
    if (!O.mine) return;
    const head = all.n ? `${MC.notes.times(all.n, "partida", "partidas")} de ${O.color === "w" ? "brancas" : "pretas"}: ${wdl(all)}.` : "";
    box.textContent = O.leak ? `${head} O que mais custa pontos: ${numbered(O.leak.path.split(" "))}. Você fez ${percent(O.leak)} dos pontos em ${O.leak.n} partidas.`
      : all.n ? `${head} Nenhuma linha se repete e vai mal. Siga com as suas aberturas.` : "Nenhuma partida sua com esta cor.";
  }

  async function fetchMine() {
    const u = $("op-user").value.trim(), site = $("op-site").value, told = (t) => ($("op-told").textContent = t), btn = $("op-fetch");
    if (!u) { MC.fieldError($("op-user"), "Digite o nome de usuário."); $("op-user").focus(); return; }
    MC.fieldError($("op-user"));
    btn.disabled = true;
    told("Buscando partidas… Pode levar meio minuto.");
    try {
      const found = (await MC.publicGames.fetch(site, u, B.GAMES)).map((g) => B.read(g, u.toLowerCase())).filter(Boolean);
      const got = B.clean({ user: u, site, at: Date.now(), games: found });
      if (!got) { told("Nenhuma partida encerrada de xadrez comum foi encontrada."); return; }
      O.mine = got;
      const kept = MC.keep.set("games", got);
      told(`${MC.notes.times(got.games.length, "partida lida", "partidas lidas")}, de ${u}.${kept ? "" : " Não há espaço para guardar: ao sair, será preciso buscar de novo."}`);
      $("op-search").open = false;
      if (!B.of(got.games, O.color).length) O.color = O.color === "w" ? "b" : "w";
      choose("minhas");
      MC.effects.cascade($("op-moves"), 60);
      MC.sound.fx("done");
      $("op-goleak").hidden || $("op-goleak").focus({ preventScroll: true });
    } catch (e) {
      if (e.user) { MC.fieldError($("op-user"), e.why); told(""); } else told(MC.publicGames.why(e));
    } finally { btn.disabled = false; }
  }

  // the line on the board goes to Pensar, Meu repertório
  function keepLine() {
    const c = side(), line = O.path.join(" "), rep = MC.profile.get().rep, told = $("op-kept");
    if (rep[c].includes(line)) { told.textContent = "Essa linha já está no repertório."; return; }
    if (rep[c].length >= 5) { told.textContent = "Já são 5 linhas dessa cor. Tire uma em Pensar, Meu repertório."; return; }
    MC.profile.set("rep", { ...rep, [c]: [...rep[c], line] });
    MC.sound.fx("note");
    told.replaceChildren("Guardada. ", Object.assign(el("button", "", "Treinar agora"), { onclick: () => MC.goTo("pensar/repertorio") }));
  }

  let opening = null; // shared by whoever needs the book ready
  MC.initOpenings = () => (opening = opening || startOpenings());
  MC.openOpening = async function (moves) {
    MC.goTo("aberturas");
    await MC.initOpenings();
    if (O.tree) { choose("livro"); goPath(moves.split(" ")); }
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
    O.mine = B.clean(MC.keep.get("games"));
    if (O.mine) { $("op-user").value = O.mine.user; $("op-site").value = O.mine.site; $("op-told").textContent = `Última busca: ${new Date(O.mine.at).toLocaleDateString("pt-BR")}.`; }
    MC.OPENING_IDEAS.forEach((o) => {
      const b = el("button", "chip", o.name);
      b.onclick = () => goPath(o.moves.split(" "));
      $("op-main").appendChild(b);
    });
    $("op-from").querySelectorAll("button").forEach((b) => (b.onclick = () => choose(b.dataset.from, true)));
    $("op-color").querySelectorAll("button").forEach((b) => (b.onclick = () => { O.color = b.dataset.c; choose("minhas"); }));
    $("op-goleak").onclick = () => { goPath(O.leak.path.split(" ")); MC.sound.fx("note"); if (!MC.magno.wide()) $("op-board").scrollIntoView({ block: "start" }); };
    $("op-fetch").onclick = fetchMine;
    $("op-user").addEventListener("keydown", (e) => { if (e.key === "Enter") fetchMine(); });
    $("op-back").onclick = () => goPath(O.path.slice(0, -1));
    $("op-reset").onclick = () => goPath([]);
    $("op-flip").onclick = () => { O.board.toggleFlip(); goPath(O.path); };
    $("op-open").onclick = () => MC.openFenInAnalysis(O.game.fen());
    $("op-rep").onclick = keepLine;
    choose("livro");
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
