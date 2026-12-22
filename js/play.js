"use strict";
(function (MC) {
  const $ = MC.$;
  const PRESETS = {
    start: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    kq: "4k3/8/8/8/8/8/8/3QK3 w - - 0 1",
    kr: "4k3/8/8/8/8/8/8/4K2R w K - 0 1",
    kp: "4k3/8/8/4P3/8/8/8/4K3 w - - 0 1",
  };
  const P = { game: new Chess(), board: null, human: "w", thinking: false };

  function setStatus(t, cls) { $("p-status").textContent = t; $("p-dot").className = "dot" + (cls ? " " + cls : ""); }

  function refresh() {
    P.board.setHanging(MC.hangingSquares(P.game.fen()));
    P.board.render();
    if (P.game.game_over()) {
      let r = "Fim de jogo.";
      if (P.game.in_checkmate()) r = (P.game.turn() === P.human ? "Xeque-mate. Você perdeu." : "Xeque-mate! Você venceu.");
      else if (P.game.in_draw()) r = "Empate.";
      setStatus(r, "ok");
      return false;
    }
    return true;
  }

  function onUserMove(from, to, promo) {
    if (P.thinking || P.game.turn() !== P.human) return false;
    const mv = P.game.move({ from, to, promotion: promo || "q" });
    if (!mv) return false;
    P.board.setLastMove(mv);
    if (refresh()) engineMove();
    return true;
  }

  async function engineMove() {
    P.thinking = true;
    setStatus("Motor pensando…", "busy");
    const res = await MC.engine.analyze(P.game.fen(), {
      movetime: 300,
      skill: Math.max(0, Math.min(20, +$("p-skill").value)),
      multipv: 1,
    });
    P.thinking = false;
    if (!res.bestmove) { refresh(); return; }
    const mv = P.game.move({ from: res.bestmove.slice(0, 2), to: res.bestmove.slice(2, 4), promotion: "q" });
    P.board.setLastMove(mv);
    if (refresh()) setStatus("Seu lance.", "busy");
  }

  function start() {
    if (MC.profile) MC.profile.bump("gamesPlayed");
    const fen = PRESETS[$("p-preset").value] || PRESETS.start;
    P.game.load(fen);
    P.human = $("p-color").value;
    P.board.flip = P.human === "b";
    P.board.setArrow(null);
    P.board.setLastMove(null);
    if (refresh()) {
      if (P.game.turn() !== P.human) engineMove();
      else setStatus("Seu lance.", "busy");
    }
  }

  async function hint() {
    if (P.game.turn() !== P.human || P.thinking) return;
    const res = await MC.engine.analyze(P.game.fen(), { movetime: 400, multipv: 1 });
    if (res.bestmove) P.board.setArrow(res.bestmove);
  }

  MC.initPlay = function () {
    if (P.board) return;
    P.board = new MC.Board($("p-board"), $("p-arrowLayer"), {
      getGame: () => P.game,
      onMove: (f, t, pr) => onUserMove(f, t, pr),
    });
    $("p-skillVal").textContent = $("p-skill").value;
    $("p-skill").addEventListener("input", () => ($("p-skillVal").textContent = $("p-skill").value));
    $("p-start").onclick = start;
    $("p-hint").onclick = hint;
    $("p-flip").onclick = () => P.board.toggleFlip();
    start();
  };
})(window.MC);
