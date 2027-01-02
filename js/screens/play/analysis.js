"use strict";
(function (MC) {
  const $ = MC.$;

  // mover-POV line -> white-POV centipawns (mate mapped to a large value)
  MC.toWhiteCp = function (line, turn) {
    if (!line) return 0;
    if (line.mate !== undefined) {
      // mate 0 = side to move is already checkmated
      return (line.mate > 0) === (turn === "w") ? 100000 : -100000;
    }
    const cp = line.cp || 0;
    return turn === "w" ? cp : -cp;
  };
  MC.evalLabel = function (line, turn) {
    if (!line) return "0.0";
    if (line.mate !== undefined) {
      const wm = turn === "w" ? line.mate : -line.mate;
      return "M" + Math.abs(wm) * (wm < 0 ? -1 : 1);
    }
    const w = MC.toWhiteCp(line, turn) / 100;
    return (w >= 0 ? "+" : "") + w.toFixed(1);
  };
  MC.setEvalBar = function (line, turn) {
    const w = MC.toWhiteCp(line, turn);
    $("evalfill").style.setProperty("--adv", MC.winProb(w).toFixed(3));
    $("evalnum").textContent = MC.evalLabel(line, turn);
    $("evalbar").setAttribute("aria-label", "Avaliação: " + MC.evalLabel(line, turn));
  };
  MC.renderLines = function (ul, fen, lines) {
    ul.innerHTML = "";
    (lines || []).forEach((ln) => {
      const sc = ln.mate !== undefined ? "M" + ln.mate : ((ln.cp >= 0 ? "+" : "") + (ln.cp / 100).toFixed(2));
      const li = document.createElement("li");
      li.textContent = `${ln.multipv}. ${MC.sanOf(fen, ln.move)}  ${sc}`;
      ul.appendChild(li);
    });
  };

  const A = {
    game: new Chess(),
    start: new Chess().fen(), // where the moves begin; a loaded FEN changes it
    moves: [],
    ply: 0,
    prev: null, // {evalWhite, bestUci, turn, fen} of the position on the board; null while the engine did not finish it
    asked: 0, // counts the positions sent to the engine
    board: null,
  };

  function rebuild() {
    A.game.load(A.start);
    for (let i = 0; i < A.ply; i++) A.game.move(A.moves[i]);
  }
  function lastMove() { return A.ply > 0 ? A.moves[A.ply - 1] : null; }

  function tryMove(from, to, promo) {
    const mv = A.game.move({ from, to, promotion: promo || "q" });
    if (!mv) return false;
    A.moves = A.moves.slice(0, A.ply).concat(mv); // playing from the past replaces what followed
    A.ply = A.moves.length;
    afterChange(mv);
    return true;
  }

  async function afterChange(playedMove) {
    A.board.setLastMove(lastMove());
    A.board.setHanging(MC.hangingSquares(A.game.fen()));
    A.board.render();
    showOpening();
    showTips();
    updateNav();
    MC.sheet($("a-sheet"), A.moves.map((m) => m.san), { start: A.start, ply: A.ply, onPick: goPly });
    $("a-status").textContent = "Analisando…";
    $("a-dot").className = "dot busy";

    const fen = A.game.fen();
    const turnNow = A.game.turn(), prev = A.prev, asked = ++A.asked;
    A.prev = null;
    const res = await MC.engine.analyze(fen, {
      movetime: Math.max(100, Math.min(5000, +$("a-movetime").value || 600)),
      multipv: Math.max(1, Math.min(5, +$("a-multipv").value || 2)),
    });
    if (res.superseded || asked !== A.asked) return; // another move came: a search stopped halfway still answers
    const newEvalWhite = MC.toWhiteCp(res.top, turnNow);

    // feedback on the move just played
    if (playedMove && prev) {
      const s = playedMove.color;
      const toMover = (w) => (s === "w" ? w : -w);
      const playedUci = playedMove.from + playedMove.to + (playedMove.promotion || "");
      const isBest = prev.bestUci === playedUci;
      const cl = MC.classify(toMover(prev.evalWhite), toMover(newEvalWhite), isBest);
      let txt = cl.label;
      if (!isBest && prev.bestUci) txt += ". Melhor era " + MC.sanOf(prev.fen, prev.bestUci);
      const fb = $("a-feedback");
      fb.textContent = txt;
      fb.className = "feedback " + cl.cls;
    } else {
      $("a-feedback").textContent = "";
      $("a-feedback").className = "feedback";
    }

    MC.setEvalBar(res.top, turnNow);
    $("a-best").textContent = res.bestmove ? MC.sanOf(fen, res.bestmove) : "—";
    MC.renderLines($("a-lines"), fen, res.lines);
    A.board.setArrow($("a-arrow").checked ? res.bestmove : null);
    $("a-status").textContent = A.game.game_over() ? "Fim de jogo" : "Pronto";
    $("a-dot").className = "dot ok";

    A.prev = { evalWhite: newEvalWhite, bestUci: res.bestmove, turn: turnNow, fen };
  }

  function showOpening() {
    const op = MC.openingFor(A.game.fen());
    $("a-opening").replaceChildren(...(op ? [Object.assign(document.createElement("span"), { className: "eco", textContent: op.eco }), op.name] : []));
  }
  function showTips() {
    // the principles only make sense from the normal starting position
    const verbose = A.start === new Chess().fen() ? A.moves.slice(0, A.ply) : [];
    const w = MC.openingTips(verbose, "w"), b = MC.openingTips(verbose, "b");
    const all = w.map((t) => "Brancas: " + t).concat(b.map((t) => "Pretas: " + t));
    $("a-tips").replaceChildren(...all.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
  }
  function goPly(ply) { A.ply = ply; rebuild(); afterChange(null); }
  function loadGame(start, moves) { A.start = start; A.moves = moves; goPly(moves.length); }
  // one game of a text that came from outside. false = the rules do not accept it
  function readGame(text) {
    const g = new Chess();
    if (!text.trim() || !g.load_pgn(text.trim())) return false;
    loadGame(g.header().FEN || new Chess().fen(), g.history({ verbose: true }));
    return true;
  }
  const headOf = (pgn, k) => ((new RegExp(`\\[${k} "([^"]*)"\\]`).exec(pgn) || [])[1] || "").replace(/^\?$/, "");
  // a file or a text given by the person or by another app: a PGN with one or many games, or a position
  MC.openGameText = function (text) {
    MC.goTo("analise");
    clearInvalid();
    const games = MC.splitPgn(text), box = $("a-manybox"), pick = $("a-many");
    box.hidden = true;
    $("a-load").open = true;
    if (new Chess().load(text.trim())) { MC.openFenInAnalysis(text.trim()); return true; }
    const open = (i) => { $("a-pgnIn").value = games[i]; clearInvalid(); if (readGame(games[i])) return true; MC.fieldError($("a-pgnIn"), "Esta partida não pôde ser lida: pode ser uma variante do xadrez ou não ser um PGN."); return false; };
    if (!games.length) { MC.fieldError($("a-pgnIn"), "O arquivo está vazio."); return false; }
    const ok = open(0);
    if (games.length > 1) {
      pick.replaceChildren(...games.map((g, i) => new Option(`${i + 1}. ${headOf(g, "White") || "Brancas"} x ${headOf(g, "Black") || "Pretas"}${headOf(g, "Date") ? ", " + headOf(g, "Date").replace(/\.\?\?/g, "") : ""}`.slice(0, 90), i)));
      pick.onchange = () => open(+pick.value);
      box.hidden = false;
    } else $("a-load").open = !ok;
    return ok;
  };
  const FILE_LIMIT = 2e6; // bytes: some thousand games
  const clearInvalid = () => ["a-fenIn", "a-pgnIn"].forEach((f) => MC.fieldError($(f)));
  function updateNav() {
    $("a-prev").disabled = A.ply <= 0;
    $("a-next").disabled = A.ply >= A.moves.length;
  }

  MC.initAnalysis = function () {
    if (A.board) return;
    A.board = new MC.Board($("a-board"), $("a-arrowLayer"), {
      getGame: () => A.game,
      onMove: (f, t, p) => tryMove(f, t, p),
      choosePromo: true,
    });
    A.board.render();
    showOpening();
    $("a-flip").onclick = () => A.board.toggleFlip();
    $("a-keep").onclick = () => MC.keepPosition(A.game.fen());
    $("a-start").onclick = () => loadGame(new Chess().fen(), []);
    $("a-prev").onclick = () => { if (A.ply > 0) goPly(A.ply - 1); };
    $("a-next").onclick = () => { if (A.ply < A.moves.length) goPly(A.ply + 1); };
    $("a-loadFen").onclick = () => {
      const fen = $("a-fenIn").value.trim();
      clearInvalid();
      if (new Chess().load(fen)) loadGame(new Chess(fen).fen(), []);
      else MC.fieldError($("a-fenIn"), "Posição inválida. O FEN tem 8 fileiras separadas por / e depois w ou b, quem joga.");
    };
    $("a-loadPgn").onclick = () => {
      clearInvalid();
      if (!readGame($("a-pgnIn").value)) MC.fieldError($("a-pgnIn"), "Partida inválida. Cole os lances assim: 1. e4 e5 2. Nf3 Nc6.");
    };
    $("a-pick").onclick = () => $("a-file").click();
    $("a-file").onchange = async () => {
      const file = $("a-file").files[0];
      $("a-file").value = ""; // choosing the same file again must fire
      if (!file) return;
      if (file.size > FILE_LIMIT) return MC.fieldError($("a-pgnIn"), "Arquivo grande demais: o limite é 2 MB.");
      MC.openGameText(await file.text().catch(() => ""));
    };
    afterChange(null);
  };
})(window.MC);
