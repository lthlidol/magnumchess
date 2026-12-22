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
    $("evalfill").style.height = (MC.winProb(w) * 100).toFixed(1) + "%";
    $("evalnum").textContent = MC.evalLabel(line, turn);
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
    moves: [],
    ply: 0,
    prev: null, // {evalWhite, bestUci, turn} of the position before the last move
    board: null,
  };

  function rebuild() {
    A.game.reset();
    for (let i = 0; i < A.ply; i++) A.game.move(A.moves[i]);
  }
  function lastMove() { return A.ply > 0 ? A.moves[A.ply - 1] : null; }

  function tryMove(from, to, promo) {
    const mv = A.game.move({ from, to, promotion: promo || "q" });
    if (!mv) return false;
    A.moves = A.game.history({ verbose: true });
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
    $("a-status").textContent = "Analisando…";
    $("a-dot").className = "dot busy";

    const fen = A.game.fen();
    const turnNow = A.game.turn();
    const res = await MC.engine.analyze(fen, {
      movetime: Math.max(100, Math.min(5000, +$("a-movetime").value || 600)),
      multipv: Math.max(1, Math.min(5, +$("a-multipv").value || 2)),
    });
    if (res.superseded) return;
    const newEvalWhite = MC.toWhiteCp(res.top, turnNow);

    // feedback on the move just played
    if (playedMove && A.prev) {
      const s = playedMove.color;
      const toMover = (w) => (s === "w" ? w : -w);
      const loss = Math.max(0, toMover(A.prev.evalWhite) - toMover(newEvalWhite));
      const playedUci = playedMove.from + playedMove.to + (playedMove.promotion || "");
      const isBest = A.prev.bestUci === playedUci;
      const cl = MC.classify(loss, isBest);
      let txt = cl.label;
      if (!isBest && A.prev.bestUci) txt += " — melhor era " + MC.sanOf(A.prev.fen, A.prev.bestUci);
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
    $("a-opening").innerHTML = op ? `<span class="eco">${op.eco}</span>${op.name}` : "";
  }
  function showTips() {
    const verbose = A.moves.slice(0, A.ply);
    const w = MC.openingTips(verbose, "w"), b = MC.openingTips(verbose, "b");
    const all = w.map((t) => "Brancas: " + t).concat(b.map((t) => "Pretas: " + t));
    $("a-tips").innerHTML = all.map((t) => `<li>${t}</li>`).join("");
  }
  function updateNav() {
    $("a-prev").disabled = A.ply <= 0;
    $("a-next").disabled = A.ply >= A.moves.length;
  }

  MC.initAnalysis = function () {
    if (A.board) return;
    A.board = new MC.Board($("a-board"), $("a-arrowLayer"), {
      getGame: () => A.game,
      onMove: (f, t, p) => tryMove(f, t, p),
    });
    A.board.render();
    showOpening();
    $("a-flip").onclick = () => A.board.toggleFlip();
    $("a-start").onclick = () => { A.game.reset(); A.moves = []; A.ply = 0; A.prev = null; afterChange(null); };
    $("a-prev").onclick = () => { if (A.ply > 0) { A.ply--; rebuild(); A.prev = null; afterChange(null); } };
    $("a-next").onclick = () => { if (A.ply < A.moves.length) { A.ply++; rebuild(); A.prev = null; afterChange(null); } };
    $("a-loadFen").onclick = () => {
      if (A.game.load($("a-fenIn").value.trim())) { A.moves = []; A.ply = 0; A.prev = null; afterChange(null); }
      else { $("a-status").textContent = "FEN inválido"; $("a-dot").className = "dot err"; }
    };
    $("a-loadPgn").onclick = () => {
      const g = new Chess();
      if (g.load_pgn($("a-pgnIn").value.trim())) {
        A.moves = g.history({ verbose: true }); A.ply = A.moves.length; rebuild(); A.prev = null; afterChange(null);
      } else { $("a-status").textContent = "PGN inválido"; $("a-dot").className = "dot err"; }
    };
    afterChange(null);
  };
})(window.MC);
