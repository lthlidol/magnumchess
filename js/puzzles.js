"use strict";
(function (MC) {
  const $ = MC.$;
  const FALLBACK = [
    { fen: "4R1k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1", solution: ["e8d8"], theme: "mateIn1" },
    { fen: "7k/6pp/8/8/8/8/6PP/5R1K w - - 0 1", solution: ["f1f8"], theme: "mateIn1" },
    { fen: "k7/8/1K6/8/8/8/8/7R w - - 0 1", solution: ["h1h8"], theme: "mateIn1" },
  ];

  const P = { game: null, solution: [], idx: 0, board: null, solverColor: "w" };

  function setStatus(t, cls) { $("pz-status").textContent = t; $("pz-dot").className = "dot" + (cls ? " " + cls : ""); }

  function startFrom(fen, solution, opponentFirst) {
    P.game = new Chess(fen);
    P.solution = solution;
    P.idx = 0;
    if (opponentFirst && solution.length) {
      playUci(solution[0]);
      P.idx = 1;
    }
    P.solverColor = P.game.turn();
    P.board.flip = P.solverColor === "b";
    P.board.setLastMove(null);
    P.board.setArrow(null);
    P.board.render();
    setStatus("Seu lance. Ache a melhor jogada.", "busy");
  }

  function playUci(uci) {
    P.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : "q" });
  }

  function onUserMove(from, to, promo) {
    const want = P.solution[P.idx];
    const uci = from + to + (promo && want.length > 4 ? promo : "");
    const normWant = want.slice(0, 4);
    if (uci.slice(0, 4) !== normWant) {
      setStatus("Não é a melhor. Tente de novo.", "err");
      return false; // board won't apply
    }
    playUci(want);
    P.idx++;
    P.board.setLastMove({ from: want.slice(0, 2), to: want.slice(2, 4) });
    if (P.idx >= P.solution.length) {
      P.board.render();
      if (MC.profile) MC.profile.bump("puzzlesSolved");
      setStatus("Resolvido! 🎉 Clique em Novo puzzle.", "ok");
      return true;
    }
    // opponent reply
    playUci(P.solution[P.idx]);
    P.board.setLastMove({ from: P.solution[P.idx].slice(0, 2), to: P.solution[P.idx].slice(2, 4) });
    P.idx++;
    P.board.render();
    if (P.idx >= P.solution.length) setStatus("Resolvido! 🎉", "ok");
    else setStatus("Certo! Continue.", "busy");
    return true;
  }

  async function newPuzzle() {
    if (MC.profile) MC.profile.bump("puzzlesTried");
    setStatus("Carregando puzzle…", "busy");
    const angle = $("pz-theme").value;
    try {
      const url = "https://lichess.org/api/puzzle/next" + (angle ? "?angle=" + angle : "");
      const r = await fetch(url, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json();
      const g = new Chess();
      if (!g.load_pgn(d.game.pgn)) throw new Error("pgn");
      const hist = g.history({ verbose: true });
      const pos = new Chess();
      for (let i = 0; i < d.puzzle.initialPly && i < hist.length; i++) pos.move(hist[i]);
      $("pz-meta").textContent = `Rating ~${d.puzzle.rating} · ${(d.puzzle.themes || []).slice(0, 3).join(", ")}`;
      startFrom(pos.fen(), d.puzzle.solution, true);
    } catch (e) {
      // offline / blocked -> bundled mate-in-1
      const p = FALLBACK[Math.floor(Math.random() * FALLBACK.length)];
      $("pz-meta").textContent = "Offline: mate em 1 (lichess indisponível)";
      startFrom(p.fen, p.solution, false);
    }
  }

  function hint() {
    if (P.idx < P.solution.length) P.board.setArrow(P.solution[P.idx].slice(0, 4));
  }
  function solve() {
    while (P.idx < P.solution.length) { playUci(P.solution[P.idx]); P.idx++; }
    P.board.setArrow(null);
    P.board.render();
    setStatus("Solução mostrada.", "ok");
  }

  MC.initPuzzles = function () {
    if (P.board) return;
    P.board = new MC.Board($("pz-board"), $("pz-arrowLayer"), {
      getGame: () => P.game || new Chess(),
      onMove: (f, t, p) => onUserMove(f, t, p),
    });
    $("pz-new").onclick = newPuzzle;
    $("pz-hint").onclick = hint;
    $("pz-solve").onclick = solve;
    newPuzzle();
  };
})(window.MC);
