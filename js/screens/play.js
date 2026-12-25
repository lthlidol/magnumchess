"use strict";
(function (MC) {
  const $ = MC.$;
  const START = new Chess().fen();
  const P = {
    game: new Chess(), board: null, human: "w", thinking: false,
    clockOn: false, time: { w: 0, b: 0 }, inc: 0, timer: null, over: false,
    spent: [], turnAt: 0, at: 0, flagged: false, // thinking time by half-move, start of this turn, start of the game, lost on time
    bot: null, goal: null, test: false, coach: false, // opponent (null = Stockfish), endgame goal, level test, Magno comments on each move
    wait: false, res: null, hint: null, lesson: null, // waiting for an answer to Magno, result, position of the last hint, position sent by a lesson
  };
  const tell = (text, opts) => MC.magno.say($("p-teacher"), text, opts);
  const myMoves = () => P.game.history({ verbose: true }).filter((m) => m.color === P.human).length;
  const mine = (white) => (P.human === "w" ? white : -white);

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
    P.flagged = color === P.human;
    finish(P.flagged ? 0 : 1, P.flagged ? "Seu tempo acabou." : "O tempo do adversário acabou.");
  }

  // every way a game can end comes here. res: 1 won, 0.5 drew, 0 lost
  function finish(res, text) {
    stopTimer();
    P.over = true;
    P.thinking = P.wait = false;
    P.res = res;
    renderClocks();
    setStatus(text + (res === 1 ? " Você venceu." : res === 0 ? " Você perdeu." : ""), res === 0 ? "err" : "ok");
    MC.sound.fx(res === 1 ? "win" : res === 0 ? "wrong" : "right");
    $("p-analyze").disabled = false;
    if (P.test) return scored(res);
    if (P.goal) {
      if (res) MC.profile.bump("goals");
      const again = ["Tentar de novo", start, "primary"], study = ["Estudar o tema", () => MC.openConcept(P.goal.concept)];
      return tell(res ? "Objetivo cumprido. Repita amanhã, até fazer sem pensar." : "Ainda não foi. Olhe a técnica no tema e volte: a posição é a mesma.", { mood: res ? "feliz" : "calmo", actions: [again, study] });
    }
    count();
    tell(res === 1 ? "Boa vitória. Vamos ver se ela foi limpa?" : res === 0 ? "Perder ensina mais, se você olhar onde a partida virou. Vamos ver juntos?" : "Empate. Vamos ver se havia algo melhor?",
      { mood: res === 1 ? "feliz" : "calmo", actions: [["Analisar partida", analyzeGame, "primary"], ["Nova partida", start]] });
  }
  // a game counts when it was really played
  function count() {
    if (P.counted || P.goal || (!P.over && myMoves() < 10)) return;
    P.counted = true;
    MC.profile.bump("gamesPlayed");
  }

  function renderSheet(marks) {
    const sans = P.game.history();
    MC.sheet($("p-sheet"), sans, { start: P.start, ply: sans.length, marks });
  }

  // draws the position; false when the game is over
  function refresh() {
    P.board.setHanging(P.test ? [] : MC.hangingSquares(P.game.fen()));
    P.board.render();
    renderClocks();
    renderSheet();
    if (P.goal) {
      const done = MC.coach.goalResult(P.goal, P.game, P.human, myMoves() - (P.game.turn() === P.human ? 0 : 1));
      if (done !== null) { finish(done ? 1 : 0, done ? "Objetivo cumprido." : "O objetivo não foi cumprido."); return false; }
    }
    if (!P.game.game_over()) return true;
    if (P.game.in_checkmate()) finish(P.game.turn() === P.human ? 0 : 1, "Xeque-mate.");
    else finish(.5, "Empate.");
    return false;
  }
  function clearHelp() { P.hint = null; P.board.setHint(null); P.board.setArrow(null); }

  function onUserMove(from, to, promo) {
    if (P.thinking || P.over || P.game.turn() !== P.human) return false;
    const before = P.game.fen(), mv = P.game.move({ from, to, promotion: promo || "q" });
    if (!mv) return false;
    P.spent[P.game.history().length - 1] = Date.now() - P.turnAt;
    count();
    if (P.clockOn) P.time[P.human] += P.inc;
    clearHelp();
    P.board.setLastMove(mv);
    MC.sound.fx(mv.captured ? "take" : "move");
    if (!refresh()) return true;
    if (P.coach) comment(before, mv);
    else { startTimer(); engineMove(); }
    return true;
  }

  // asks again when another screen took the engine
  async function ask(fen, opts) {
    for (;;) {
      const r = await MC.engine.analyze(fen, opts);
      if (!r.superseded) return r;
      await new Promise((ok) => setTimeout(ok, 500));
    }
  }

  // Magno looks at the move before the opponent answers. He says what went wrong, never the better move
  async function comment(before, mv) {
    const at = P.at, after = P.game.fen(), uci = mv.from + mv.to + (mv.promotion || "");
    P.thinking = true;
    stopTimer(); // his time, not yours
    setStatus("Magno olha o seu lance…", "busy");
    const a = await ask(before, { movetime: 250 }), b = await ask(after, { movetime: 250 });
    if (P.at !== at || P.game.fen() !== after) return;
    const turn = before.split(" ")[1], cl = MC.classify(mine(MC.toWhiteCp(a.top, turn)), mine(MC.toWhiteCp(b.top, turn === "w" ? "b" : "w")), a.bestmove === uci);
    const go = () => { if (P.at !== at || !P.thinking) return; P.wait = false; startTimer(); engineMove(); };
    const bad = cl.k === "mistake" || cl.k === "blunder", why = bad && MC.coach.why(before, a.bestmove, after, b.bestmove);
    // stopping the game is only worth it when there is something to explain
    if (!bad || (why.tag === "plano" && cl.k === "mistake")) {
      tell({ mistake: `${mv.san}. A posição ficou um pouco pior. Compare dois lances antes de escolher.`, best: `${mv.san}. Eu jogaria igual.`, great: `${mv.san}. Muito bom.`, good: `${mv.san}. Bom lance.`, inacc: `${mv.san}. Serve, mas dava para melhorar um pouco.` }[cl.k], { quiet: true, mood: cl.k === "best" ? "feliz" : "calmo" });
      return go();
    }
    P.wait = true;
    setStatus("Magno parou a partida. Volte o lance ou siga.", "busy");
    tell(`Espere um pouco. ${why.text}`, { mood: "alerta", actions: [["Voltar o lance", undo, "primary"], ["Seguir assim", go]] });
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

  // Stockfish: strength and style chosen by the player
  async function stockfishMove(fen) {
    const style = P.goal || P.lesson ? "equilibrado" : $("p-style").value;
    const res = await ask(fen, {
      movetime: 300,
      skill: P.goal || P.lesson ? 20 : Math.max(0, Math.min(20, +$("p-skill").value)), // endgame practice only teaches if the defence is good
      multipv: style === "equilibrado" ? 1 : 4,
    });
    let uci = res.bestmove;
    if (style !== "equilibrado" && res.lines.length > 1) {
      const bestCp = res.lines[0].cp !== undefined ? res.lines[0].cp : 10000;
      const near = res.lines.filter((l) => l.cp === undefined || bestCp - l.cp <= 70); // within 0.7
      let best = -Infinity;
      near.forEach((l) => { const s = styleScore(fen, l.move, style); if (s > best) { best = s; uci = l.move; } });
    }
    return uci;
  }

  async function engineMove() {
    if (P.over) return;
    const { at, bot } = P, fen = P.game.fen(), name = bot ? bot.name : "Stockfish";
    P.thinking = true;
    setStatus(`${name} pensa…`, "busy");
    const pause = new Promise((ok) => setTimeout(ok, 400 + Math.random() * 700)); // an instant answer feels like a machine
    const uci = bot ? MC.coach.botMove(fen, (await ask(fen, { depth: bot.depth, multipv: bot.depth <= 5 ? 40 : 8 })).lines, bot) : await stockfishMove(fen);
    await pause;
    if (P.at !== at || P.game.fen() !== fen) return; // a new game started meanwhile
    P.thinking = false;
    if (P.over) return;
    const mv = P.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (P.clockOn) P.time[P.human === "w" ? "b" : "w"] += P.inc;
    P.board.setLastMove(mv);
    MC.sound.fx(mv.captured ? "take" : "move");
    P.turnAt = Date.now();
    if (!refresh()) return;
    if (P.test && myMoves() >= MC.coach.MOVES) return decide();
    startTimer();
    setStatus(`${name} jogou ${mv.san}. Seu lance.`, "busy");
  }

  // ---- level test ----
  const testNow = () => { const t = MC.profile.get().test; return t && !t.end ? t : MC.coach.newTest((MC.profile.get().intro || {}).exp); };
  async function decide() {
    const at = P.at, fen = P.game.fen();
    P.thinking = true;
    setStatus("Limite de lances. Magno confere a posição…", "busy");
    const r = await ask(fen, { movetime: 700 });
    if (P.at !== at) return;
    const s = MC.coach.verdict(mine(MC.toWhiteCp(r.top, P.game.turn())));
    finish(s, `${MC.coach.MOVES} lances jogados.` + (s === .5 ? " Posição igual: empate." : ""));
  }
  function scored(res) {
    count();
    const t = MC.coach.scoreTest(testNow(), P.bot, res), n = t.games.length;
    MC.profile.set("test", t);
    if (!t.end) {
      return tell(`${res === 1 ? "Venceu. O próximo é mais forte." : res === 0 ? "Essa foi embora. O próximo é mais fraco." : "Empate honesto."} Por enquanto, seu nível fica perto de ${t.r}. ${n === 4 ? "Falta uma partida." : `Faltam ${MC.coach.GAMES - n} partidas.`}`,
        { mood: res === 1 ? "feliz" : "calmo", actions: [["Próxima partida", MC.startTest, "primary"], ["Continuar depois", leaveTest]] });
    }
    if (!MC.profile.get().elo.n) MC.profile.set("elo.r", t.r); // exercises start from here
    const stage = MC.course.stages[MC.coach.stageFor(t.r)];
    tell(`Pronto. Seu nível fica perto de ${t.r}. É uma estimativa minha, não um rating oficial. O seu ponto do curso é a ${stage ? stage.title : "1ª etapa"}. O que você já sabe, resolva direto na prova.`,
      { mood: "feliz", actions: [["Ir para o curso", () => MC.goTo("curso"), "primary"], ["Analisar partida", analyzeGame]] });
  }
  function leaveTest() { P.test = false; start(); }
  MC.startTest = async function () {
    MC.goTo("treino");
    await MC.library.load().catch(() => {}); // names of the stages, for the end
    begin({ test: true });
  };

  // new game with what is chosen on the screen
  function start() {
    const id = $("p-preset").value;
    begin({ goal: MC.coach.GOALS.find((g) => g.id === id) || null, lesson: id === "aula" ? P.aula : null });
  }
  function begin({ test = false, goal = null, lesson = null }) {
    stopTimer();
    Object.assign(P, { over: false, counted: false, thinking: false, wait: false, res: null, spent: [], flagged: false, test, goal, lesson });
    P.at = P.turnAt = Date.now();
    P.game.load(goal ? goal.fen : lesson ? lesson.fen : START);
    P.start = P.game.fen();
    const t = test && testNow();
    P.bot = test ? MC.coach.testBot(t) : goal || lesson ? null : MC.coach.bot($("p-bot").value) || null;
    P.coach = !test && !goal && $("p-coach").checked;
    P.human = test ? (t.games.length % 2 ? "b" : "w") : goal ? P.game.turn() : lesson ? lesson.color : $("p-color").value;
    P.clockOn = !test && !goal && $("p-clockon").checked;
    const mins = Math.max(1, Math.min(60, +$("p-clockmin").value || 5));
    P.inc = Math.max(0, Math.min(60, +$("p-clockinc").value || 0)) * 1000;
    P.time = { w: mins * 60000, b: mins * 60000 };
    P.board.flip = P.human === "b";
    P.board.sel = null;
    P.board.setLastMove(null);
    clearHelp();
    $("p-setup").hidden = test;
    $("p-testbox").hidden = !test;
    $("p-hint").disabled = $("p-undo").disabled = $("p-analyze").disabled = test; // analysing is help too
    $("p-graph").replaceChildren(); $("p-report").replaceChildren(); $("p-review").replaceChildren();
    if (test) {
      $("p-testinfo").textContent = `Partida ${t.games.length + 1} de ${MC.coach.GAMES}, contra ${P.bot.name}. Sem dica e sem voltar lance. Depois de ${MC.coach.MOVES} lances seus, a posição decide.`;
      tell(`${P.bot.name}. ${P.bot.bio} Jogue como você joga sempre.`, { mood: "pensa" });
    } else if (goal) tell(MC.coach.goalText(goal), { mood: "pensa" });
    else tell(P.bot ? `Seu adversário é ${P.bot.name}. ${P.bot.bio}` : "Hoje o adversário é o Stockfish. Procure lances firmes.", { quiet: true });
    refresh();
    if (P.game.turn() !== P.human) engineMove();
    else { startTimer(); setStatus("Seu lance.", "busy"); }
  }

  function undo() {
    if ((P.thinking && !P.wait) || P.test || !P.game.history().length) return;
    // undo back to the human's turn (one or two half-moves)
    P.game.undo();
    if (P.game.turn() !== P.human) P.game.undo();
    P.over = P.flagged = P.thinking = P.wait = false;
    P.turnAt = Date.now();
    clearHelp();
    P.board.setLastMove(P.game.history({ verbose: true }).slice(-1)[0] || null);
    refresh();
    if (P.game.turn() !== P.human) return engineMove(); // the opponent opens the game
    startTimer();
    tell("Olhe de novo. Antes de mover: xeques, capturas e ameaças.", { quiet: true, mood: "pensa" });
    setStatus("Lance desfeito. Seu lance.", "busy");
  }

  // first the piece, then the move
  async function hint() {
    if (P.game.turn() !== P.human || P.thinking || P.over || P.test) return;
    const fen = P.game.fen(), res = await ask(fen, { movetime: 400, multipv: 1 });
    if (P.game.fen() !== fen || !res.bestmove) return;
    const from = res.bestmove.slice(0, 2), again = P.hint && P.hint.fen === fen;
    if (again) { P.board.setArrow(P.hint.uci); tell(`${MC.sanOf(fen, P.hint.uci)}. Tente dizer por que, antes de jogar.`); return; }
    P.hint = { fen, uci: res.bestmove };
    P.board.setHint(from);
    tell(`Olhe para ${MC.coach.NAME[P.game.get(from).type]} em ${from}. O que essa peça pode fazer? Peça outra dica para ver o lance.`, { mood: "pensa" });
  }

  // what anyone can see on the board: the music follows it
  MC.gameMood = function () {
    const lead = Object.values(MC.pieceMap(P.game.fen())).reduce((t, p) => t + (p.type === "k" ? 0 : MC.VALUE[p.type] * (p.color === P.human ? 1 : -1)), 0);
    return { phase: MC.phaseOf(P.game.fen(), P.game.history().length), check: P.game.in_check(), lead, hurry: P.clockOn && P.time[P.human] < 30000 };
  };

  // ---- post-game analysis: eval graph + blunders ----
  async function analyzeGame() {
    const verbose = P.game.history({ verbose: true });
    const { at, spent, flagged, human, res, start: from } = P; // a new game may start meanwhile
    if (!verbose.length) { setStatus("Jogue pelo menos um lance antes de analisar.", "err"); return; }
    stopTimer();
    const rep = new Chess(from); const fens = [rep.fen()];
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
    const sum = MC.coach.game({ fens, ev, best, verbose, human, spent }), marks = {}, bad = sum.moves.filter((m) => m.bad && m.best);
    sum.moves.forEach((m) => (marks[m.i] = { inacc: "?!", mistake: "?", blunder: "??" }[m.cl.k]));
    const redo = bad.map((m) => MC.srs.addGameMistake(m.fen, m.best, m.i));
    if (P.at === at) renderSheet(marks);
    if (sum.moves.length >= 5) MC.profile.game({ at, flag: flagged, ...MC.coach.record(sum, res) }); // fewer moves say nothing
    await MC.library.load().catch(() => {}); // names of the concepts
    renderReport(sum);
    $("p-review").replaceChildren(...bad.map(mistakeItem));
    MC.motion.reveal($("p-review"));
    setStatus("Análise da partida pronta.", "ok");
    const worst = Object.entries(sum.tags).sort((a, b) => b[1] - a[1])[0];
    tell(bad.length ? `Precisão de ${sum.acc}%. O que mais pesou: ${MC.coach.TAGS[worst[0]].toLowerCase()}. Refaça as posições agora, enquanto estão frescas.` : `Precisão de ${sum.acc}% e nenhum erro grave. Suba o adversário na próxima.`,
      { mood: bad.length ? "calmo" : "feliz", actions: redo.length ? [[redo.length === 1 ? "Refazer o erro" : `Refazer os ${redo.length} erros`, () => MC.redoMistakes(redo), "primary"]] : [["Nova partida", start, "primary"]] });
  }
  const secs = (ms) => (ms < 10000 ? (ms / 1000).toFixed(1).replace(".", ",") : Math.round(ms / 1000)) + " s";
  // one mistake: what happened, the better move and where to study it
  function mistakeItem(m) {
    const li = document.createElement("li"), c = MC.library.byId[m.why.concept];
    li.append(`${m.fen.split(" ")[5]}. ${m.san}: ${m.cl.label}. ${m.why.text} Melhor era ${MC.sanOf(m.fen, m.best)}.${m.ms === null ? "" : ` Você pensou ${secs(m.ms)}.`} `);
    if (c) li.append(Object.assign(document.createElement("button"), { className: "chip", textContent: "Estudar: " + c.name, onclick: () => MC.openConcept(c.id) }));
    return li;
  }
  // accuracy, errors by phase and thinking time
  function renderReport(sum) {
    const r = MC.gameReport(sum.moves), dl = document.createElement("dl");
    const rows = [["Precisão", sum.acc + "%"], ...Object.entries(r.phases).map(([k, v]) => [k[0].toUpperCase() + k.slice(1), `${v.bad} ${v.bad === 1 ? "erro" : "erros"} em ${v.n} ${v.n === 1 ? "lance" : "lances"}`])];
    if (r.ms) rows.push(["Tempo médio por lance", secs(r.ms)]);
    if (r.bad) rows.push([`Erros jogados em menos de ${MC.FAST / 1000} s`, `${r.fast} de ${r.bad}`]);
    dl.className = "figures";
    dl.append(...rows.map(([k, v]) => { const d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = v; d.append(dt, dd); return d; }));
    $("p-report").replaceChildren(dl);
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

  MC.startPlayFrom = function (fen, color) {
    P.aula = { fen, color };
    $("p-preset").value = "aula";
    showSetup();
    start();
  };

  // only the fields that matter for what is chosen
  function showSetup() {
    const free = $("p-preset").value === "start";
    $("p-free").hidden = !free;
    $("p-sf").hidden = $("p-bot").value !== "stockfish";
    $("p-clockset").hidden = !$("p-clockon").checked;
  }

  MC.initPlay = function () {
    $("p-music").checked = MC.profile.get().settings.music;
    if (P.board) return;
    const option = (value, text) => new Option(text, value);
    $("p-goals").append(...MC.coach.GOALS.map((g) => option(g.id, g.name)));
    $("p-bot").append(...MC.coach.BOTS.map((b, i) => option(b.id, `${b.name}, força ${i + 1} de ${MC.coach.BOTS.length}`)), option("stockfish", "Stockfish, força ajustável"));
    const t = MC.profile.get().test, exp = (MC.profile.get().intro || {}).exp;
    $("p-bot").value = MC.coach.testBot(t || MC.coach.newTest(exp)).id;
    P.board = new MC.Board($("p-board"), $("p-arrowLayer"), {
      getGame: () => P.game,
      onMove: (f, to, pr) => onUserMove(f, to, pr),
      choosePromo: true,
    });
    $("p-skillVal").textContent = $("p-skill").value;
    $("p-skill").addEventListener("input", () => ($("p-skillVal").textContent = $("p-skill").value));
    ["p-preset", "p-bot", "p-clockon"].forEach((id) => ($(id).onchange = showSetup));
    $("p-coach").onchange = () => { if (!P.test && !P.goal) P.coach = $("p-coach").checked; };
    $("p-music").onchange = () => { MC.profile.set("settings.music", $("p-music").checked); MC.sound.apply(); };
    $("p-start").onclick = start;
    $("p-hint").onclick = hint;
    $("p-flip").onclick = () => P.board.toggleFlip();
    $("p-undo").onclick = undo;
    $("p-analyze").onclick = analyzeGame;
    $("p-testout").onclick = leaveTest;
    MC.motion.hold($("p-resign"), "Desistir", () => { if (!P.over && P.game.history().length) { P.wait = false; finish(0, "Você desistiu."); } });
    showSetup();
    start();
  };
})(window.MC);
