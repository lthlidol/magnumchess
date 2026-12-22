"use strict";
(function (MC) {
  const $ = MC.$;
  let offlineSet = [];
  fetch("puzzles-offline.json").then((r) => r.json()).then((a) => (offlineSet = a)).catch(() => (offlineSet = []));

  const P = { game: null, solution: [], idx: 0, board: null, id: null, hintLevel: 0, failed: false };

  function setStatus(t, cls) { $("pz-status").textContent = t; $("pz-dot").className = "dot" + (cls ? " " + cls : ""); }
  function playUci(uci) { P.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : "q" }); }

  function startFrom(id, fen, solution, opponentFirst) {
    P.game = new Chess(fen);
    P.solution = solution;
    P.idx = 0;
    P.id = id;
    P.hintLevel = 0;
    P.failed = false;
    if (opponentFirst && solution.length) { playUci(solution[0]); P.idx = 1; }
    P.board.flip = P.game.turn() === "b";
    P.board.setHint(null);
    P.board.setArrow(null);
    P.board.setLastMove(null);
    P.board.render();
    setStatus("Seu lance. Ache a melhor jogada.", "busy");
  }

  function onUserMove(from, to, promo) {
    const want = P.solution[P.idx];
    if (!want) return false;
    const uci = from + to + (promo && want.length > 4 ? promo : "");
    if (uci.slice(0, 4) !== want.slice(0, 4)) {
      P.failed = true;
      setStatus("Não é a melhor. Tente de novo.", "err");
      return false;
    }
    playUci(want);
    P.idx++;
    P.board.setHint(null); P.board.setArrow(null);
    P.board.setLastMove({ from: want.slice(0, 2), to: want.slice(2, 4) });
    if (P.idx >= P.solution.length) return finish();
    playUci(P.solution[P.idx]);
    P.board.setLastMove({ from: P.solution[P.idx].slice(0, 2), to: P.solution[P.idx].slice(2, 4) });
    P.idx++;
    P.board.render();
    if (P.idx >= P.solution.length) return finish();
    setStatus("Certo! Continue.", "busy");
    return true;
  }

  function finish() {
    P.board.render();
    const success = !P.failed && P.hintLevel === 0;
    if (MC.profile) MC.profile.bump("puzzlesSolved");
    if (MC.srs && P.id) MC.srs.record(P.id, success);
    setStatus(success ? "Resolvido! 🎉" : "Resolvido (com ajuda). Próximo!", "ok");
    updateSrInfo();
    return true;
  }

  function pickOffline() {
    const theme = $("pz-theme").value;
    let pool = offlineSet;
    if (theme) { const f = offlineSet.filter((p) => (p.themes || []).includes(theme)); if (f.length) pool = f; }
    if (!pool.length) return null;
    return pool[(Math.random() * pool.length) | 0];
  }

  async function newPuzzle() {
    if (MC.profile) MC.profile.bump("puzzlesTried");
    const src = $("pz-source").value;
    setStatus("Carregando puzzle…", "busy");
    $("pz-meta").textContent = "";

    if (src === "mistakes") {
      const m = MC.srs ? MC.srs.mistakes() : [];
      if (!m.length) { setStatus("Sem erros guardados. Faça uma Revisão primeiro.", "err"); return; }
      const p = m[(Math.random() * m.length) | 0];
      $("pz-meta").textContent = "Seu erro — ache o melhor lance";
      startFrom(p.id, p.fen, p.solution, false);
      return;
    }
    if (src === "srs") {
      const pool = offlineSet.concat(MC.srs ? MC.srs.mistakes() : []);
      const q = MC.srs ? MC.srs.dueQueue(pool) : pool;
      if (!q.length) { setStatus("Nada para revisar agora. Volte depois.", "ok"); return; }
      const p = q[0];
      $("pz-meta").textContent = "Revisão espaçada";
      startFrom(p.id, p.fen, p.solution, (p.themes || []).length > 1 || /mate/.test(p.theme || "") ? false : false);
      return;
    }
    if (src === "offline") {
      const p = pickOffline();
      if (!p) { setStatus("Sem puzzles offline para esse tema. Use Online.", "err"); return; }
      $("pz-meta").textContent = "Offline · " + (p.themes || []).slice(0, 2).join(", ");
      startFrom(p.id, p.fen, p.solution, false); // local mates: you move first
      return;
    }
    // online (lichess)
    try {
      const angle = $("pz-theme").value;
      const r = await fetch("https://lichess.org/api/puzzle/next" + (angle ? "?angle=" + angle : ""), { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json();
      const g = new Chess();
      if (!g.load_pgn(d.game.pgn)) throw new Error("pgn");
      const hist = g.history({ verbose: true });
      const pos = new Chess();
      for (let i = 0; i < d.puzzle.initialPly && i < hist.length; i++) pos.move(hist[i]);
      $("pz-meta").textContent = `lichess · rating ~${d.puzzle.rating} · ${(d.puzzle.themes || []).slice(0, 3).join(", ")}`;
      startFrom(d.puzzle.id, pos.fen(), d.puzzle.solution, true);
    } catch (e) {
      const p = pickOffline();
      if (p) { $("pz-meta").textContent = "Online indisponível → offline mate em 1"; startFrom(p.id, p.fen, p.solution, false); }
      else setStatus("Online indisponível e sem offline.", "err");
    }
  }

  function hint() {
    const want = P.solution[P.idx];
    if (!want) return;
    P.hintLevel++;
    if (P.hintLevel === 1) { P.board.setHint(want.slice(0, 2)); setStatus("Dica: mova esta peça.", "busy"); }
    else if (P.hintLevel === 2) { P.board.setArrow(want.slice(0, 4)); setStatus("Dica: este é o lance.", "busy"); }
    else { while (P.idx < P.solution.length) { playUci(P.solution[P.idx]); P.idx++; } P.board.setArrow(null); P.board.setHint(null); P.board.render(); if (MC.srs && P.id) MC.srs.record(P.id, false); setStatus("Solução mostrada.", "ok"); updateSrInfo(); }
  }

  function solve() {
    if (!P.solution.length) return;
    while (P.idx < P.solution.length) { playUci(P.solution[P.idx]); P.idx++; }
    P.board.setArrow(null); P.board.setHint(null); P.board.render();
    if (MC.srs && P.id) MC.srs.record(P.id, false);
    setStatus("Solução mostrada.", "ok");
    updateSrInfo();
  }

  function updateSrInfo() {
    if (!MC.srs) return;
    const pool = offlineSet.concat(MC.srs.mistakes());
    $("pz-srinfo").textContent = `A revisar agora: ${MC.srs.dueQueue(pool).length} · erros guardados: ${MC.srs.mistakes().length}`;
  }

  MC.initPuzzles = function () {
    if (P.board) { updateSrInfo(); return; }
    P.board = new MC.Board($("pz-board"), $("pz-arrowLayer"), {
      getGame: () => P.game || new Chess(),
      onMove: (f, t, p) => onUserMove(f, t, p),
    });
    $("pz-new").onclick = newPuzzle;
    $("pz-hint").onclick = hint;
    $("pz-solve").onclick = solve;
    updateSrInfo();
    newPuzzle();
  };
})(window.MC);
