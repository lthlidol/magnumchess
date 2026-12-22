"use strict";
(function (MC) {
  const $ = MC.$;
  const PRESETS = {
    start: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    kq: "4k3/8/8/8/8/8/8/3QK3 w - - 0 1",
    kr: "4k3/8/8/8/8/8/8/4K2R w K - 0 1",
    kp: "4k3/8/8/4P3/8/8/8/4K3 w - - 0 1",
  };
  const P = {
    game: new Chess(), board: null, human: "w", thinking: false,
    clockOn: false, time: { w: 0, b: 0 }, inc: 0, timer: null, over: false,
    spent: [], turnAt: 0, at: 0, flagged: false, // thinking time by half-move, start of this turn, start of the game, lost on time
  };

  function setStatus(t, cls) { $("p-status").textContent = t; $("p-dot").className = "dot" + (cls ? " " + cls : ""); }

  // ---- clock ----
  function fmt(ms) {
    if (ms < 0) ms = 0;
    const s = Math.ceil(ms / 1000);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function renderClocks() {
    $("p-clocks").hidden = !P.clockOn;
    $("p-clock-w").lastElementChild.textContent = fmt(P.time.w);
    $("p-clock-b").lastElementChild.textContent = fmt(P.time.b);
    $("p-clock-w").classList.toggle("active", P.clockOn && !P.over && P.game.turn() === "w");
    $("p-clock-b").classList.toggle("active", P.clockOn && !P.over && P.game.turn() === "b");
  }
  function stopTimer() { if (P.timer) { clearInterval(P.timer); P.timer = null; } }
  function startTimer() {
    stopTimer();
    if (!P.clockOn || P.over) return;
    let last = Date.now();
    P.timer = setInterval(() => {
      const now = Date.now(), d = now - last; last = now;
      const t = P.game.turn();
      P.time[t] -= d;
      if (P.time[t] <= 0) { P.time[t] = 0; renderClocks(); flag(t); return; }
      renderClocks();
    }, 100);
  }
  function flag(color) {
    stopTimer(); P.over = true;
    P.flagged = color === P.human;
    setStatus((color === P.human ? "Seu tempo acabou. Você perdeu." : "Tempo do motor acabou. Você venceu."), "ok");
  }

  function renderSheet(marks) {
    const sans = P.game.history();
    MC.sheet($("p-sheet"), sans, { start: P.start, ply: sans.length, marks });
  }

  function refresh() {
    P.board.setHanging(MC.hangingSquares(P.game.fen()));
    P.board.render();
    renderClocks();
    renderSheet();
    if (P.game.game_over()) {
      P.over = true; stopTimer();
      let r = "Fim de jogo.";
      if (P.game.in_checkmate()) r = P.game.turn() === P.human ? "Xeque-mate. Você perdeu." : "Xeque-mate! Você venceu.";
      else if (P.game.in_draw()) r = "Empate.";
      setStatus(r, "ok");
      return false;
    }
    return true;
  }

  function onUserMove(from, to, promo) {
    if (P.thinking || P.over || P.game.turn() !== P.human) return false;
    const mv = P.game.move({ from, to, promotion: promo || "q" });
    if (!mv) return false;
    P.spent[P.game.history().length - 1] = Date.now() - P.turnAt;
    if (!P.counted) { P.counted = true; MC.profile.bump("gamesPlayed"); }
    if (P.clockOn) P.time[P.human] += P.inc;
    P.board.setLastMove(mv);
    if (refresh()) { startTimer(); engineMove(); }
    return true;
  }

  // ---- style-biased move choice ----
  function styleScore(fen, uci, style) {
    const g = new Chess(fen);
    const mv = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
    if (!mv) return 0;
    const fileC = Math.abs("abcdefgh".indexOf(mv.to[0]) - 3.5);
    const centre = 4 - fileC; // higher = more central file
    const cap = mv.flags.includes("c") || mv.flags.includes("e");
    const check = g.in_check();
    const castle = mv.flags.includes("k") || mv.flags.includes("q");
    const dev = (mv.piece === "n" || mv.piece === "b") ? 1 : 0;
    switch (style) {
      case "agressivo": return (cap ? 3 : 0) + (check ? 3 : 0) + centre * 0.3;
      case "tatico": return (cap ? 2 : 0) + (check ? 2 : 0) + (mv.promotion ? 3 : 0);
      case "defensivo": return (castle ? 4 : 0) + (cap ? 0.5 : 1.2) - (check ? 0 : 0);
      case "posicional": return centre * 0.8 + dev * 2 + (castle ? 2 : 0);
      default: return 0;
    }
  }

  async function engineMove() {
    if (P.over) return;
    P.thinking = true;
    setStatus("Motor pensando…", "busy");
    const style = $("p-style").value;
    const fen = P.game.fen();
    const res = await MC.engine.analyze(fen, {
      movetime: 300,
      skill: Math.max(0, Math.min(20, +$("p-skill").value)),
      multipv: style === "equilibrado" ? 1 : 4,
    });
    if (P.game.fen() !== fen) return; // a new game started meanwhile
    P.thinking = false;
    if (P.over) return;
    let uci = res.bestmove;
    if (style !== "equilibrado" && res.lines && res.lines.length > 1) {
      const bestCp = res.lines[0].cp !== undefined ? res.lines[0].cp : 10000;
      const near = res.lines.filter((l) => l.cp === undefined || bestCp - l.cp <= 70); // within 0.7
      let best = -Infinity;
      near.forEach((l) => { const s = styleScore(P.game.fen(), l.move, style); if (s > best) { best = s; uci = l.move; } });
    }
    if (!uci) { refresh(); return; }
    const mv = P.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: "q" });
    if (P.clockOn) P.time[P.human === "w" ? "b" : "w"] += P.inc;
    P.board.setLastMove(mv);
    P.turnAt = Date.now();
    if (refresh()) { startTimer(); setStatus(`Motor jogou ${mv.san}. Seu lance.`, "busy"); }
  }

  function start() {
    stopTimer(); P.over = false; P.counted = false; P.thinking = false;
    P.spent = []; P.at = P.turnAt = Date.now(); P.flagged = false;
    P.game.load(PRESETS[$("p-preset").value] || PRESETS.start);
    P.start = P.game.fen();
    P.human = $("p-color").value;
    P.clockOn = $("p-clockon").checked;
    const mins = Math.max(1, Math.min(60, +$("p-clockmin").value || 5));
    P.inc = Math.max(0, Math.min(60, +$("p-clockinc").value || 0)) * 1000;
    P.time = { w: mins * 60000, b: mins * 60000 };
    P.board.flip = P.human === "b";
    P.board.setArrow(null); P.board.setLastMove(null);
    $("p-graph").innerHTML = ""; $("p-report").replaceChildren(); $("p-review").innerHTML = "";
    if (refresh()) {
      if (P.game.turn() !== P.human) engineMove();
      else { startTimer(); setStatus("Seu lance.", "busy"); }
    }
  }

  function undo() {
    if (P.thinking) return;
    // undo back to the human's turn (one or two half-moves)
    P.game.undo();
    if (P.game.turn() !== P.human) P.game.undo();
    P.over = P.flagged = false;
    P.turnAt = Date.now();
    P.board.setLastMove(P.game.history({ verbose: true }).slice(-1)[0] || null);
    refresh();
    startTimer();
    setStatus("Lance desfeito. Seu lance.", "busy");
  }

  async function hint() {
    if (P.game.turn() !== P.human || P.thinking || P.over) return;
    const res = await MC.engine.analyze(P.game.fen(), { movetime: 400, multipv: 1 });
    if (res.bestmove) P.board.setArrow(res.bestmove);
  }

  // ---- post-game analysis: eval graph + blunders ----
  async function analyzeGame() {
    const verbose = P.game.history({ verbose: true });
    const { at, spent, flagged, human } = P; // a new game may start meanwhile
    if (!verbose.length) { setStatus("Jogue pelo menos um lance antes de analisar.", "err"); return; }
    stopTimer();
    const rep = new Chess(P.start); const fens = [rep.fen()];
    for (const m of verbose) { rep.move(m); fens.push(rep.fen()); }
    const ev = new Array(fens.length), best = new Array(fens.length);
    const bar = MC.motion.progress($("p-analyze"));
    for (let i = 0; i < fens.length; i++) {
      bar.set(i / fens.length);
      setStatus(`Analisando partida ${i + 1}/${fens.length}…`, "busy");
      const turn = fens[i].split(" ")[1];
      const r = await MC.engine.analyze(fens[i], { movetime: 150, multipv: 1 });
      ev[i] = MC.toWhiteCp(r.top, turn); best[i] = r.bestmove;
    }
    bar.end(true);
    drawGraph(ev);
    // human blunders
    const items = [], marks = {}, mine = [];
    let saved = 0;
    for (let i = 0; i < verbose.length; i++) {
      if (verbose[i].color !== human) continue;
      const s = verbose[i].color, toS = (w) => (s === "w" ? w : -w);
      const loss = Math.max(0, toS(ev[i]) - toS(ev[i + 1]));
      const cl = MC.classify(loss, best[i] === verbose[i].from + verbose[i].to + (verbose[i].promotion || ""));
      marks[i] = { inacc: "?!", mistake: "?", blunder: "??" }[cl.k];
      const bad = cl.k === "mistake" || cl.k === "blunder", ms = spent[i] ?? null;
      mine.push({ phase: MC.phaseOf(fens[i], i), ms, bad });
      if (loss > 150 && best[i]) { MC.srs.addGameMistake(fens[i], best[i], i); saved++; }
      if (bad)
        items.push(`${fens[i].split(" ")[5]}. ${verbose[i].san}: ${cl.label}${best[i] ? ". Melhor era " + MC.sanOf(fens[i], best[i]) : ""}.${ms === null ? "" : ` Você pensou ${secs(ms)}.`}`);
    }
    if (P.at === at) renderSheet(marks);
    renderReport(mine, saved, { at, flag: flagged });
    $("p-review").innerHTML = items.length ? items.map((t) => `<li>${t}</li>`).join("") : "<li>Sem erros graves. Bom jogo!</li>";
    MC.motion.reveal($("p-review"));
    setStatus("Análise da partida pronta.", "ok");
  }
  const secs = (ms) => (ms < 10000 ? (ms / 1000).toFixed(1).replace(".", ",") : Math.round(ms / 1000)) + " s";
  // errors by phase and thinking time; saved in the profile for the competencies of time and emotions
  function renderReport(mine, saved, game) {
    const r = MC.gameReport(mine), box = $("p-report"), dl = document.createElement("dl");
    if (r.n >= 5) MC.profile.game({ ...game, ...r }); // fewer moves say nothing
    const rows = Object.entries(r.phases).map(([k, v]) => [k[0].toUpperCase() + k.slice(1), `${v.bad} ${v.bad === 1 ? "erro" : "erros"} em ${v.n} ${v.n === 1 ? "lance" : "lances"}`]);
    if (r.ms) rows.push(["Tempo médio por lance", secs(r.ms)]);
    if (r.bad) rows.push([`Erros jogados em menos de ${MC.FAST / 1000} s`, `${r.fast} de ${r.bad}`]);
    dl.className = "figures";
    dl.append(...rows.map(([k, v]) => { const d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = v; d.append(dt, dd); return d; }));
    box.replaceChildren(dl);
    if (!saved) return;
    const b = document.createElement("button");
    b.textContent = saved === 1 ? "Treinar o erro desta partida" : `Treinar os ${saved} erros desta partida`;
    b.onclick = () => MC.openPuzzles("", "mistakes");
    box.append(b);
  }
  function drawGraph(ev) {
    const w = 260, h = 70, n = ev.length;
    const clamp = (x) => Math.max(-800, Math.min(800, x));
    const pts = ev.map((e, i) => {
      const x = n > 1 ? (i / (n - 1)) * w : 0;
      const y = h / 2 - (clamp(e) / 800) * (h / 2);
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    $("p-graph").innerHTML =
      `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="evalgraph" role="img" aria-label="Avaliação ao longo da partida: acima da linha, melhor para as brancas"><line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}"/>` +
      `<polyline points="${pts}"/></svg><p class="note">Acima da linha, melhor para as brancas.</p>`;
  }

  // full strength: endgame practice only teaches if the defence is good
  MC.startPlayFrom = function (fen, color) {
    PRESETS.aula = fen;
    $("p-preset").value = "aula";
    $("p-color").value = color;
    $("p-skill").value = 20;
    $("p-skillVal").textContent = 20;
    start();
  };

  MC.initPlay = function () {
    if (P.board) return;
    P.board = new MC.Board($("p-board"), $("p-arrowLayer"), {
      getGame: () => P.game,
      onMove: (f, t, pr) => onUserMove(f, t, pr),
    });
    $("p-skillVal").textContent = $("p-skill").value;
    $("p-skill").addEventListener("input", () => ($("p-skillVal").textContent = $("p-skill").value));
    $("p-start").onclick = start;
    $("p-clockon").onchange = () => ($("p-clockset").hidden = !$("p-clockon").checked);
    $("p-hint").onclick = hint;
    $("p-flip").onclick = () => P.board.toggleFlip();
    $("p-undo").onclick = undo;
    $("p-analyze").onclick = analyzeGame;
    start();
  };
})(window.MC);
