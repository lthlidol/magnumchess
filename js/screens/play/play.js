"use strict";
(function (MC) {
  const $ = MC.$;
  const START = new Chess().fen();
  const P = {
    game: new Chess(), board: null, human: "w", thinking: false,
    clockOn: false, time: { w: 0, b: 0 }, inc: 0, timer: null, over: false,
    spent: [], turnAt: 0, at: 0, flagged: false, // thinking time by half-move, start of this turn, start of the game, lost on time
    bot: null, goal: null, test: false, coach: false, tower: false, fight: null, pace: null, warned: false, // pace: timed game of the campeonato, {mode, mins, cup}; warned: the last seconds were announced. opponent (null = Stockfish), endgame goal, level test, Magno comments on each move, which Torre and the counters of its fight
    paused: false, // an unfinished game is on the board, waiting for the player to go on
    rule: null, extra: false, // Torre: what changes on this floor (MC.tower.rule), and whether that rule ended the fight
    wait: false, res: null, hint: null, lesson: null, // waiting for an answer to Magno, result, position of the last hint, position sent by a lesson
  };
  const MOVES = P.game.moves; // of chess.js, before any rule of the Torre
  // kept, because the player may be on another screen or come back to it
  const tell = (text, opts) => { P.said = [text, opts]; if ($("tab-treino").classList.contains("on")) MC.magno.tell(text, opts); };
  // why the rules ended this game; empty when it was the clock, a resignation or the end of a challenge
  function reason() {
    const g = P.game;
    return P.extra ? "" : g.in_checkmate() ? "O rei está em xeque e não tem saída."
      : g.in_stalemate() ? "O rei não está em xeque, mas não tem lance. É empate."
      : g.insufficient_material() ? "Com essas peças, ninguém consegue dar mate."
      : g.in_threefold_repetition() ? "A mesma posição apareceu três vezes. É empate."
      : +g.fen().split(" ")[4] >= 100 ? "Foram 50 lances sem captura nem peão movido. É empate." : "";
  }
  // at the end of a game he only talks, with the face of the result; what to do next takes the place of Dica and Desfazer. The first action is the main one
  function tellEnd(text, actions) {
    const { at } = P, words = [reason(), text].filter(Boolean).join(" "), opts = { mood: P.res === 1 ? "feliz" : P.res === 0 ? "consola" : "pensa", stay: true }, said = (P.said = [words, opts]);
    $("p-ctrl").hidden = true;
    $("p-ends").hidden = false;
    $("p-ends").replaceChildren(...actions.map(([label, go], i) => endButton(label, go, i ? "" : "primary")));
    MC.effects.after(() => { if (P.at === at && P.said === said) tell(words, opts); });
  }
  const endButton = (label, go, cls) => Object.assign(document.createElement("button"), { textContent: label, className: cls, onclick: go });
  const myMoves = () => P.game.history({ verbose: true }).filter((m) => m.color === P.human).length;
  const mine = (white) => (P.human === "w" ? white : -white);

  function setStatus(t, cls) { $("p-status").textContent = t; $("p-dot").className = "dot" + (cls ? " " + cls : ""); }

  // ---- clock ----
  function fmt(ms) {
    if (ms < 0) ms = 0;
    if (ms < 10000) return "0:0" + (ms / 1000).toFixed(1).replace(".", ","); // every tenth counts
    const s = Math.ceil(ms / 1000);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function renderClocks() {
    $("p-clocks").hidden = !P.clockOn;
    $("p-clock-w").lastElementChild.textContent = fmt(P.time.w);
    $("p-clock-b").lastElementChild.textContent = fmt(P.time.b);
    for (const c of ["w", "b"]) $("p-clock-" + c).classList.toggle("low", P.clockOn && !P.over && P.time[c] < 10000);
    $("p-clock-w").classList.toggle("active", P.clockOn && !P.over && P.game.turn() === "w");
    $("p-clock-b").classList.toggle("active", P.clockOn && !P.over && P.game.turn() === "b");
  }
  function stopTimer() { P.held = false; if (P.timer) { clearInterval(P.timer); P.timer = null; } }
  const timeUp = () => P.clockOn && Math.min(P.time.w, P.time.b) <= 0;
  function startTimer() {
    stopTimer();
    if (!P.clockOn || P.over) return;
    if (MC.engine.down) { P.held = true; return; } // nobody loses on time because the engine stopped
    let last = Date.now();
    P.timer = setInterval(() => {
      const now = Date.now(), d = now - last; last = now;
      const t = P.game.turn();
      P.time[t] -= d;
      if (t === P.human && !P.warned && P.time[t] < Math.min(20000, P.total * .2)) { P.warned = true; MC.sound.fx("low"); }
      if (P.time[t] <= 0) { P.time[t] = 0; renderClocks(); flag(t); return; }
      renderClocks();
    }, 100);
  }
  function flag(color) {
    if (MC.cup.noMate(P.game.fen(), color === "w" ? "b" : "w")) return finish(.5, "O tempo acabou, mas quem tinha relógio não tinha peças para o mate. Empate.");
    P.flagged = color === P.human;
    finish(P.flagged ? 0 : 1, P.flagged ? "Seu tempo acabou." : "O tempo do adversário acabou.");
  }

  // ---- unfinished game: written at every half-move, so closing or reloading the page loses nothing ----
  function keep() {
    if (P.paused || !P.board) return;
    const moves = P.game.history();
    if (P.over || (!moves.length && !P.pace)) return MC.keep.drop("play");
    MC.keep.set("play", { savedAt: Date.now(), at: P.at, start: P.start, moves, human: P.human, bot: P.bot ? P.bot.id : "stockfish", level: P.bot ? P.bot.r : 0, helped: P.helped, foe: P.bot ? P.bot.name : "Stockfish", mine: myMoves(), coach: P.coach,
      test: P.test, goal: P.goal && P.goal.id, lesson: P.lesson, tower: P.tower, floor: P.tower ? MC.towerRun(P.tower).floor : 0, pace: P.pace, fight: P.fight, undo: P.saved, counted: P.counted, met: P.met, lived: P.lived,
      clockOn: P.clockOn, time: P.time, inc: P.inc, total: P.total, spent: P.spent, skill: $("p-skill").value, style: $("p-style").value });
  }
  const versus = (name) => `Contra ${name === "Máquina" ? "a Máquina" : name}`;
  MC.gameLength = (s) => (!s.mine ? "logo no começo" : s.mine === 1 ? "1 lance seu" : `${s.mine} lances seus`);
  MC.savedGame = () => {
    const s = MC.keep.get("play");
    if (!s || !Array.isArray(s.moves)) return null;
    // a game begun before the machine, against someone who now lives in the Torre: the machine takes the place
    if (s.level === undefined && !s.tower && s.bot !== "stockfish") Object.assign(s, { bot: "maquina", foe: "Máquina", level: MC.coach.level(MC.profile.get()) });
    return s;
  };
  // on a phone a game has the screen for itself: no header, no row of screens
  const focus = (on) => $("tab-treino").classList.toggle("focus", on);
  // the X of a game: it is kept, and waits here with the rest of the site in reach. Torre and Campeonato have a screen of their own to go back to, and the clock of a round does not stop
  function leave() {
    if (P.over) return MC.goTo("inicio");
    if (P.tower || P.pace) return MC.goTo(P.tower ? "torre" : "campeonato");
    keep();
    const s = MC.savedGame();
    if (s) revive(s);
    focus(false);
  }
  // puts the kept game on the board. asked = the player pressed a button that leads to this very game; otherwise it waits, and offers
  function revive(s, next) {
    if (next && !(next.tower ? next.tower === s.tower : next.test ? s.test : next.pace && next.pace.cup && s.pace && s.pace.cup)) return false;
    try { begin({ test: s.test, goal: MC.coach.goal(s.goal), lesson: s.lesson, tower: s.tower, pace: s.pace }, s); }
    catch (e) { MC.keep.drop("play"); return false; } // the Torre or the championship it belonged to is gone
    const go = () => {
      P.paused = P.thinking = false;
      focus(true);
      $("p-resume").hidden = true;
      $("p-setup").hidden = !!(P.test || P.tower || P.pace);
      P.turnAt = Date.now();
      const my = P.game.turn() === P.human;
      if (P.pace && my) P.time[P.human] = Math.max(0, s.time[P.human] - (Date.now() - s.savedAt)); // as on any server, its clock did not stop
      keep();
      if (my) { startTimer(); setStatus("Seu lance.", "busy"); } else engineMove();
    };
    if (next) { go(); return true; }
    P.paused = P.thinking = true;
    focus(false);
    $("p-setup").hidden = true;
    $("p-resume").hidden = false;
    $("p-resumetext").textContent = `${versus(s.foe)}, ${MC.gameLength(s)}.${s.pace ? " O relógio desta partida não parou." : ""}${s.pace && s.pace.cup ? " Começar outra conta a rodada como derrota." : ""}`;
    setStatus("Partida em pausa.", "busy");
    $("p-continue").onclick = go;
    return true;
  }

  // every way a game can end comes here. res: 1 won, 0.5 drew, 0 lost
  function finish(res, text) {
    stopTimer();
    P.over = true;
    P.paused = false;
    $("p-resume").hidden = true;
    keep();
    P.board.pre = P.board.danger = null;
    P.board.render();
    if (P.tower) $("p-back").textContent = "";
    P.thinking = P.wait = false;
    P.res = res;
    renderClocks();
    setStatus(text + (res === 1 ? " Você venceu." : res === 0 ? " Você perdeu." : ""), res === 0 ? "err" : "ok");
    const { at } = P, kind = res === 1 ? "win" : res === 0 ? "lose" : "draw";
    // the Torre has its own words and sounds, over the board
    if (P.tower) MC.effects.after(() => { if (P.at !== at) return; MC.sound.fx({ win: "ko", lose: "fall", draw: "draw" }[kind]); MC.effects.party(kind); callout({ win: "K.O.", lose: "Fim da luta", draw: "Empate" }[kind]); });
    else if (res === 1 && !P.goal && P.game.in_checkmate() && MC.scenes.play("mate")) { /* Magno dances, and says the rest after it */ }
    else MC.effects.scene(kind, P.goal ? (res ? "Objetivo cumprido" : "Ainda não foi") : { win: "Vitória", lose: "Derrota", draw: "Empate" }[kind], P.goal ? P.goal.name : text);
    $("p-analyze").disabled = false;
    const adapted = !P.met && myMoves() >= 3 ? adapt(res) : "";
    if (real() && !P.lived && myMoves() >= 3) lived();
    if (!P.goal && myMoves() >= 3) P.met = true; // a goal is marked below, when it is reached
    if (!P.goal && myMoves() >= 5 && !strange()) MC.effects.after(() => { if (P.at === at && P.over) notice(); });
    if (P.tower) {
      count();
      P.run = MC.towerRun(P.tower);
      const past = P.game.history({ verbose: true }), spots = MC.tower.track(P.start, past, P.human), aim = MC.tower.aim(P.run), star = res === 1 && MC.tower.aimMet(aim, past, P.human, P.fight);
      P.board.render(); // the fog lifts
      renderSheet();
      const said = MC.towerEnd(res, P.fight, myMoves(), P.tower, Object.keys(spots).filter((k) => spots[k]), star);
      return tellEnd(`${said.text}${star ? ` Objetivo extra cumprido: você ganhou uma estrela.` : ""}`, [...said.actions, ["Analisar partida", analyzeGame]]);
    }
    if (P.test) return scored(res);
    if (P.pace) {
      count();
      const said = MC.paceEnd(P.pace, res, { ms: P.spent.filter((x) => x !== undefined), left: P.time[P.human], flagged: P.flagged });
      return tellEnd(said.text, [...said.actions, ["Analisar partida", analyzeGame]]);
    }
    if (P.goal) {
      if (res && !P.met) { P.met = true; if (P.goal.course) MC.profile.set("minis." + P.goal.id, true); MC.profile.bump("goals"); }
      const again = ["Tentar de novo", start], study = ["Estudar o tema", () => MC.openConcept(P.goal.concept)];
      if (P.goal.course) return tellEnd(res ? "Objetivo cumprido. Você usou a ideia numa partida de verdade." : "Ainda não foi. A posição é a mesma: tente de novo, com calma.", [res ? ["Voltar à trilha", () => MC.goTo("curso")] : again, res ? again : study]);
      return tellEnd(res ? "Objetivo cumprido. Repita amanhã, até fazer sem pensar." : "Ainda não foi. Olhe a técnica no tema e volte: a posição é a mesma.", [again, study]);
    }
    count();
    tellEnd((res === 1 ? "Boa vitória." : res === 0 ? "Vamos ver onde a partida virou?" : "") + adapted, [["Analisar partida", analyzeGame], ["Nova partida", start]]);
  }
  // a real game: from the beginning, against someone. Exercises and set positions do not enter the Coleção
  const real = () => !P.goal && !P.lesson;
  // what the game leaves: blows landed, and the life of the pieces. Told only now, to be no hint during it
  function lived() {
    P.lived = true;
    const moves = P.game.history({ verbose: true }), g = new Chess(P.start), news = [];
    for (const m of moves) {
      const before = g.fen(), mv = g.move({ from: m.from, to: m.to, promotion: m.promotion });
      if (!mv) break;
      if (mv.color === P.human) news.push(...MC.golpes.keep(MC.golpes.seen(before, mv), g.fen(), mv.san));
    }
    const rose = MC.golpes.grow(moves, P.human);
    if (rose) MC.toast(`Sua peça favorita subiu: agora é ${rose}.`);
    else if (news.length) MC.toast(`${news.length > 1 ? "Golpes novos" : "Golpe novo"} na Coleção: ${news.join(", ")}.`);
  }
  // the Torre remembers each opponent; a free game against the machine moves its level. Returns what Magno adds about it
  function adapt(res) {
    if (P.tower) MC.notes.met(P.bot.id, res);
    if (!P.bot || P.tower || P.test || P.pace) return "";
    const p = MC.profile.get(), was = MC.coach.level(p), now = MC.coach.adapt(p, res, P.helped);
    MC.profile.set("machine", now);
    return now.r > was ? ` A máquina sobe do nível ${was} para o ${now.r}.` : now.r < was ? ` A máquina desce do nível ${was} para o ${now.r}.` : res === 1 ? ` Com ajuda, ela continua no nível ${was}.` : "";
  }
  // a game counts when it was really played
  function count() {
    if (P.counted || P.goal || (!P.over && myMoves() < 10)) return;
    P.counted = true;
    MC.profile.bump("gamesPlayed");
  }

  // floors where the engine's view of the game says little about how well it was played
  const strange = () => !!P.rule && !!P.rule.kind && !["embaralhado", "relampago", "erro"].includes(P.rule.kind);
  const foggy = () => !!P.rule && P.rule.kind === "nevoa" && !P.over;
  function renderSheet(marks) {
    const first = P.start.split(" ")[1] === P.human ? 0 : 1, sans = P.game.history().map((m, i) => (foggy() && i % 2 !== first ? "?" : m));
    MC.sheet($("p-sheet"), sans, { start: P.start, ply: sans.length, marks });
  }

  // squares the opponent attacks, marked for beginners: free games and exercises, and the first degree of the Torre
  const wants = () => { const p = MC.profile.get(), t = p.settings.threats; return t === null ? MC.coach.level(p) < 500 : t; };
  const risk = () => !P.over && !P.test && !P.pace && !foggy() && wants() && (!P.tower || (!MC.tower.old(MC.towerRun(P.tower)) && MC.towerRun(P.tower).grade === 1));
  // draws the position; false when the game is over
  function refresh() {
    P.board.danger = risk() ? new Set(MC.attacked(P.game.fen(), P.human === "w" ? "b" : "w")) : null;
    P.board.setHanging(P.test || P.pace || foggy() ? [] : MC.hangingSquares(P.game.fen()));
    P.board.render();
    renderClocks();
    renderSheet();
    hud();
    if (P.goal) {
      const done = MC.coach.goalResult(P.goal, P.game, P.human, myMoves() - (P.game.turn() === P.human ? 0 : 1));
      if (done !== null) { finish(done ? 1 : 0, done ? "Objetivo cumprido." : "O objetivo não foi cumprido."); return false; }
    }
    const end = P.rule && !P.game.in_checkmate() && MC.tower.ended(P.rule, P.game, P.fight, P.human);
    if (end) { P.extra = true; finish(!end.color ? .5 : end.color === P.human ? 1 : 0, end.text); return false; }
    if (!P.game.game_over()) { keep(); return true; }
    if (P.game.in_checkmate()) finish(P.game.turn() === P.human ? 0 : 1, "Xeque-mate.");
    else finish(.5, P.game.in_stalemate() ? "Empate por afogamento." : P.game.insufficient_material() ? "Empate: falta material para o mate." : P.game.in_threefold_repetition() ? "Empate por repetição." : "Empate pela regra dos 50 lances.");
    return false;
  }
  function clearHelp() { P.hint = null; P.board.setHint(null); P.board.setArrow(null); }

  function onUserMove(from, to, promo) {
    if (P.thinking || P.over || P.game.turn() !== P.human) return false;
    if (P.rule && P.rule.must && !P.game.moves({ square: from, verbose: true }).some((m) => m.to === to)) { setStatus("Há uma captura possível, e aqui capturar é obrigatório.", "err"); return false; }
    const before = P.game.fen(), past = P.tower ? P.game.history({ verbose: true }) : null, mv = P.game.move({ from, to, promotion: promo || "q" });
    if (!mv) return false;
    P.spent[P.game.history().length - 1] = Date.now() - P.turnAt;
    count();
    if (P.clockOn) P.time[P.human] += P.inc;
    clearHelp();
    P.board.setLastMove(mv);
    if (P.tower) score(before, mv, past);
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

  // Magno looks at the move before the opponent answers. After a serious slip he asks what the player wanted, and only then
  // explains what goes wrong, what he would play and why. Free games only: in the Torre, the test and the campeonato he is silent
  async function comment(before, mv) {
    const at = P.at, after = P.game.fen(), uci = mv.from + mv.to + (mv.promotion || "");
    P.thinking = true;
    stopTimer(); // his time, not yours
    setStatus("Magno olha o seu lance…", "busy");
    const a = await ask(before, { movetime: 250 }), b = await ask(after, { movetime: 250 });
    if (P.at !== at || P.game.fen() !== after || P.paused) return;
    const turn = before.split(" ")[1], cl = MC.classify(mine(MC.toWhiteCp(a.top, turn)), mine(MC.toWhiteCp(b.top, turn === "w" ? "b" : "w")), a.bestmove === uci);
    const go = () => { if (P.at !== at || !P.thinking) return; P.wait = false; startTimer(); engineMove(); };
    const bad = cl.k === "mistake" || cl.k === "blunder", why = bad && MC.coach.why(before, a.bestmove, after, b.bestmove);
    // stopping the game is only worth it when there is something to explain
    if (!bad || (why.tag === "plano" && cl.k === "mistake")) {
      const idea = MC.coach.idea(before, uci), good = idea ? `: ${idea}.` : ".";
      tell({ best: `${mv.san}. Eu jogaria igual${good}`, great: `${mv.san}. Muito bom${good}`, good: `${mv.san}. Bom lance${good}` }[cl.k] || `${mv.san} é jogável. ${MC.coach.suggest(before, a.bestmove)}`, { quiet: true, mood: cl.k === "best" ? "feliz" : "calmo" });
      return go();
    }
    P.wait = true;
    setStatus("Responda ao Magno ou desfaça o lance.", "busy");
    const back = () => {
      undo();
      P.board.setArrow(a.bestmove);
      tell(`A seta mostra a minha sugestão, ${MC.sanOf(before, a.bestmove)}. Se achar outro lance que resolva o problema, jogue o seu.`, { quiet: true, mood: "pensa" });
    };
    const explain = (reason) => {
      if (P.at !== at || P.game.fen() !== after) return;
      if (reason !== "nada") MC.notes.want(reason, MC.coach.didIt(reason, { before, mv, after }));
      setStatus("Volte o lance ou siga a partida.", "busy");
      tell(MC.coach.lesson(reason, { before, mv, after, best: a.bestmove, reply: b.bestmove }), { mood: "calmo", actions: [["Voltar o lance", back, "primary"], ["Seguir assim", go]] });
    };
    tell(`${mv.san}. Antes de eu dizer o que acho: o que você queria com esse lance?`, { mood: "pensa", actions: MC.coach.REASONS.map((r) => [r.label, () => explain(r.id)]) });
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
      const worth = (l) => (l.mate === undefined ? l.cp : l.mate > 0 ? 10000 : -10000);
      const near = res.lines.filter((l) => worth(res.lines[0]) - worth(l) <= 70); // within 0.7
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
    const only = P.rule ? MC.tower.allowed(P.rule, P.game) : null, timed = P.pace || (P.tower && P.clockOn), left = P.time[P.human === "w" ? "b" : "w"];
    const pause = new Promise((ok) => setTimeout(ok, timed ? MC.cup.think(left) : 400 + Math.random() * 700)); // an instant answer feels like a machine
    const uci = bot ? MC.coach.botMove(fen, (await ask(fen, { depth: bot.depth, movetime: Math.round(timed ? Math.max(100, Math.min(2000, left / 40)) : 2000), multipv: bot.depth <= 5 ? 40 : 8, only })).lines, bot, Math.random, only) : await stockfishMove(fen);
    await pause;
    if (P.at !== at || P.game.fen() !== fen || P.paused) return; // a new game started meanwhile, or this one was put aside
    P.thinking = false;
    if (P.over) return;
    const mv = P.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (P.clockOn) P.time[P.human === "w" ? "b" : "w"] += P.inc;
    P.board.setLastMove(mv);
    P.turnAt = Date.now();
    slip();
    if (!refresh()) return;
    if (P.test && myMoves() >= MC.coach.MOVES) return decide();
    startTimer();
    const did = foggy() ? `${name} jogou na névoa${P.game.in_check() ? ", e é xeque" : ""}` : `${name} jogou ${mv.san}`;
    setStatus(`${did}. Seu lance.`, "busy");
    const plan = P.board.takePlan();
    if (!plan) return;
    if (P.game.moves({ square: plan.from, verbose: true }).some((m) => m.to === plan.to)) onUserMove(plan.from, plan.to, "q");
    else { setStatus(`${did}. O lance que você planejou não é mais possível.`, "busy"); P.board.render(); }
  }

  // Torre do Caderno: the answer just played shows whether the player fell into the mistake of this floor
  function slip() {
    const what = P.rule && P.rule.tag && MC.towerBook.slip(P.rule.tag, P.start, P.game.history({ verbose: true }), P.human);
    if (!what) return;
    P.fight = MC.towerBook.fall(P.fight);
    $("p-source").textContent = `Deslize: ${what}. Menos ${MC.towerBook.COST} pontos.`;
    MC.sound.fx("wrong");
    callout("Deslize");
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
      return tellEnd(`${res === 1 ? "Venceu. O próximo é mais forte." : res === 0 ? "Essa foi embora. O próximo é mais fraco." : "Empate honesto."} Por enquanto, seu Elo fica perto de ${t.r}. ${n === 4 ? "Falta uma partida." : `Faltam ${MC.coach.GAMES - n} partidas.`}`,
        [["Próxima partida", MC.startTest], ["Continuar depois", leaveTest]]);
    }
    if (!MC.profile.get().elo.n) MC.profile.set("elo.r", t.r); // exercises start from here
    const stage = MC.course.stages[MC.coach.stageFor(t.r)];
    tellEnd(`Pronto. Seu Elo fica perto de ${t.r}. É uma estimativa minha, não um número oficial. O seu ponto do curso é a ${stage ? stage.title : "1ª etapa"}. O que você já sabe, resolva direto na prova.`,
      [["Ir para o curso", () => MC.goTo("curso")], ["Analisar partida", analyzeGame]]);
  }
  function leaveTest() { P.test = false; start(); }
  MC.startTest = async function () {
    await MC.library.load().catch(() => {}); // names of the stages, for the end
    enter({ test: true });
  };

  // new game with what is chosen on the screen
  function start() {
    const id = $("p-preset").value;
    begin({ goal: MC.coach.goal(id), lesson: id === "aula" ? P.aula : null });
    const goal = MC.reviewPlan.meta();
    if (goal && !goal.done) MC.toast(`Sua meta: ${MC.notes.KIND[goal.tag].focus}`);
  }
  // the button under the board: with moves on it, a second touch confirms
  let sure = 0;
  function restart() {
    const b = $("p-restart"), word = b.lastChild, calm = () => { clearTimeout(sure); sure = 0; word.textContent = "Reiniciar"; b.classList.remove("danger"); };
    if (sure || P.over || !P.game.history().length) { calm(); return start(); }
    word.textContent = "Certeza?";
    b.classList.add("danger");
    setStatus("Toque de novo para recomeçar do primeiro lance.", "busy");
    sure = setTimeout(calm, 4000);
  }
  // opens the screen already on a chosen game
  function enter(what) { P.next = what; MC.goTo("treino"); }
  // kept = a game brought back by revive: same setting, its moves, no announcements
  function begin({ test = false, goal = null, lesson = null, tower = false, pace = null, quick = false }, kept = null) {
    if (quick) {
      $("p-preset").value = "start";
      $("p-bot").value = "maquina";
      $("p-color").value = MC.profile.get().stats.gamesPlayed % 2 ? "b" : "w";
      $("p-coach").checked = $("p-clockon").checked = false;
      showSetup();
    }
    stopTimer();
    $("p-resume").hidden = $("p-ends").hidden = true;
    $("p-ctrl").hidden = false;
    Object.assign(P, { over: false, counted: false, met: false, lived: false, thinking: false, wait: false, res: null, spent: [], flagged: false, helped: !!(kept && kept.helped), test, goal, lesson, tower, pace, warned: false, saved: null, paused: false });
    const cup = pace && pace.cup && MC.profile.get().cup;
    const run = tower && MC.towerRun(tower), rule = tower && run && MC.tower.rule(run);
    if (kept && ((tower && (!run || run.floor !== kept.floor)) || (pace && pace.cup && !cup))) throw new Error("gone");
    if (tower) P.fight = kept ? kept.fight : MC.tower.fight(run);
    P.rule = tower && !MC.tower.old(run) ? rule : null;
    P.extra = false;
    P.at = kept ? kept.at : Math.max(Date.now(), P.at + 1); // also names the game: never the same twice
    P.turnAt = Date.now();
    P.game.load(kept ? kept.start : goal ? goal.fen : lesson ? lesson.fen : (rule && rule.fen) || START);
    P.start = P.game.fen();
    // Captura obrigatória: the board, the marks and the promotion see only the moves that the rule allows
    P.game.moves = P.rule && P.rule.must ? (o = {}) => {
      const all = new Chess(P.game.fen()).moves({ verbose: true }), take = all.filter((m) => m.captured), list = (take.length ? take : all).filter((m) => !o.square || m.from === o.square);
      return o.verbose ? list : list.map((m) => m.san);
    } : MOVES;
    if (kept && !kept.moves.every((m) => P.game.move(m))) throw new Error("gone");
    const t = test && testNow();
    P.bot = tower ? MC.tower.bot(run) : cup ? MC.cup.bot(cup, MC.cup.rival(cup)) : test ? MC.coach.testBot(t) : goal || lesson || (!pace && $("p-bot").value === "stockfish") ? null : MC.coach.machine(kept ? kept.level : MC.coach.level(MC.profile.get()));
    if (kept && (P.bot ? P.bot.id : "stockfish") !== kept.bot) throw new Error("gone");
    P.coach = !test && !goal && !tower && !pace && $("p-coach").checked;
    P.human = tower ? MC.tower.human(run, rule) : cup ? MC.cup.color(cup) : pace ? (Math.random() < .5 ? "w" : "b") : test ? (t.games.length % 2 ? "b" : "w") : goal ? P.game.turn() : lesson ? lesson.color : $("p-color").value;
    const clock = P.rule && P.rule.clock;
    P.clockOn = !!pace || !!clock || (!test && !goal && !tower && $("p-clockon").checked);
    const mins = pace ? pace.mins : clock ? clock[0] : Math.max(1, Math.min(60, +$("p-clockmin").value || 5));
    P.inc = pace ? 0 : clock ? clock[1] * 1000 : Math.max(0, Math.min(60, +$("p-clockinc").value || 0)) * 1000;
    P.total = mins * 60000;
    P.time = { w: P.total, b: P.total };
    if (kept) Object.assign(P, { human: kept.human, coach: kept.coach, clockOn: kept.clockOn, inc: kept.inc, total: kept.total, time: { ...kept.time }, counted: kept.counted, met: !!kept.met, lived: !!kept.lived, saved: kept.undo, spent: kept.spent.map((x) => x ?? undefined) });
    if (cup) MC.profile.set("cup.live", true);
    P.board.flip = P.human === "b";
    P.board.sel = P.board.pre = null;
    P.board.setLastMove(P.game.history({ verbose: true }).slice(-1)[0] || null);
    clearHelp();
    focus(true);
    $("p-foe").textContent = P.bot ? `${P.bot.name}, nível ${P.bot.r}` : "Stockfish";
    $("p-setup").hidden = !!(test || tower || pace);
    $("p-pacebox").hidden = !pace;
    $("p-towerbox").hidden = !tower;
    $("p-source").textContent = "";
    $("tab-treino").classList.toggle("fight", !!tower);
    $("p-testbox").hidden = !test;
    $("p-restart").disabled = !!(test || tower || pace);
    $("p-hint").disabled = $("p-undo").disabled = $("p-analyze").disabled = !!(test || tower || pace); // analysing is help too
    if (tower) {
      $("p-towerinfo").textContent = `Andar ${run.floor + 1} de ${MC.tower.size(run)}, contra ${P.bot.name}, ${P.rule ? "força" : "Elo"} ${P.bot.r}.`;
      $("p-rule").textContent = rule && rule.text ? `${rule.name}. ${rule.text}` : "";
      const g = MC.tower.goal(run);
      if (g && !kept) P.reached = false;
      if (!kept) tell(rule && rule.text ? `Andar ${run.floor + 1}: ${P.bot.name}. ${rule.text}` : `Andar ${run.floor + 1}: ${P.bot.name}. ${MC.notes.rivalry(P.bot) || P.bot.bio}`, { mood: "alerta" });
      if (!kept) MC.sound.fx("fight");
      if (!kept && !P.bot.boss) callout(!P.rule && run.floor === 7 ? "Chefe" : `Andar ${run.floor + 1}`);
    } else if (test) {
      $("p-testinfo").textContent = `Partida ${t.games.length + 1} de ${MC.coach.GAMES}, contra a máquina no nível ${P.bot.r}. Sem dica e sem voltar lance. Depois de ${MC.coach.MOVES} lances seus, a posição decide.`;
      if (!kept) tell("A máquina muda de nível conforme os seus resultados. Jogue como você joga sempre.", { mood: "pensa" });
    } else if (pace) {
      $("p-pacename").textContent = MC.cup.MODES[pace.mode].name;
      $("p-paceinfo").textContent = `${cup ? `Rodada ${cup.round + 1} de ${MC.cup.ROUNDS}, contra` : "Treino contra"} ${P.bot.name}, nível ${P.bot.r}. ${mins} ${mins === 1 ? "minuto" : "minutos"} para cada um.`;
      if (kept || !MC.magno.wide()) MC.magno.close(); else tell(MC.cup.MODES[pace.mode].tips[Math.floor(Math.random() * 4)], { quiet: true });
    } else if (kept) MC.magno.close();
    else if (goal) tell(MC.coach.goalText(goal), { mood: "pensa" });
    else tell(P.bot ? `A máquina está no nível ${P.bot.r}. Ela sobe quando você vence e desce quando você perde.` : "Hoje o adversário é o Stockfish. Procure lances firmes.", { quiet: true });
    if (!tower && !kept) MC.effects.scene("begin", test ? `Partida ${t.games.length + 1} de ${MC.coach.GAMES}` : cup ? `Rodada ${cup.round + 1}` : goal ? (goal.course ? "Minipartida" : "Final") : "Partida", goal ? goal.name : versus(P.bot ? P.bot.name : "Stockfish"));
    if (kept) P.said = null;
    refresh();
    if (kept) return; // revive decides when it goes on
    const { at } = P, go = () => {
      if (P.at !== at || P.over) return;
      if (P.game.turn() !== P.human) engineMove();
      else { startTimer(); setStatus("Seu lance.", "busy"); }
    };
    if (!tower || !P.bot.boss) return go();
    // the boss comes in, and then his rule hits the board. The clock waits
    MC.effects.boss(MC.botFace(P.bot.id), P.bot.name, () => {
      go();
      callout(P.rule.name);
      if (MC.motion.on()) { MC.sound.fx("hit"); P.board.el.animate([{ translate: "0 -8px" }, { translate: "3px 4px" }, { translate: "-2px -2px" }, { translate: "0" }], { duration: 240, delay: 120, easing: "steps(4)" }); }
    });
  }

  function undo() {
    if ((P.thinking && !P.wait && P.tower) || P.test || P.pace || timeUp() || !P.game.history().length) return;
    if (P.tower) {
      if (P.over || !P.saved || !MC.tower.canHelp(MC.towerRun(P.tower), "volta", P.fight)) return;
      const free = P.fight.back > 0; // one in each fight costs nothing
      if (!free) MC.saveTowerRun(MC.tower.spend(MC.towerRun(P.tower), "volta"), P.tower);
      P.fight = { ...P.saved.fight, ...(free ? { back: 0 } : {}) };
      P.saved = null;
      MC.sound.fx("card");
    }
    else MC.sound.fx("step");
    P.helped = true;
    // undo back to the human's turn (one or two half-moves)
    P.game.undo();
    if (P.game.turn() !== P.human) P.game.undo();
    P.over = P.flagged = P.thinking = P.wait = false;
    P.board.pre = null;
    P.turnAt = Date.now();
    clearHelp();
    P.board.setLastMove(P.game.history({ verbose: true }).slice(-1)[0] || null);
    refresh();
    if (P.game.turn() !== P.human) return engineMove(); // the opponent opens the game
    startTimer();
    tell("Olhe de novo. Antes de mover: xeques, capturas e ameaças.", { quiet: true, mood: "pensa" });
    setStatus("Lance desfeito. Seu lance.", "busy");
  }

  // first a question, then the piece, then the move
  async function hint() {
    if (P.game.turn() !== P.human || P.thinking || P.over || P.test || P.pace) return;
    if (P.tower && !(P.hint && P.hint.fen === P.game.fen())) {
      if (!MC.tower.canHelp(MC.towerRun(P.tower), "olho")) return;
      MC.saveTowerRun(MC.tower.spend(MC.towerRun(P.tower), "olho"), P.tower);
      MC.sound.fx("card");
    }
    P.helped = true;
    const fen = P.game.fen(), res = await ask(fen, { movetime: 400, multipv: 1, only: P.rule ? MC.tower.allowed(P.rule, P.game) : null });
    if (P.game.fen() !== fen || !res.bestmove) return;
    const again = P.hint && P.hint.fen === fen;
    if (again && P.hint.n > 1) { P.board.setArrow(P.hint.uci); tell(MC.coach.suggest(fen, P.hint.uci)); return; }
    if (again) {
      const from = P.hint.uci.slice(0, 2);
      P.hint.n++;
      P.board.setHint(from);
      tell(`Olhe para ${MC.coach.NAME[P.game.get(from).type]} em ${from}. O que essa peça pode fazer? Peça outra dica para ver o lance.`, { mood: "pensa" });
      return;
    }
    P.hint = { fen, uci: res.bestmove, n: 1 };
    hud();
    tell(`${MC.coach.question(fen, res.bestmove)} Se quiser, peça outra dica.`, { mood: "pensa" });
  }

  // what anyone can see on the board: the music follows it
  MC.gameMood = function () {
    const lead = Object.values(MC.pieceMap(P.game.fen())).reduce((t, p) => t + (p.type === "k" ? 0 : MC.VALUE[p.type] * (p.color === P.human ? 1 : -1)), 0);
    return { song: P.tower ? "torre" : "jogar", floor: P.tower && P.bot ? (P.bot.boss ? 7 : Math.min(6, (P.over ? P.run : MC.towerRun(P.tower) || P.run).floor)) : 0, phase: MC.phaseOf(P.game.fen(), P.game.history().length), check: P.game.in_check(), lead, hurry: P.clockOn && P.time[P.human] < Math.min(30000, P.total * .3) };
  };

  // ---- post-game analysis: Magno looks at every finished game by himself, says one thing and offers one training ----
  // one analysis for each game on the board: the button and the end of the game share it. null when a new game began before the end
  function study() {
    const verbose = P.game.history({ verbose: true }), { at, spent, flagged, human, res, start: from, bot, pace, tower } = P, key = [at, P.game.fen(), res].join();
    if (P.study && P.study.key === key) return P.study;
    const s = (P.study = { key, tick: null }), foe = bot ? bot.name : "Stockfish", me = MC.profile.get().name || "Você";
    s.run = MC.examine(from, verbose, 150, (n, of) => { if (P.at !== at && !s.tick) return false; if (s.tick) s.tick(n, of); })
      .then((seen) => seen && { ...seen, start: from, verbose, human, spent, at, res, flag: flagged, mode: pace ? pace.mode : tower ? "torre-" + tower : "", rule: strange() ? P.rule.name : "", extra: P.extra, names: { [human]: me, [human === "w" ? "b" : "w"]: foe }, from: "treino" });
    return s;
  }
  async function notice() {
    const { at, tower } = P;
    P.looking = at;
    const d = await study().run;
    const sum = d && (d.sum || MC.notes.file(d));
    if (P.looking === at) P.looking = 0;
    if (tower) MC.climbSeen();
    if (!d || P.at !== at) return;
    const o = MC.notes.observe(sum), won = MC.notes.retire();
    if (!$("tab-treino").classList.contains("on")) return;
    if (won.length) return MC.celebrate(won[0]);
    MC.magno.add(o.text);
    if (o.tag) $("p-ends").append(endButton("Treinar isso em 10 minutos", () => MC.goTo("pensar/aula"), ""));
  }
  MC.looking = () => !!P.looking; // the last game is still being analysed
  async function analyzeGame(e) {
    if (!P.game.history().length) { setStatus("Jogue pelo menos um lance antes de analisar.", "err"); return; }
    stopTimer();
    const bar = MC.motion.progress(e.currentTarget), s = study();
    s.tick = (n, of) => { bar.set(n / of); setStatus(`Analisando partida ${n + 1}/${of}…`, "busy"); };
    const d = await s.run;
    bar.end(true);
    if (!d) return; // a new game began
    setStatus("Análise da partida pronta.", "ok");
    MC.openReport(d);
  }

  // ---- Torre: a fight of the climb, with score and life bars ----
  MC.startTower = function () {
    const run = MC.towerRun(), tower = MC.profile.get().towerAt;
    if (!run || run.offer || run.saints) return MC.goTo("torre");
    if (P.tower === tower && !P.over && P.game.history().length) MC.goTo("treino"); // back to the fight that is going on
    else enter({ tower });
  };
  function callout(text) {
    const c = $("p-callout");
    c.textContent = text;
    c.classList.remove("go");
    void c.offsetWidth; // restart the animation
    c.classList.add("go");
  }
  function hud() {
    $("p-hud").hidden = !P.tower;
    if (!P.tower) return;
    const foe = P.human === "w" ? "b" : "w", run = P.over ? P.run : MC.towerRun(P.tower);
    for (const [id, c, name] of [["me", P.human, MC.profile.get().name || "Você"], ["foe", foe, P.bot.name]]) {
      const life = Math.round(100 * MC.tower.life(P.game.fen(), P.start, c));
      $("p-life-" + id).style.setProperty("--v", life);
      $("p-life-" + id).parentNode.setAttribute("aria-label", `${name}: ${life}% das peças em jogo`);
      $("p-name-" + id).textContent = name;
    }
    $("p-face").replaceChildren(MC.botFace(P.bot.id));
    $("p-points").textContent = `${P.fight.points} pontos`;
    const goal = MC.tower.goal(run);
    $("p-goal").textContent = goal ? `meta ${goal}` : "";
    $("p-goal").classList.toggle("met", !!goal && P.fight.points >= goal);
    $("p-state").textContent = P.rule ? MC.tower.state(P.rule, P.game, P.human, P.fight) : "";
    deck(run);
    $("p-mult").textContent = `×${MC.tower.mult(run, P.fight)}`;
    $("p-undo").disabled = P.over || !P.saved || !MC.tower.canHelp(run, "volta", P.fight);
    const aim = MC.tower.aim(run), past = aim && P.game.history({ verbose: true }), state = aim && MC.tower.aimState(aim, past, P.human, P.fight);
    $("p-aim").hidden = !aim;
    if (aim) { $("p-aim").className = "aim " + state; $("p-aim").replaceChildren(MC.icon(state === "perdido" ? "close" : "star"), `Objetivo extra: ${aim.text}${state ? ` ${state === "feito" ? "Feito, falta vencer." : "Não dá mais."}` : ""}`); }
    $("p-back").textContent = !P.over && P.fight.back > 0 ? "Você pode desfazer um lance nesta luta, sem gastar carta." : "";
    $("p-hint").disabled = !MC.tower.canHelp(run, "olho") && !(P.hint && P.hint.fen === P.game.fen());
  }
  // the cards of the climb, beside the board
  function deck(run) {
    const list = MC.tower.deck(run);
    $("p-deck").hidden = !list.length;
    $("p-deck").replaceChildren(...list.map((d) => {
      const c = MC.towerCard(d, run), b = document.createElement("button"), n = d.n > 1 ? document.createElement("i") : "";
      b.className = "tcard mini-card " + c.kind + (d.foil ? " foil " + d.foil : "");
      b.setAttribute("aria-label", `${c.name}${c.more ? ", " + c.more : ""}`);
      b.title = c.name;
      if (n) n.textContent = d.n;
      b.dataset.card = d.id;
      b.append(MC.cardArt(d.id), n);
      b.onclick = () => { $("p-source").textContent = `${c.name}${c.more ? ` (${c.more})` : ""}: ${c.text}`; };
      return b;
    }));
  }
  function score(before, mv, past) {
    P.saved = { fight: P.fight };
    const run = MC.towerRun(P.tower), r = MC.tower.move(run, P.fight, before, mv, MC.tower.track(P.start, past, P.human));
    P.fight = r.f;
    const goal = MC.tower.goal(run), met = goal && !P.reached && r.f.points >= goal, { at } = P;
    if (met) P.reached = true;
    const alone = !!goal && r.gain >= goal; // one move worth the whole goal
    $("p-source").textContent = (r.text && alone ? r.text + ". Este lance bateu a meta sozinho." : r.text) || (r.broke ? "Peça solta: o multiplicador voltou a ×1." : "");
    // the score counts piece, cards and multiplier in turn; a touch ends it
    setTimeout(() => MC.effects.count($("p-count"), r.steps, r.gain, (id) => $("p-deck").querySelector(`[data-card="${id}"]`), () => {
      if (P.at !== at || P.over) return;
      if (r.up) MC.sound.fx("combo");
      if (met || r.up || alone) callout(alone ? "Pegou fogo!" : met ? "Meta!" : `Combo ×${MC.tower.mult(run, r.f)}`);
    }, goal));
  }

  // one touch: a free game against someone of the same strength, without interruptions. An unfinished game comes first
  MC.quickPlay = () => (MC.savedGame() ? MC.goTo("treino") : enter({ quick: true }));

  // timed games: {mode, mins, cup}. On = one is being played now
  MC.startPace = (pace) => enter({ pace });
  MC.paceOn = () => !!P.pace && !P.over;

  MC.startPlayFrom = function (fen, color) {
    P.aula = { fen, color };
    $("p-preset").value = "aula";
    showSetup();
    start();
  };

  // a minipartida, from the trail of the Curso
  MC.startMini = function (goal) {
    enter({ goal });
    $("p-preset").value = goal.id;
    showSetup();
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
    $("p-threats").checked = wants();
    const next = P.next, old = !P.board && MC.savedGame(); // only what an earlier visit to the page left
    P.next = null;
    if (!P.board) setup();
    else if (!next && !(P.tower && P.over)) { if (P.said) MC.magno.tell(P.said[0], { ...P.said[1], quiet: true }); return; }
    if (old) {
      // the form shows the game that is on the board
      $("p-preset").value = old.goal || (old.lesson ? "aula" : "start");
      if (old.lesson) P.aula = old.lesson;
      if (!old.test && !old.tower && !old.pace && !old.goal && !old.lesson) $("p-bot").value = old.bot;
      $("p-color").value = old.human;
      $("p-coach").checked = old.coach || $("p-coach").checked;
      $("p-skill").value = $("p-skillVal").textContent = old.skill;
      $("p-style").value = old.style;
      if (!old.pace) { $("p-clockon").checked = old.clockOn; $("p-clockmin").value = old.total / 60000; $("p-clockinc").value = old.inc / 1000; }
      showSetup();
      if (revive(old, next)) return;
    }
    if (next) return begin(next);
    const { at } = P; // the screen answers the touch first; a game asked for meanwhile takes the place of this one
    MC.motion.painted().then(() => { if (P.at === at && $("tab-treino").classList.contains("on")) start(); });
  };
  function setup() {
    const option = (value, text) => new Option(text, value);
    $("p-minis").append(...MC.coach.MINIS.map((g) => option(g.id, g.name)));
    $("p-goals").append(...MC.coach.GOALS.map((g) => option(g.id, g.name)));
    $("p-bot").append(option("maquina", "Máquina adaptável (acompanha você)"), option("stockfish", "Stockfish, força manual"));
    P.board = new MC.Board($("p-board"), $("p-arrowLayer"), {
      getGame: () => P.game,
      onMove: (f, to, pr) => onUserMove(f, to, pr),
      choosePromo: true,
      me: () => P.human,
      premove: () => (!P.over && P.game.turn() !== P.human ? P.human : null),
      heavy: () => P.tower,
      dear: (t, c) => (c === P.human ? MC.golpes.look(t) : ""),
      fog: () => (foggy() ? MC.tower.seen(P.game.fen(), P.human) : null),
    });
    $("p-skillVal").textContent = $("p-skill").value;
    $("p-skill").addEventListener("input", () => ($("p-skillVal").textContent = $("p-skill").value));
    ["p-preset", "p-bot", "p-clockon"].forEach((id) => ($(id).onchange = showSetup));
    $("p-coach").onchange = () => { if (!P.test && !P.goal) P.coach = $("p-coach").checked; };
    $("p-threats").onchange = () => { MC.profile.set("settings.threats", $("p-threats").checked); if (P.board.shownFen) { P.board.danger = risk() ? new Set(MC.attacked(P.game.fen(), P.human === "w" ? "b" : "w")) : null; P.board.render(); } };
    $("p-music").onchange = () => { MC.profile.set("settings.music", $("p-music").checked); MC.sound.apply(); };
    $("p-start").onclick = $("p-other").onclick = start;
    document.addEventListener("visibilitychange", () => { if (document.hidden) keep(); }); // the clock of this turn
    $("p-hint").onclick = hint;
    $("p-close").onclick = leave;
    $("p-flip").onclick = () => P.board.toggleFlip();
    $("p-undo").onclick = undo;
    $("p-restart").onclick = restart;
    $("p-more").onclick = () => $("p-more").setAttribute("aria-expanded", $("p-more").parentNode.classList.toggle("all"));
    $("p-analyze").onclick = analyzeGame;
    $("p-testout").onclick = leaveTest;
    $("p-paceout").onclick = () => MC.goTo("campeonato");
    $("p-towerout").onclick = () => MC.goTo("torre");
    MC.motion.hold($("p-resign"), "Desistir", () => { if (!P.over && P.game.history().length) { P.wait = false; finish(0, "Você desistiu."); } });
    // the engine stopped answering, or came back
    document.addEventListener("motor", (e) => {
      if (P.over || P.paused) return;
      const running = !!P.timer || P.held;
      stopTimer();
      if (e.detail) P.held = running; else if (running) startTimer();
      if (P.thinking && !P.wait) setStatus(e.detail ? "O motor não respondeu. A partida espera." : `${P.bot ? P.bot.name : "Stockfish"} pensa…`, e.detail ? "err" : "busy");
    });
    showSetup();
  }
})(window.MC);
