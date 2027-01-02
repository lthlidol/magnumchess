"use strict";
(function (MC) {
  const $ = MC.$;
  let offlineSet = [], loading = null;
  // the whole set, asked for only when a screen needs it
  Object.defineProperty(MC, "puzzlesReady", { get: () => (loading = loading || fetch("data/puzzles/puzzles-offline.json").then((r) => r.json()).then((a) => (offlineSet = a)).catch(() => { loading = null; return []; })) });

  const P = { game: null, solution: [], idx: 0, board: null, id: null, hintLevel: 0, failed: false, puzzle: null, req: 0, queue: [], total: 0 }; // queue: the mistakes of one game, in order

  function setStatus(t, cls) { $("pz-status").textContent = t; $("pz-dot").className = "dot" + (cls ? " " + cls : ""); }
  const card = (list, mood) => MC.magno.card($("pz-magno"), list, mood);
  // the whole line, and why the last wrong move did not work. A move as good as the solution is explained instead of it
  const explain = (mood) => { const old = P.puzzle.played && MC.sanOf(P.puzzle.fen, P.puzzle.played); card(P.puzzle.themes.includes("rival") ? [{ h: "O lance da linha", p: [`${P.game.history().join(" ")}. Guarde o que ele faz, não só onde a peça vai: assim você reconhece a ideia quando o rival desviar.`] }] : MC.explain.puzzle(P.puzzle, { ...(old && { missed: old }), ...P.slip, played: P.game.history() }), mood); cost(); };
  function playUci(uci) { return P.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : "q" }); }

  function startFrom(p) {
    P.puzzle = p;
    P.checking = false;
    P.game = new Chess(p.fen);
    P.solution = p.solution;
    P.idx = 0;
    P.id = p.id;
    $("pz-dare").hidden = !offlineSet.some((x) => x.id === p.id); // only what is in the site opens for the other person
    P.hintLevel = 0;
    P.failed = false;
    P.slip = null;
    // a line against a rival is an opening move, not a tactic: it gets its own words
    card(p.themes.includes("rival") ? [{ h: "A linha do rival", p: ["Esta posição sai das partidas dele. Jogue o lance que a linha faz aqui.", "Antes de jogar, diga o que o último lance dele quer: centro, desenvolvimento ou ameaça."] }] : MC.explain.before(MC.explain.asExercise(p)), "pensa");
    // only the first encounter counts for the rating; repeats would inflate it
    P.rated = !p.rating || !!MC.srs.state(p.id);
    P.logged = false; // evidence: the first result of this attempt
    cost();
    P.board.sel = null;
    P.board.flip = P.game.turn() === "b";
    P.board.setHint(null);
    P.board.setArrow(null);
    P.board.setLastMove(null);
    P.board.render();
    setStatus(`${P.game.turn() === "w" ? "Brancas" : "Pretas"} jogam. Ache a melhor jogada.`, "busy");
    if (!p.first) MC.scenes.find(); // nothing between a newcomer and the first move
  }

  // asking for help costs only until the first result of the puzzle
  // the solution shows up after a try or a hint
  const cost = () => { ["pz-hint", "pz-solve"].forEach((id) => $(id).classList.toggle("free", P.logged)); const over = P.idx >= P.solution.length; $("pz-solve").hidden = !P.logged || over; $("pz-hint").hidden = over; };

  function rate(success) {
    if (!P.logged) {
      MC.profile.evidence({ id: P.id, ok: success, by: "puz", d: MC.ratingLevel(P.puzzle.rating), t: P.puzzle.themes });
      MC.srs.record(P.id, success); // at the first result, so leaving after a miss does not hide it
      updateSrInfo();
    }
    P.logged = true;
    cost();
    if (P.rated) return;
    P.rated = true;
    MC.profile.rate(P.puzzle.themes, P.puzzle.rating, success);
  }

  function onUserMove(from, to) {
    if (P.checking || P.idx >= P.solution.length) return false;
    const r = MC.stepLine(P.game, P.solution, P.idx, from, to);
    if (!r) return false;
    if (!r.ok) {
      if (P.puzzle.themes.includes("meusErros")) judge(from, to, r.sans[0]);
      else miss(r.sans[0]);
      return false;
    }
    P.idx = r.idx;
    P.board.setHint(null); P.board.setArrow(null);
    r.moves.forEach((m) => P.board.setLastMove(m));
    if (r.done) return finish();
    P.board.render();
    setStatus("Certo! Continue.", "busy");
    return true;
  }

  function miss(san) {
    P.failed = true;
    P.slip = { missed: san, fen: P.game.fen(), want: MC.sanOf(P.game.fen(), P.solution[P.idx]) };
    card(P.puzzle.themes.includes("rival") ? [{ h: "Fora da linha", p: [`${san} não é o que a linha joga. Pode até ser um bom lance, mas aqui o treino é da linha. Peça a dica se precisar.`] }] : MC.explain.miss({ kind: "move" }, P.slip.fen, san, P.slip.want), "pensa");
    rate(false);
    setStatus(P.puzzle.themes.includes("rival") ? "Esse não é o lance da linha. Tente de novo." : "Não é a melhor. Tente de novo.", "err");
    MC.effects.answer(P.board, false);
  }

  // a position from a real game may have more than one good move
  async function judge(from, to, san) {
    const p = P.puzzle, after = new Chess(P.game.fen());
    after.move({ from, to, promotion: "q" });
    P.checking = true;
    setStatus(`Conferindo ${san}…`, "busy");
    const good = await MC.asGood(P.game.fen(), after).catch(() => false);
    if (P.puzzle !== p || !P.checking) return; // another puzzle was opened
    P.checking = false;
    if (P.idx >= P.solution.length) return; // the solution was shown meanwhile
    if (!good) { miss(san); return; }
    P.board.setHint(null); P.board.setArrow(null);
    P.board.setLastMove(P.game.move({ from, to, promotion: "q" }));
    P.idx = P.solution.length;
    finish();
  }

  function finish() {
    P.board.render();
    MC.effects.answer(P.board, true);
    const success = !P.failed && P.hintLevel === 0;
    rate(success);
    MC.profile.bump("puzzlesSolved");
    updateSrInfo();
    $("pz-new").classList.add("primary");
    setStatus(success ? "Resolvido!" : "Resolvido com ajuda. Ele volta na revisão espaçada.", "ok");
    explain(success ? "feliz" : "calmo");
    if (P.puzzle.first) MC.effects.after(() => MC.firstDone(success));
    return true;
  }

  function pickOffline(theme) {
    const all = theme ? offlineSet.filter((p) => p.themes.includes(theme)) : offlineSet, level = $("pz-level").value, [lo, hi] = level.split("-").map(Number);
    const pool = level === "meu" ? MC.nearMe(all) : all.filter((p) => p.rating >= lo && p.rating < hi);
    const from = pool.length ? pool : all, fresh = from.filter((p) => !MC.srs.state(p.id)); // new ones first
    return MC.pickOne(fresh.length ? fresh : from);
  }

  // every other time a puzzle comes back with the colours changed: to solve it, the idea must be known, not the move
  function again(p, meta) {
    const st = MC.srs.state(p.id);
    return p.rating && st && st.seen % 2 ? [MC.swapColors(p), meta + " Agora com as cores trocadas."] : [p, meta];
  }

  async function newPuzzle() {
    const req = ++P.req; // a newer request cancels this one
    const sent = P.sent;
    P.sent = null;
    const redo = sent ? null : P.queue.shift(), nth = P.total - P.queue.length;
    const src = $("pz-source").value, theme = $("pz-theme").value;
    setStatus("Carregando puzzle…", "busy");
    $("pz-new").classList.remove("primary"); // the main action is on the board until it is solved
    $("pz-meta").textContent = "";
    card();
    const stage = $("pz-board").parentNode;
    if (src === "online") MC.motion.veil(stage);
    await MC.puzzlesReady;
    let p = sent && offlineSet.find((x) => x.id === sent), meta;
    if (sent && !p && req === P.req) MC.toast("O puzzle deste link não está no site. Aqui vai outro.");
    if (p) {
      meta = `Um amigo desafiou você. Dificuldade ${p.rating}`;
    } else if (redo) {
      p = redo;
      meta = redo.meta || `Erro ${nth} de ${P.total} desta partida, na ordem em que aconteceram.`;
    } else if (src === "mistakes") {
      const m = MC.srs.mistakes();
      p = MC.srs.dueQueue(m)[0] || MC.pickOne(m);
      meta = "Posição de uma partida sua, em que você errou.";
    } else if (src === "srs") {
      p = MC.srs.dueQueue(offlineSet.concat(MC.srs.mistakes(), MC.reviewPlan.lineItems()), true)[0];
      meta = MC.review.label() || "Revisão espaçada";
      if (p) [p, meta] = again(p, meta);
    } else if (src === "erros") {
      p = MC.srs.errors(offlineSet)[0];
      if (p) [p, meta] = again(p, "Você errou este puzzle.");
    } else if (src === "online") {
      try {
        const r = await fetch("https://lichess.org/api/puzzle/next" + (theme ? "?angle=" + theme : ""), { headers: { Accept: "application/json" } });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const d = await r.json();
        const g = new Chess();
        if (!g.load_pgn(d.game.pgn)) throw new Error("pgn");
        const pos = new Chess();
        // initialPly is the index of the opponent's last move; the solution starts with yours
        g.history({ verbose: true }).slice(0, d.puzzle.initialPly + 1).forEach((m) => pos.move(m));
        p = { id: d.puzzle.id, fen: pos.fen(), solution: d.puzzle.solution, themes: d.puzzle.themes, rating: d.puzzle.rating };
        meta = `lichess.org, dificuldade ${p.rating}`;
      } catch (e) {
        p = pickOffline(theme) || pickOffline("");
        meta = "O lichess não respondeu. Este puzzle é do próprio site.";
      }
    } else {
      p = pickOffline(theme);
      meta = p && `Dificuldade ${p.rating}`;
    }
    if (req !== P.req) return;
    MC.motion.unveil(stage);
    if (!p) {
      setStatus(src === "mistakes" ? "Sem erros guardados. Analise uma partida ou faça uma Revisão primeiro."
        : src === "srs" ? "Nada para revisar agora. Volte depois."
        : src === "erros" ? "Nenhum erro para rever agora. O que você acertou hoje volta em outro dia, para confirmar." : "Não foi possível carregar os puzzles.", ["srs", "erros"].includes(src) ? "ok" : "err");
      return;
    }
    MC.profile.bump("puzzlesTried");
    $("pz-meta").textContent = meta;
    startFrom(p);
  }

  function hint() {
    const want = P.solution[P.idx];
    if (!want) return;
    rate(false);
    P.hintLevel++;
    const say = (text) => { if (MC.magno.wide()) MC.magno.tell(text, { quiet: true, stay: true, mood: "pensa" }); else setStatus(text, "busy"); }; // a hint is his
    if (P.hintLevel === 1) say(MC.coach.question(P.game.fen(), want));
    else if (P.hintLevel === 2) { P.board.setHint(want.slice(0, 2)); say("É esta peça. Para onde ela vai com mais força?"); }
    else if (P.hintLevel === 3) { P.board.setArrow(want.slice(0, 4)); say("O lance é este. Antes de jogar, diga o que ele ameaça."); }
    else solve();
  }

  function solve() {
    if (P.idx >= P.solution.length) return;
    rate(false);
    while (P.idx < P.solution.length) { P.board.setLastMove(playUci(P.solution[P.idx])); P.idx++; }
    P.board.setArrow(null); P.board.setHint(null); P.board.render();
    $("pz-new").classList.add("primary");
    setStatus("Solução mostrada.", "ok");
    explain("calmo");
    if (P.puzzle.first) MC.firstDone(false);
  }

  function updateSrInfo() {
    const ids = new Set(offlineSet.map((p) => p.id)), t = MC.srs.tally("puzzle", (id) => ids.has(id));
    const run = MC.profile.puzzleRun();
    $("pz-run").hidden = !run;
    $("pz-run").lastChild.textContent = `${run} ${run === 1 ? "dia" : "dias"} de puzzle em seguida`;
    $("pz-srinfo").textContent = `Feitos: ${t.n}.${t.tried ? ` Certos de primeira: ${Math.round((100 * t.ok) / t.tried)}%.` : ""} Erros para rever agora: ${t.due}. Erros recuperados: ${t.won}.`;
  }

  // the puzzle on the board, by its address: whoever opens the link tries the same one. Nothing else goes in it
  async function dare() {
    const url = `${MC.inApp ? MC.SITE : location.origin + location.pathname}#puzzles/${P.id}`, text = "Consegue resolver este puzzle de primeira?";
    if (await MC.share(text, url)) return;
    try { await navigator.clipboard.writeText(`${text} ${url}`); MC.toast("Link copiado. Mande para um amigo."); } catch (e) { MC.toast("Não deu para copiar. O endereço é " + url); }
  }

  // the mistakes of the game just analysed, one after the other
  MC.redoMistakes = function (list) {
    P.queue = [];
    MC.initPuzzles();
    P.queue = [...list];
    P.total = list.length;
    MC.openPuzzles("", "mistakes", true);
  };

  // exercises chosen elsewhere (a line against a rival, the mistakes of one kind), one after the other
  MC.trainList = (list) => MC.redoMistakes(list);

  // open the tab on a theme or source (Início and Biblioteca link here)
  MC.openPuzzles = function (theme, source, keep) {
    if (!keep) P.queue = [];
    MC.review.stop();
    MC.goTo("puzzles");
    $("pz-source").value = source || "offline";
    $("pz-theme").value = theme;
    syncTheme();
    newPuzzle();
  };

  // mistakes and spaced repetition have their own order, not a theme
  function syncTheme() {
    const s = $("pz-source").value; $("pz-theme").disabled = ["mistakes", "srs", "erros"].includes(s); $("pz-level").disabled = s !== "offline";
    const theme = !$("pz-theme").disabled && $("pz-theme").value;
    $("pz-term").hidden = !theme;
    if (theme) { $("pz-why").textContent = MC.GLOSSARY[MC.themeTerm(theme)]; $("pz-gloss").onclick = () => MC.openTerm(MC.themeTerm(theme)); }
  }

  MC.initPuzzles = function () {
    P.sent = (/^#puzzles\/(.+)/.exec(location.hash) || [])[1] || null; // redoMistakes calls this from other screens
    if (P.board) { updateSrInfo(); if (P.sent) newPuzzle(); return; }
    P.board = new MC.Board($("pz-board"), $("pz-arrowLayer"), {
      getGame: () => P.game || new Chess(),
      onMove: onUserMove,
    });
    $("pz-theme").append(...Object.entries(MC.THEMES).map(([k, name]) => new Option(name, k)));
    MC.puzzlesReady.then((all) => { $("pz-source").options[0].textContent = `No site (${all.length} puzzles)`; updateSrInfo(); });
    $("pz-new").onclick = () => { if (!MC.review.next()) newPuzzle(); };
    $("pz-source").onchange = () => { P.queue = []; MC.review.stop(); syncTheme(); newPuzzle(); };
    $("pz-theme").onchange = $("pz-level").onchange = () => { syncTheme(); newPuzzle(); };
    $("pz-hint").onclick = hint;
    $("pz-solve").onclick = solve;
    $("pz-dare").onclick = dare;
    updateSrInfo();
    newPuzzle();
  };
})(window.MC);
