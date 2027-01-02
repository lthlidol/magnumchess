"use strict";
// Reflexos: quick rounds on one board. The rules of each training are in study/drills.js.
(function (MC) {
  const $ = MC.$, D = MC.drills;
  const LABELS = [["Fica segura", "Perde material"], ["Achei todos", ""]]; // what the two buttons of an answer say
  const R = { mode: "casas", board: null, game: new Chess(), on: false, q: null, right: 0, n: 0, run: 0, end: 0, timer: null, wait: null, pool: [], slips: [] };
  const say = (t, cls) => { $("rx-status").textContent = t; $("rx-dot").className = "dot " + cls; };
  const tell = (t, o) => MC.magno.tell(t, o);
  const rule = () => D.MODES[R.mode];

  function score() {
    const m = rule(), left = Math.max(0, Math.ceil((R.end - Date.now()) / 1000));
    $("rx-score").textContent = R.right;
    $("rx-left").textContent = !R.on ? "" : m.secs ? `Tempo ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : m.count ? `Pergunta ${Math.min(R.n + 1, m.count)} de ${m.count}` : "";
    $("rx-best").textContent = MC.profile.get().best[R.mode] ? `Recorde: ${MC.profile.get().best[R.mode]}.` : "Sem recorde ainda.";
  }
  function stop() { clearInterval(R.timer); clearTimeout(R.wait); R.on = false; R.board.opts.interactive = false; $("rx-yes").hidden = $("rx-no").hidden = true; $("rx-go").textContent = "Começar"; lead(false); }
  function finish() {
    const best = MC.profile.get().best[R.mode] || 0, m = rule(), record = R.right > best;
    stop();
    if (record) MC.profile.set("best." + R.mode, R.right);
    score();
    recap();
    say(`Fim: ${R.right} ${R.right === 1 ? "acerto" : "acertos"}.`, "ok");
    MC.effects.scene(record ? "win" : "done", record ? "Novo recorde" : "Fim da rodada", `${R.right} ${R.right === 1 ? "acerto" : "acertos"}`);
    tell(record ? `${R.right}. É o seu novo recorde.` : m.count && R.right === m.count ? "Nenhum erro. Assim se joga." : "Bom treino. Rapidez vem depois da calma, nunca antes.", { mood: record ? "feliz" : "calmo", actions: [["Mais uma", begin, "primary"]] });
  }

  // with the clock stopped: the last misses of the round, one by one
  function recap() {
    const X = MC.explain, box = R.slips.slice(-3).reverse(), out = [];
    for (const { q, given, mode } of box) {
      if (mode === "casas") out.push({ h: `${q.sq}, e não ${given}`, p: [`A letra é a coluna e o número é a fileira. ${q.sq} fica na coluna ${q.sq[0]}, fileira ${q.sq[1]}. A casa a1 está sempre à esquerda de quem joga de brancas.`] });
      else if (mode === "seguro") out.push(...X.safety(q));
      else if (mode === "xeques" && given.left) out.push({ h: `Faltou ver: ${given.left.map((m) => m.san).join(", ")}`, p: [`Nesta posição havia ${given.of} ${given.of === 1 ? "lance" : "lances"} de xeque ou captura. Passe por uma peça de cada vez, da dama aos peões: que casas ela alcança, e o que há nelas?`] });
      else out.push(...X.puzzle(q, given && mode !== "ameaca" ? given : {}).filter((b) => !/^Na sua partida|^O que estava/.test(b.h)).map((b, i) => (i ? b : { ...b, h: `${mode === "ameaca" ? "A ameaça" : "Você deixou passar"}: ${MC.sanOf(q.fen, q.solution[0])}` })));
    }
    if (out.length) out.push({ h: "Na sua partida", p: [TAKE[R.mode]] });
    MC.magno.card($("rx-magno"), out);
  }
  const TAKE = {
    casas: "Diga o nome da casa a cada lance que fizer. Em uma semana você lê uma partida sem procurar.",
    ameaca: "Depois de cada lance dele, pergunte antes de tudo: se ele jogasse de novo, o que faria? Só então pense no seu lance.",
    seguro: "Antes de soltar a peça, conte: quantos atacam a casa, quantos defendem, e quem vale menos. A peça mais barata captura primeiro.",
    xeques: "Antes de cada lance seu, percorra primeiro os xeques, depois as capturas. São poucos, e quase todo golpe começa por um deles.",
    corrida: "Na pressa, olhe sempre na mesma ordem: xeques, capturas, ameaças. A ordem fixa é o que dá velocidade.",
    semerro: "O erro costuma vir no lance que parece óbvio. Achou um bom? Gaste mais cinco segundos na melhor resposta dele.",
  };

  async function begin() {
    stop();
    const mode = R.mode, all = await MC.puzzlesReady, set = mode === "corrida" ? all : all.filter((p) => p.rating <= 1100); // quick questions stay simple; the race climbs
    if (mode !== R.mode) return;
    if (!set.length) return say("Não foi possível carregar os puzzles. Recarregue a página.", "err");
    MC.magno.card($("rx-magno"));
    Object.assign(R, { slips: [], on: true, right: 0, n: 0, run: 0, q: null, end: Date.now() + (rule().secs || 0) * 1000 });
    R.set = set;
    // easy first, a little shuffled
    R.pool = (mode === "ameaca" ? D.threats(set) : mode === "xeques" ? D.busy(set) : set).map((p) => [p, mode === "ameaca" ? Math.random() : p.rating + Math.random() * 300]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
    $("rx-go").textContent = "Parar";
    MC.magno.close();
    MC.sound.fx("begin");
    R.timer = rule().secs ? setInterval(() => { score(); if (Date.now() >= R.end) finish(); }, 250) : null;
    next();
  }

  function show(fen, flip) {
    R.game.load(fen);
    R.board.sel = null;
    R.board.flip = flip;
    R.board.marks = [];
    R.board.notes = [];
    R.board.setLastMove(null);
    R.board.setArrow(null);
    R.board.render();
  }
  function next() {
    if (!R.on) return;
    if (rule().count && R.n >= rule().count) return finish();
    score();
    const side = (c) => (c === "w" ? "brancas" : "pretas"), b = R.board;
    b.opts.interactive = false;
    if (R.mode === "casas") {
      R.q = { sq: D.square(R.q && R.q.sq) };
      show("8/8/8/8/8/8/8/8 w - - 0 1", Math.random() < .5);
      $("rx-ask").textContent = R.q.sq;
      return say(`Clique em ${R.q.sq}. ${b.flip ? "Você está do lado das pretas." : "Você está do lado das brancas."}`, "busy");
    }
    if (R.mode === "seguro") {
      R.q = D.safety(R.set);
      const g = new Chess(R.q.fen);
      show(R.q.fen, g.turn() === "b");
      b.setArrow(R.q.uci);
      $("rx-ask").textContent = `${MC.sanOf(R.q.fen, R.q.uci)}: a peça fica segura?`;
      answers(0);
      return say("Conte quem ataca e quem defende a casa.", "busy");
    }
    const p = (R.q = R.pool.shift());
    if (!p) return finish();
    const turn = p.fen.split(" ")[1];
    if (R.mode === "ameaca") {
      show(p.fen, turn === "w"); // seen from the side that suffers it
      $("rx-ask").textContent = `Você joga de ${side(turn === "w" ? "b" : "w")}. O que as ${side(turn)} ameaçam?`;
      return say("Clique na casa em que o golpe cai.", "busy");
    }
    R.idx = 0;
    show(p.fen, turn === "b");
    b.opts.interactive = true;
    if (R.mode === "xeques") {
      Object.assign(R, { all: D.forcing(p.fen), found: new Set(), best: false });
      $("rx-ask").textContent = `As ${side(turn)} jogam. Mostre todos os xeques e capturas.`;
      answers(1);
      return say("Mova a peça como se fosse jogar: ela volta, e a seta fica.", "busy");
    }
    $("rx-ask").textContent = `As ${side(turn)} jogam e ganham.`;
    say("Ache o melhor lance.", "busy");
  }

  // text explains a wrong answer
  function answer(ok, text, given) {
    R.n++;
    if (!ok) R.slips.push({ q: { ...R.q }, given, mode: R.mode });
    R.run = ok ? R.run + 1 : 0;
    if (ok) { R.right++; MC.profile.bump("drills"); }
    MC.effects.answer(R.board, ok);
    if (R.mode === "corrida") R.end += (ok ? D.bonus(R.run) : -10) * 1000;
    say(ok ? "Certo." : text, ok ? "ok" : "err");
    score();
    R.q = { ...R.q, done: true };
    R.board.opts.interactive = false;
    R.wait = setTimeout(R.mode === "semerro" && !ok ? finish : next, ok ? 450 : R.mode === "xeques" ? 4500 : 2600); // time to read what was wrong
  }

  function onSquare(sq) {
    if (!R.on || !R.q || R.q.done) return;
    R.board.marks = [];
    if (R.mode === "casas") {
      R.board.marks = [R.q.sq];
      R.board.render();
      return answer(sq === R.q.sq, `Você clicou em ${sq}. ${R.q.sq} é a marcada.`, sq);
    }
    if (R.mode !== "ameaca") return;
    const ok = D.isThreat(R.q, sq);
    R.board.setArrow(R.q.solution[0]);
    answer(ok, `A ameaça era ${MC.sanOf(R.q.fen, R.q.solution[0])}.`);
  }
  function onMove(from, to) {
    if (!R.on || R.q.done) return false;
    if (R.mode === "xeques" && !R.best) return point(from, to);
    const r = MC.stepLine(R.game, R.q.solution, R.idx, from, to);
    if (!r) return false;
    if (!r.ok) { R.board.setArrow(R.q.solution[R.idx]); answer(false, `Era ${MC.sanOf(R.game.fen(), R.q.solution[R.idx])}.`, { missed: r.sans[0], fen: R.game.fen(), want: MC.sanOf(R.game.fen(), R.q.solution[R.idx]) }); return false; }
    R.idx = r.idx;
    r.moves.forEach((m) => R.board.setLastMove(m));
    if (r.done) answer(true);
    return true;
  }
  const answers = (k) => { $("rx-yes").textContent = LABELS[k][0]; $("rx-no").textContent = LABELS[k][1]; $("rx-yes").hidden = false; $("rx-no").hidden = !LABELS[k][1]; lead(k === 1); };
  const lead = (yes) => { $("rx-yes").classList.toggle("primary", yes); $("rx-go").classList.toggle("primary", !yes); }; // the yellow button is the next step

  // Xeques e capturas: first every one of them, each with its arrow; then the best move
  function point(from, to) {
    const m = R.all.find((x) => x.uci === from + to);
    if (!m) {
      const any = R.game.moves({ square: from, verbose: true }).find((x) => x.to === to);
      if (any) { MC.sound.fx("slip"); say(`${any.san} não dá xeque nem captura nada. Procure outro.`, "err"); }
      return false;
    }
    if (R.found.has(m.uci)) { say(`${m.san} já está marcado.`, "busy"); return false; }
    R.found.add(m.uci);
    R.board.notes = [...R.board.notes, { uci: m.uci, kind: "found" }];
    R.board.drawArrow();
    MC.sound.fx(m.check ? "check" : "note");
    say(`${m.san}: ${m.check && m.capture ? "xeque e captura" : m.check ? "xeque" : "captura"}. ${R.found.size} ${R.found.size === 1 ? "achado" : "achados"}.`, "ok");
    return false;
  }
  function allFound() {
    const left = R.all.filter((m) => !R.found.has(m.uci));
    $("rx-yes").hidden = true;
    if (left.length) {
      R.board.notes = [...R.board.notes, ...left.map((m) => ({ uci: m.uci, kind: "missed" }))];
      R.board.sel = null;
      R.board.render();
      R.board.drawArrow();
      return answer(false, `${left.length === 1 ? "Faltou" : "Faltaram"}: ${left.map((m) => m.san).join(", ")}.`, { left, of: R.all.length });
    }
    R.best = true;
    R.q = { ...R.q, solution: R.q.solution.slice(0, 1) }; // here the first move is enough
    MC.sound.fx("right");
    $("rx-ask").textContent = "Eram esses. Agora jogue o melhor lance.";
    say(R.all.some((m) => m.uci === R.q.solution[0].slice(0, 4)) ? "Ele está entre as setas." : "Desta vez não é nenhum dos marcados.", "busy");
  }
  function safe(yes) {
    if (!R.on || !R.q || R.q.done) return;
    if (R.mode === "xeques") return allFound();
    const n = Math.abs(R.q.net), sq = R.q.uci.slice(2, 4);
    answer(yes === R.q.safe, R.q.safe ? `Era seguro: as trocas em ${sq} não custam nada.` : `Não era: em ${sq} você perde ${n} ${n === 1 ? "ponto" : "pontos"}.`);
  }

  function choose(mode) {
    stop();
    R.mode = mode;
    $("rx-modes").querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b.dataset.m === mode); b.setAttribute("aria-pressed", b.dataset.m === mode); });
    $("rx-board").classList.toggle("nocoord", mode === "casas");
    R.board.opts.onSquare = ["casas", "ameaca"].includes(mode) ? onSquare : null;
    MC.magno.card($("rx-magno"));
    show(mode === "casas" ? "8/8/8/8/8/8/8/8 w - - 0 1" : new Chess().fen(), false);
    $("rx-ask").textContent = rule().name;
    R.right = 0;
    score();
    say("Aperte Começar quando estiver pronto.", "busy");
    tell(rule().text, { quiet: true });
  }

  MC.leaveReflex = () => { if (R.on) choose(R.mode); }; // a hidden clock would keep running
  MC.initReflex = function () {
    if (R.board) return score();
    R.board = new MC.Board($("rx-board"), $("rx-arrowLayer"), { getGame: () => R.game, onMove, interactive: false });
    $("rx-modes").append(...Object.entries(D.MODES).map(([id, m]) => {
      const b = document.createElement("button");
      b.className = "chip";
      b.dataset.m = id;
      b.textContent = m.name;
      b.onclick = () => choose(id);
      return b;
    }));
    $("rx-go").onclick = () => (R.on ? choose(R.mode) : begin());
    $("rx-yes").onclick = () => safe(true);
    $("rx-no").onclick = () => safe(false);
    choose(R.mode);
  };
})(window.MC);

"use strict";
// Chegada: one question, and then the first puzzle. Name, goal and sound wait in Configurações; measuring the strength is an offer for later.
(function (MC) {
  const $ = MC.$;
  const FIRST = { basico: ["mateIn1", 400], casual: ["mateIn1", 900], serio: ["mateIn2", 1300] }; // theme and difficulty of the first puzzle
  const meet = (exp) => MC.profile.set("intro", { at: Date.now(), exp });

  async function begin(exp) {
    meet(exp);
    // someone who does not know the rules begins by them, on the board too
    if (exp === "nunca") {
      try { await MC.library.load(); } catch (e) { MC.goTo("curso"); return; }
      return MC.nextStep().go();
    }
    const [theme, r] = FIRST[exp], all = await MC.puzzlesReady, p = all.filter((x) => x.themes.includes(theme)).sort((a, b) => Math.abs(a.rating - r) - Math.abs(b.rating - r))[0];
    if (!p) return MC.goTo("inicio"); // no internet on the first visit: the home says what failed
    MC.trainList([{ ...p, meta: "Seu primeiro puzzle aqui.", first: true }]);
  }
  // after the first puzzle, whatever the result
  MC.firstDone = function (ok) {
    MC.magno.tell(`${ok ? "Mate. Bom começo." : "Agora você já viu a ideia, e ela volta na revisão para conferir."} Guardei o seu lugar: nada de cadastro.`, { mood: "feliz", stay: true,
      actions: [["Ir para o Início", () => MC.goTo("inicio")], ["Medir a minha força", MC.startTest]] });
  };

  MC.initWelcome = function () {
    MC.puzzlesReady; // on its way while the player reads
    $("in-sound").checked = MC.profile.get().settings.voice;
    $("in-sound").onchange = () => { for (const k of ["voice", "music"]) MC.profile.set("settings." + k, $("in-sound").checked); MC.sound.apply(); };
    $("in-skip").onclick = () => { if (!MC.profile.get().intro) meet("basico"); MC.goTo("inicio"); };
    MC.magno.say($("in-teacher"), "Eu sou o Magno. Já fui torre de muita partida; hoje eu ensino. Quanto xadrez você já jogou?", { mood: "calmo",
      actions: [["Nunca joguei", "nunca"], ["Sei mover as peças", "basico"], ["Jogo de vez em quando", "casual"], ["Jogo sempre, estudo", "serio"]].map(([text, exp]) => [text, () => begin(exp)]) });
  };
})(window.MC);

"use strict";
// Revisão de hoje: up to ten items that are about to be forgotten, first the exercises of the course, then the puzzles and the mistakes of own games.
// It uses the screens Desafios and Puzzles; this file only decides what comes next and when it ends.
(function (MC) {
  const SIZE = 10;
  let on = null; // {at, of}
  const lib = () => MC.library.review();
  const puzzles = async () => MC.srs.dueQueue((await MC.puzzlesReady).concat(MC.srs.mistakes(), MC.reviewPlan.lineItems()), true);

  const R = {
    SIZE,
    async count() { await MC.library.load(); return lib().length + (await puzzles()).length; },
    minutes: (n) => Math.max(1, Math.round(Math.min(SIZE, n) * .4)),
    stop() { on = null; },
    // "Revisão de hoje: 3 de 10", while one is going on
    label: () => (on ? `Revisão de hoje: ${Math.min(on.of, MC.events.reviews(on.at).n + 1)} de ${on.of}. ` : ""),
    async start() {
      const n = await R.count().catch(() => 0);
      if (!n) return MC.toast("Nada para rever agora.");
      on = { at: Date.now(), of: Math.min(SIZE, n) };
      R.next();
    },
    // true = there is a review going on, and it chose the next screen
    next() {
      if (!on) return false;
      const kept = on, done = MC.events.reviews(on.at);
      if (done.n >= on.of) { end(done); return true; }
      (async () => {
        const course = lib().length, rest = course ? 1 : (await puzzles()).length;
        if (on !== kept) return; // left meanwhile
        if (!rest) return end(done);
        if (course) MC.openChallenges("rever"); else MC.openPuzzles("", "srs");
        on = kept; // the two above put an end to any review
      })();
      return true;
    },
  };
  function end({ ok, n }) {
    on = null;
    MC.goTo("inicio");
    MC.effects.scene("done", "Revisão de hoje", `${ok} de ${n} na memória`);
    MC.magno.tell(ok === n ? "Tudo no lugar. O que você acertou agora demora o dobro para voltar." : `Você lembrou ${ok} de ${n}. O que escapou volta em algumas horas, e é assim que fixa.`, { mood: ok * 2 >= n ? "feliz" : "calmo" });
  }
  MC.review = R;
})(window.MC);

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

"use strict";
// Revisão: the patterns (what changed, each pattern, Magno's remark) and the goal of the Raio-X. The logic is in study/coach/review-plan.js.
(function (MC) {
  const $ = MC.$;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const date = (at) => new Date(at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const note = (t) => el("p", "note", t);
  const train = (k) => (k.theme ? MC.openPuzzles(k.theme) : MC.goTo("pensar/" + k.mode));
  const lesson = (tag) => { MC.reviewPlan.study(tag); MC.openConcept(MC.notes.KIND[tag].concept); };
  const STATE = { gone: ["ok", "check", "Sumiu"], down: ["ok", "check", "Diminuindo"], up: ["err", "alert", "Aumentando"], same: ["warn", "repeat", "Repete"], new: ["warn", "repeat", "Novo"] };
  const seen = new Set(); // what was already celebrated in this visit
  let said = "";

  // the last games, oldest first: filled = the mistake was there
  function dots(list, label) {
    const d = el("div", "games-dots");
    d.setAttribute("role", "img");
    d.setAttribute("aria-label", label);
    d.append(...list.map((hit, i) => { const x = el("i", hit ? "hit" : ""); x.style.setProperty("--d", i * 60 + "ms"); return x; }));
    return d;
  }
  function state(key) {
    const [cls, icon, text] = STATE[key], s = el("span", "tag-state " + cls);
    s.append(MC.icon(icon), text);
    return s;
  }
  function card(tag, t, demo) {
    const k = MC.notes.KIND[tag], box = el("article", "entry pattern"), head = el("div", "pattern-head"), row = el("div", "ctrl");
    head.append(el("b", "", k.name), state(t.state));
    box.append(head, note(`Em ${t.n} das últimas ${t.of} partidas. ${t.state === "gone" ? "Fora das cinco mais recentes." : k.focus}`), dots(t.dots, `Partidas da mais antiga à mais nova: o erro apareceu em ${t.dots.filter(Boolean).length} de ${t.dots.length}.`));
    if (t.studied) box.append(note(t.state === "gone" ? `Sumiu depois do estudo de ${date(t.studied)}.` : `Estudado em ${date(t.studied)}.`));
    if (demo) return box;
    row.append(button("", "Abrir a lição", () => lesson(tag)), button("", "Treinar", () => train(k)));
    if (t.state !== "gone") row.append(button("", "Virar meta", () => { MC.reviewPlan.setMeta(tag); MC.goTo("revisao/raiox"); MC.effects.scene("begin", "Meta criada", k.name); }));
    box.append(row);
    return box;
  }

  function since(n) {
    const box = $("r-since");
    if (n < 3) return box.replaceChildren();
    const look = MC.reviewPlan.look(), list = look ? MC.reviewPlan.changes(look) : [];
    if (!look.prev) return box.replaceChildren(note("Primeira leitura. Daqui em diante mostro aqui o que mudou."));
    if (!list.length) return box.replaceChildren(note(`Nada mudou desde ${date(look.prev.at)}.`));
    const ul = el("ul", "tips changes");
    ul.append(...list.map((c) => { const li = el("li", c.good ? "ok" : "err"); li.append(MC.icon(c.good ? "check" : "alert"), c.text); return li; }));
    box.replaceChildren(el("h3", "", `Desde ${date(look.prev.at)}`), ul);
  }

  // nothing analysed yet: what the screen will show, clearly marked as made up
  function example() {
    const box = el("div", "example");
    box.append(el("p", "example-tag", "Exemplo, não são os seus jogos"),
      card("indefesa", { state: "down", n: 4, of: 10, studied: 0, dots: [1, 1, 0, 1, 0, 1, 0, 0, 0, 0].map(Boolean) }, true),
      card("garfo", { state: "same", n: 3, of: 10, studied: 0, dots: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0].map(Boolean) }, true));
    return box;
  }

  function patterns(animate) {
    const games = MC.profile.get().games.filter((g) => Number.isFinite(g.acc)), box = $("r-patterns"), magno = $("r-magno");
    since(games.length);
    if (games.length < 3) {
      magno.hidden = true;
      box.replaceChildren(note(`Com ${3 - games.length === 1 ? "mais uma partida analisada" : `mais ${3 - games.length} partidas analisadas`} eu mostro os seus padrões. Veja como fica:`), example(),
        button("primary", "Buscar minhas partidas", () => MC.goTo("revisao/partidas")));
      return;
    }
    const list = MC.reviewPlan.trends(), top = list.find((t) => t.state !== "gone" && t.n >= 2), gone = list.filter((t) => t.state === "gone");
    const words = top ? `O que mais aparece é ${MC.notes.KIND[top.tag].name.toLowerCase()}: ${top.n} das últimas ${top.of} partidas. ${MC.notes.KIND[top.tag].focus}`
      : gone.length ? "Os defeitos antigos sumiram das últimas partidas. É assim que se sobe." : "Nada se repete nas últimas partidas.";
    magno.hidden = false;
    magno.replaceChildren(el("b", "", "Magno: "), words);
    box.replaceChildren(...(list.length ? list.map((t) => card(t.tag, t)) : [note("Nenhum erro grave nas últimas partidas.")]));
    if (!animate) return;
    MC.effects.cascade(box, 120);
    MC.effects.pop(magno);
    if (words !== said && MC.magno.wide()) MC.magno.tell(words, { quiet: true, mood: top ? "pensa" : "feliz" });
    said = words;
    gone.filter((t) => !seen.has("gone:" + t.tag)).forEach((t) => { seen.add("gone:" + t.tag); MC.sound.fx("glint", .5); });
  }

  // ---------- the goal ----------
  function step(done, title, text, actions, extra) {
    const li = el("li", "goal-step" + (done ? " done" : "")), mark = el("span", "goal-mark"), body = el("div"), row = el("div", "ctrl");
    mark.setAttribute("aria-hidden", "true");
    if (done) mark.append(MC.icon("check"));
    row.append(...actions);
    body.append(el("b", "", title + (done ? " (feito)" : "")), note(text), ...(extra ? [extra] : []), row);
    li.append(mark, body);
    return li;
  }
  function choose(box) {
    const top = MC.reviewPlan.trends().find((t) => t.state !== "gone"), field = el("div", "field"), label = el("label", "", "Qual erro você quer tirar do seu jogo?"), select = el("select");
    label.htmlFor = select.id = "r-metatag";
    select.append(...Object.entries(MC.notes.KIND).map(([t, k]) => new Option(k.name, t)));
    select.value = top ? top.tag : "indefesa";
    field.append(label, select);
    box.replaceChildren(note("Escolha um erro. Eu ensino a rotina para evitá-lo, você treina, e as suas próximas partidas conferem."), field,
      button("primary", "Criar meta", () => { MC.reviewPlan.setMeta(select.value); goal(true); MC.effects.scene("begin", "Meta criada", MC.notes.KIND[select.value].name); }));
  }
  function goal(animate) {
    const R = MC.reviewPlan, m = R.meta(), box = $("r-meta");
    if (!m) return choose(box);
    const fresh = R.check(), k = MC.notes.KIND[m.tag], s = R.steps(m), done = !!(m.done || fresh), mine = R.mistakesOf(m.tag);
    const routine = el("ol", "routine");
    routine.append(...R.HOW[m.tag].map((q) => el("li", "", q)));
    const list = el("ol", "goal-steps");
    list.append(
      step(done || s.lesson, "1. Aprender", "Abra a lição, veja o exemplo e responda pelo menos um exercício dela.", [button("", "Abrir a lição", () => lesson(m.tag))]),
      step(done || s.practice >= R.NEED, "2. Treinar", `${done ? R.NEED : s.practice} de ${R.NEED} acertos nos puzzles do tema ou nos seus próprios erros.`,
        [...(mine.length ? [button("", `Meus ${mine.length === 1 ? "1 erro" : mine.length + " erros"}`, () => MC.trainList(mine.slice(0, R.NEED)))] : []), button("", "Puzzles do tema", () => train(k))]),
      step(done || s.apply.ok, "3. Aplicar", `Nas próximas partidas, fazendo a rotina antes de cada lance: o erro pode aparecer em no máximo ${R.ALLOW} de ${R.RECENT}. ${s.apply.n ? `Jogadas desde a meta: ${s.apply.n}; com o erro: ${s.apply.bad}.` : "Nenhuma partida desde que a meta começou."}`,
        [button("", "Jogar uma partida", MC.quickPlay), button("", "Revisar uma partida", () => MC.goTo("revisao/partidas"))],
        dots(s.apply.marks.map((ok) => !ok), `${s.apply.n} de ${R.RECENT} partidas, ${s.apply.bad} com o erro.`)));
    box.replaceChildren(el("p", "goal-title", `${k.name}: no máximo ${R.ALLOW} vez em ${R.RECENT} partidas`),
      ...(done ? [el("p", "goal-won", `Meta alcançada em ${date(m.done || Date.now())}. A rotina agora é sua.`)] : []),
      el("h3", "", "Antes de cada lance, pergunte"), routine, el("h3", "", "O caminho"), list,
      button("", done ? "Nova meta" : "Desistir da meta", () => { R.dropMeta(); goal(true); }));
    const passed = [done || s.lesson, done || s.practice >= R.NEED, done || s.apply.ok];
    passed.forEach((ok, i) => {
      const key = `${m.at}:${i}`, node = list.children[i].querySelector(".goal-mark");
      if (ok && animate) MC.effects.pop(node, seen.has(key) ? null : "right");
      if (ok) seen.add(key);
    });
    if (fresh) MC.effects.scene("passed", "Meta alcançada", k.name);
  }

  MC.reviewPanels = { patterns, goal };
})(window.MC);

"use strict";
(function (MC) {
  const $ = MC.$;
  let games = []; // normalized {label, pgn, whiteName, blackName, user}

  const say = (t, bad) => { $("r-status").textContent = t; $("r-status").className = bad ? "err" : ""; };

  // e.why = what the player reads. Chess.com hides its 404 from the browser (no CORS), so that one ends in the general message
  const fail = (why) => Object.assign(new Error(why), { why });
  async function get(url, opts) {
    const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) });
    if (r.status === 404) throw Object.assign(fail("Usuário não encontrado. Confira o nome e o site escolhido."), { user: true });
    if (r.status === 429) throw fail("O site pediu uma pausa por excesso de consultas. Tente daqui a um minuto.");
    if (!r.ok) throw fail(`O site respondeu com um erro (${r.status}). Tente daqui a pouco.`);
    return r;
  }

  // finished games of standard chess only, newest first
  async function fetchLichess(u, n) {
    const r = await get(
      `https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=${n}&pgnInJson=true&clocks=true&sort=dateDesc&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence`,
      { headers: { Accept: "application/x-ndjson" } }
    );
    const text = await r.text();
    return text.trim().split("\n").filter(Boolean).map((l) => {
      const j = JSON.parse(l);
      const w = (j.players.white.user && j.players.white.user.name) || "?";
      const b = (j.players.black.user && j.players.black.user.name) || "?";
      return { label: `${w} vs ${b} (${j.speed || ""})`, pgn: j.pgn, whiteName: w, blackName: b, mode: j.speed || "", src: "lichess" };
    });
  }
  async function fetchChessCom(u, n) {
    const a = await (await get(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`)).json();
    if (!a.archives || !a.archives.length) throw Object.assign(fail("Este usuário não tem partidas públicas."), { user: true });
    const out = [];
    for (const month of a.archives.slice(-6).reverse()) { // one month at a time, until there are enough; half a year back at most
      const url = new URL(month);
      if (url.origin !== "https://api.chess.com") continue;
      out.push(...((await (await get(url.href)).json()).games || []).filter((g) => g.rules === "chess" && g.pgn).reverse());
      if (out.length >= n) break;
    }
    return out.slice(0, n).map((g) => ({
      label: `${g.white.username} vs ${g.black.username} (${g.time_class || ""})`,
      pgn: g.pgn,
      whiteName: g.white.username,
      blackName: g.black.username,
      mode: g.time_class || "", src: "chesscom",
    }));
  }
  const fetchGames = (site, u, n) => (site === "lichess" ? fetchLichess(u, n) : fetchChessCom(u, n));
  MC.publicGames = { fetch: fetchGames, why: (e) => why(e) }; // Aberturas reads the same games

  // thinking time of each half-move, from the clocks written in the game: what was left before, less what is left now, plus the increment
  MC.clockTimes = function (pgn, control) {
    const left = [...pgn.matchAll(/\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/g)].map((m) => (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000), [base, inc = 0] = String(control || "").split("+").map((x) => 1000 * +x);
    return base > 0 ? left.map((ms, i) => Math.max(0, (i < 2 ? base : left[i - 2]) - ms + (i < 2 ? 0 : inc))) : [];
  };
  // a game of another site, ready for MC.examine; {why} when it cannot be used
  function open(g, user) {
    const chess = new Chess();
    if (!chess.load_pgn(g.pgn)) return { why: "Esta partida não pôde ser lida: pode ser uma variante do xadrez. Escolha outra." };
    const human = g.whiteName.toLowerCase() === user ? "w" : g.blackName.toLowerCase() === user ? "b" : null, head = chess.header();
    if (!human) return { why: "Usuário não é um dos jogadores desta partida." };
    if (head.Result === "*") return { why: "Esta partida ainda não terminou. Só analiso partidas encerradas." };
    if (head.SetUp === "1" || head.FEN) return { why: "Esta partida começou de outra posição. Escolha outra." };
    const res = { "1-0": human === "w" ? 1 : 0, "0-1": human === "b" ? 1 : 0, "1/2-1/2": .5 }[head.Result] ?? null, verbose = chess.history({ verbose: true }), clocks = MC.clockTimes(g.pgn, head.TimeControl);
    return { start: new Chess().fen(), verbose, human, res, names: { w: g.whiteName, b: g.blackName }, mode: g.mode, src: g.src, spent: verbose.map((m, i) => (m.color === human ? clocks[i] : undefined)),
      flag: res === 0 && /time/i.test(head.Termination || ""), at: Date.parse(`${(head.UTCDate || head.Date || "").replace(/\./g, "-")}T${head.UTCTime || "00:00:00"}Z`) || 0 };
  }

  // what a game was for the one who is looking: result, opening, date
  const RESULT = { 1: ["ok", "check", "Vitória"], 0.5: ["warn", "repeat", "Empate"], 0: ["err", "close", "Derrota"] };
  const FILTERS = [["all", "Todas"], ["w", "Vitórias"], ["d", "Empates"], ["l", "Derrotas"], ["marked", "Marcadas"]];
  let filter = "all";
  const facts = new Map(); // game -> what was read from its moves: reading a PGN is not free
  function about(g) {
    const key = MC.reviewPlan.gameKey(g);
    if (!facts.has(key)) {
      const d = open(g, g.user), board = new Chess();
      let opening = "";
      if (!d.why) d.verbose.slice(0, 16).forEach((m) => { board.move(m); const o = MC.openingFor(board.fen()); if (o) opening = o.name; });
      facts.set(key, d.why ? { res: null, opening: "", at: 0 } : { res: d.res, opening, at: d.at, color: d.human, foe: d.names[d.human === "w" ? "b" : "w"] });
    }
    return facts.get(key);
  }
  const fits = (g) => filter === "all" || (filter === "marked" ? MC.reviewPlan.marked(g) : about(g).res === { w: 1, d: .5, l: 0 }[filter]);
  const MODE = { bullet: "Bullet", ultraBullet: "UltraBullet", blitz: "Blitz", rapid: "Rápida", classical: "Clássica", correspondence: "Por correspondência", daily: "Diária" };

  function row(g) {
    const a = about(g), li = el("li", "game"), btn = button("item", "", () => reviewGame(g, btn)), text = el("span"), kept = MC.reviewPlan.marked(g);
    const [cls, icon, word] = RESULT[a.res] || ["", "repeat", "Sem resultado"], chip = el("span", "tag-state " + cls), had = MC.profile.get().games.find((x) => x.at === a.at && Number.isFinite(x.acc));
    chip.append(MC.icon(icon), word);
    text.append(el("b", "", a.foe ? `contra ${a.foe}` : g.label), el("small", "", [a.color && (a.color === "w" ? "de brancas" : "de pretas"), a.opening || "abertura fora do livro", a.at ? new Date(a.at).toLocaleDateString("pt-BR") : "", MODE[g.mode] || g.mode, had ? `analisada, ${had.acc}%` : ""].filter(Boolean).join(" · ")));
    btn.append(chip, text);
    const mark = button("mark" + (kept ? " on" : ""), "", () => {
      const on = MC.reviewPlan.mark(g);
      drawList();
      const again = [...$("r-list").querySelectorAll(".mark")].find((b) => b.dataset.key === MC.reviewPlan.gameKey(g));
      MC.effects.pop(again, on ? "glint" : "back");
      if (again) again.focus();
    });
    mark.dataset.key = MC.reviewPlan.gameKey(g);
    mark.setAttribute("aria-pressed", kept);
    mark.setAttribute("aria-label", `${kept ? "Tirar a marca da" : "Marcar a"} partida contra ${a.foe || g.label}`);
    mark.append(MC.icon("star"));
    li.append(btn, mark);
    return li;
  }
  function drawList(animate) {
    const marks = MC.profile.get().marks, pool = filter === "marked" ? marks : games, box = $("r-filter"), ul = $("r-list");
    box.hidden = !games.length && !marks.length;
    box.replaceChildren(...FILTERS.map(([k, name]) => {
      const n = k === "marked" ? marks.length : games.filter((g) => k === "all" || about(g).res === { w: 1, d: .5, l: 0 }[k]).length;
      const b = button("chip" + (filter === k ? " on" : ""), `${name} ${n}`, () => { filter = k; drawList(true); $("r-filter").querySelector(".on").focus(); });
      b.setAttribute("aria-pressed", filter === k);
      return b;
    }));
    const shown = pool.filter(fits);
    ul.replaceChildren(...shown.map(row));
    if (!shown.length && !box.hidden) ul.append(el("li", "note", filter === "marked" ? "Nenhuma partida marcada. Toque na estrela de uma partida." : "Nenhuma partida assim nesta busca."));
    if (animate) MC.effects.cascade(ul, 60);
  }

  async function search() {
    const u = $("r-user").value.trim();
    if (!u) { MC.fieldError($("r-user"), "Digite o nome de usuário."); $("r-user").focus(); return; }
    MC.fieldError($("r-user"));
    const site = $("r-site").value;
    MC.motion.skeleton($("r-list"), 6);
    say("Buscando partidas…");
    try {
      games = await fetchGames(site, u, 12);
      games.forEach((g) => (g.user = u.toLowerCase()));
      filter = "all";
      drawList(games.length > 0);
      say(games.length ? `${games.length} ${games.length === 1 ? "partida" : "partidas"}. Escolha uma para revisar.` : "Nenhuma partida encontrada.");
    } catch (e) {
      games = [];
      drawList();
      if (e.user) { MC.fieldError($("r-user"), e.why); say(""); return; }
      say(!navigator.onLine ? "Sem internet. A Revisão precisa de rede para buscar as partidas."
        : e.why || (e.name === "TimeoutError" ? "O site demorou demais para responder. Tente de novo." : "Não foi possível buscar as partidas. Confira o nome de usuário e a internet, ou tente daqui a pouco."), true);
    }
  }

  async function reviewGame(g, btn) {
    const d = open(g, g.user);
    if (d.why) { say(d.why, true); return; }
    X.stop = true; // two reviews at once would mix engine answers
    const bar = MC.motion.progress(btn);
    $("r-list").inert = true;
    const seen = await MC.examine(d.start, d.verbose, Math.max(80, Math.min(1000, +$("r-movetime").value || 180)), (n, of) => { bar.set(n / of); say(`Analisando ${n + 1}/${of}…`); });
    bar.end(true);
    $("r-list").inert = false;
    MC.profile.bump("gamesReviewed");
    say("Revisão concluída.");
    MC.openGuided({ ...seen, ...d, from: "revisao" });
  }

  // ---------- Raio-X: twenty games, one after the other. Each is saved as soon as it is ready, so stopping loses nothing ----------
  const X = { on: false, stop: false, ms: 70 };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const why = (e) => (!navigator.onLine ? "Sem internet. As partidas vêm do site escolhido." : e.why || "Não foi possível buscar as partidas. Confira o nome e tente daqui a pouco.");
  async function xray() {
    if (X.on) { X.stop = true; return; }
    const u = $("r-user").value.trim(), st = $("r-xstatus"), bar = $("r-xbar");
    $("r-xpop").hidden = true;
    if (!u) { MC.fieldError($("r-user"), "Digite o nome de usuário."); $("r-user").focus(); return; }
    MC.fieldError($("r-user"));
    Object.assign(X, { on: true, stop: false });
    $("r-xray").textContent = "Parar";
    st.textContent = "Buscando partidas…";
    let fresh = 0;
    try {
      const all = (await fetchGames($("r-site").value, u, 20)).map((g) => open(g, u.toLowerCase())).filter((d) => !d.why && d.at && d.verbose.length >= 10), had = new Set(MC.profile.get().games.map((g) => g.at)), todo = all.filter((d) => !had.has(d.at));
      if (!all.length) throw fail("Nenhuma partida encerrada de xadrez comum foi encontrada.");
      bar.hidden = false;
      for (const [i, d] of todo.entries()) {
        const seen = await MC.examine(d.start, d.verbose, X.ms, (n, of) => { if (X.stop) return false; bar.firstElementChild.style.setProperty("--v", (100 * (i + n / of)) / todo.length); st.textContent = `Partida ${i + 1} de ${todo.length}, posição ${n + 1} de ${of}. Pode usar outras telas.`; });
        if (!seen) break;
        MC.notes.file({ ...d, ...seen, few: 2 }); // the two worst of each game become exercises: more would bury the player
        MC.profile.bump("gamesReviewed");
        fresh++;
      }
      st.textContent = X.stop ? `Parado. ${MC.notes.times(fresh, "partida analisada", "partidas analisadas")} agora. Continue quando quiser: as prontas não se repetem.` : fresh ? "Raio-X pronto." : "As últimas partidas já estavam analisadas.";
    } catch (e) { st.textContent = why(e); }
    X.on = false;
    bar.hidden = true;
    $("r-xray").textContent = "Fazer o Raio-X";
    MC.notes.retire();
    renderXray(fresh > 0);
    MC.reviewPanels.goal(true); // new games count for the goal
    if (fresh) MC.effects.note($("r-xpop"), `Anotado no Caderno: os erros de ${MC.notes.times(fresh, "partida", "partidas")}. Ver o Caderno.`);
    renderHabits();
  }
  async function renderXray(animate = false) {
    const games = MC.profile.get().games.filter((g) => g.src === "lichess" || g.src === "chesscom").slice(0, 20), box = $("r-xout"), N = MC.notes;
    if (games.length < 3) { box.replaceChildren(); return; }
    await MC.library.load().catch(() => {});
    const x = N.xray(games), dl = el("dl", "figures"), row = (k, v) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); dl.append(d); }, wdl = (g) => `${g.w} V, ${g.d} E, ${g.l} D`;
    row("Partidas", `${x.n}: ${wdl(x)}`);
    row("Precisão média", `${x.acc}%`);
    row("Erros por partida", x.bad.toFixed(1).replace(".", ","));
    x.colors.forEach((c) => row(c.k === "w" ? "De brancas" : "De pretas", `${wdl(c)}, ${c.acc}%`));
    x.modes.forEach((m) => row({ bullet: "Bullet", ultraBullet: "UltraBullet", blitz: "Blitz", rapid: "Rápida", classical: "Clássica", correspondence: "Por correspondência", daily: "Diária" }[m.k] || m.k, `${wdl(m)}, ${m.acc}%`));
    if (x.weak) row("Fase com mais erros", x.weak);
    if (x.convert.n) row("Esteve ganhando e venceu", `${x.convert.ok} de ${x.convert.n}`);
    if (x.resist.n) row("Esteve perdendo e não perdeu", `${x.resist.ok} de ${x.resist.n}`);
    if (x.fast !== null) row(`Erros jogados em menos de ${MC.FAST / 1000} s`, `${x.fast}%`);
    if (x.flags) row("Derrotas no tempo", x.flags);
    const tips = el("ul", "tips"), stage = x.stage !== null && MC.course.stages[x.stage];
    tips.append(...Object.entries(x.share).filter(([, n]) => n >= N.REPEAT).slice(0, 3).map(([t, n]) => el("li", "", `${N.KIND[t].name}: em ${n} de ${x.n} partidas. ${N.KIND[t].focus}`)));
    box.replaceChildren(dl, ...(tips.children.length ? [el("h3", "", "O que mais custa pontos"), tips] : []),
      ...(x.opens.length ? [el("h3", "", "Suas aberturas"), ...x.opens.slice(0, 4).map((o) => el("p", "note", `${o.k}: ${wdl(o)}, ${o.acc}%`))] : []),
      ...(stage ? [el("h3", "", "Matrícula"), el("p", "", `Pelos seus erros, comece pela ${stage.title}. O que já souber, resolva na prova.`), button("primary", "Ir para o Curso", () => MC.openStage(x.stage))] : []),
      button("", "Ver o Caderno do Magno", () => MC.goTo("caderno")));
    if (animate) MC.effects.cascade(box);
  }

  // ---------- a rival: only the openings of public games ----------
  // color = the rival's in these games, so the player studies the other side
  function lineRow(rival, color, o) {
    const wrap = el("div", "line-row"), b = button("item", "", () => (o.moves ? MC.openOpening(o.moves) : null)), t = el("span", "", o.name);
    b.disabled = !o.moves;
    t.append(el("small", "", `${MC.notes.times(o.n, "vez", "vezes")}, ${Math.round((100 * o.pts) / o.n)}% dos pontos para ele`));
    b.append(t);
    wrap.append(b);
    const line = { rival, name: o.name, color: color === "w" ? "b" : "w", moves: o.moves };
    if (!o.moves || !MC.reviewPlan.items(line).length) return wrap;
    const keep = button("", "", () => {
      if (!MC.reviewPlan.saveLine(line)) return;
      set(true);
      MC.effects.note($("r-lpop"), `Anotado no Caderno: a linha "${o.name}" contra ${rival}. Ver o Caderno.`);
    });
    const set = (kept) => { keep.textContent = kept ? "Guardada" : "Guardar para estudar"; keep.disabled = kept; };
    set(MC.reviewPlan.hasLine(line));
    wrap.append(keep);
    return wrap;
  }
  async function prepare() {
    const u = $("r-rival").value.trim(), box = $("r-lines");
    if (!u) { MC.fieldError($("r-rival"), "Digite o nome do rival."); return; }
    MC.fieldError($("r-rival"));
    $("r-lpop").hidden = true;
    box.replaceChildren(el("p", "note", "Buscando partidas…"));
    try {
      const all = (await fetchGames($("r-site").value, u, 50)).map((g) => open(g, u.toLowerCase())).filter((d) => !d.why);
      const rows = MC.notes.lines(all.map((d) => { const g = new Chess(); let name = "", moves = ""; d.verbose.slice(0, 16).forEach((m) => { g.move(m); const o = MC.openingFor(g.fen()); if (o) { name = o.name; moves = g.history().join(" "); } }); return { color: d.human, res: d.res, name, moves }; }));
      if (!all.length) throw fail("Nenhuma partida encerrada de xadrez comum foi encontrada.");
      box.replaceChildren(...rows.filter((r) => r.n).flatMap((r) => [el("h3", "", `De ${r.color === "w" ? "brancas" : "pretas"}, ${MC.notes.times(r.n, "partida", "partidas")}`), ...r.list.map((o) => lineRow(u, r.color, o))]),
        el("p", "note", "Toque em uma abertura para estudar no livro. \"Guardar para estudar\" leva a linha para o Caderno."));
      MC.effects.cascade(box, 60);
    } catch (e) { box.replaceChildren(el("p", "note", why(e))); }
  }

  // what repeats over the analysed games, from Partida and from here
  function renderHabits() {
    const r = MC.coach.report(MC.profile.get().games), box = $("r-habits"), li = (t) => Object.assign(document.createElement("li"), { textContent: t });
    const of = (x) => `${x.ok} de ${x.n}`, list = document.createElement("ul"), p = document.createElement("p");
    p.className = "note";
    box.replaceChildren(p);
    if (r.n < 3) { p.textContent = `Analise ${3 - r.n === 1 ? "mais uma partida" : `mais ${3 - r.n} partidas`} para ver o que se repete.`; return; }
    p.textContent = `Últimas ${r.n} partidas analisadas. Precisão média: ${r.acc}%.`;
    list.className = "tips";
    if (r.weak) list.append(li(`Fase com mais erros: ${r.weak}.`));
    if (r.tags[0]) list.append(li(`Erro mais comum: ${MC.coach.TAGS[r.tags[0][0]].toLowerCase()}, ${r.tags[0][1]} ${r.tags[0][1] === 1 ? "vez" : "vezes"}.`));
    if (r.convert.n) list.append(li(`Esteve ganhando e venceu: ${of(r.convert)}.`));
    if (r.resist.n) list.append(li(`Esteve perdendo e não perdeu: ${of(r.resist)}.`));
    if (r.punish.n) list.append(li(`O adversário errou e você aproveitou: ${of(r.punish)}.`));
    box.append(list);
  }

  // ---------- the four parts: #revisao/<tab> ----------
  const TABS = ["padroes", "partidas", "raiox", "rival"];
  let tab = "padroes";
  function showTab(name) {
    tab = name;
    $("r-tabs").querySelectorAll("a").forEach((a) => { const on = a.dataset.tab === tab; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    document.querySelectorAll("#tab-revisao .rpanel").forEach((p) => (p.hidden = p.dataset.panel !== tab));
    if (tab === "padroes") { MC.reviewPanels.patterns(true); renderHabits(); }
    if (tab === "partidas") drawList();
    if (tab === "raiox") { MC.reviewPanels.goal(true); renderXray(); }
  }

  MC.initReview = function () {
    const want = location.hash.split("/")[1];
    if (!MC._reviewInit) {
      MC._reviewInit = true;
      $("r-search").onclick = search;
      $("r-xray").onclick = xray;
      $("r-prepare").onclick = prepare;
      $("r-xpop").onclick = () => MC.goTo("caderno");
      $("r-lpop").onclick = () => MC.goTo("caderno");
      $("r-user").addEventListener("keydown", (e) => { if (e.key === "Enter") { MC.goTo("revisao/partidas"); search(); } });
    }
    showTab(TABS.includes(want) ? want : tab);
  };
})(window.MC);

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

"use strict";
// Torre: the climb seen from outside, with the chest and the shop. The fights happen on the Partida screen.
(function (MC) {
  const $ = MC.$, W = MC.tower, B = MC.towerBook, N = MC.notes, WEEK = "semana", BOOK = "caderno";
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const EMPTY = { run: null, best: 0, score: 0, tops: 0, grade: 1, medals: {} };
  // t = which Torre; without it, the one on the screen
  const at = () => MC.profile.get().towerAt, level = () => MC.coach.level(MC.profile.get());
  const saved = (t = at()) => (t === "classica" ? MC.profile.get().tower : MC.profile.get().towers[t] || EMPTY);
  const save = (v, t = at()) => MC.profile.set(t === "classica" ? "tower" : "towers." + t, { ...saved(t), ...v });
  const open = () => { const { semana, caderno, ...rest } = MC.profile.get().towers; return W.open({ classica: MC.profile.get().tower, ...rest }, level()); };
  MC.towerRun = (t) => saved(t).run;
  MC.saveTowerRun = (run, t) => { save({ run }, t); collect(run); };
  // the Coleção keeps every card that was ever in the hand, and its special versions
  function collect(run) {
    if (!run || W.old(run)) return;
    const all = MC.profile.get().cards, next = { ...all };
    for (const { id, foil } of W.deck(run)) if (!next[id] || (foil && !next[id].includes(foil))) next[id] = [...(next[id] || []), ...(foil ? [foil] : [])];
    if (Object.keys(next).some((id) => next[id] !== all[id])) MC.profile.set("cards", next);
  }
  MC.towerText = () => (at() === WEEK ? "A mesma subida para todo mundo, até domingo." : t0().text);
  let grade = 0, asking = null, opened = ""; // degree chosen on the screen; card waiting for the piece it marks; chest already opened on this visit
  let start = "livre", terms = []; // deck and contract of the next climb

  // ---------- which Torre ----------
  function picker() {
    const n = open(), go = (t) => () => { MC.profile.set("towerAt", t); grade = 0; asking = null; MC.sound.fx("step"); render(); $("to-pick").querySelector(".on").focus(); };
    $("to-pick").replaceChildren(...[...W.LIST, BOOK, WEEK].map((t, i) => {
      const b = button("spire" + (t === at() ? " on" : ""), "", go(t)), name = t === WEEK ? "Semana" : t === BOOK ? "Caderno" : W.TOWERS[t].name.replace(/Torre (d[aeo] )?/, ""), top = t !== WEEK && saved(t).tops;
      b.style.setProperty("--tw", `var(--tw-${t})`);
      b.append(MC.skyline(t), el("span", "", name));
      b.setAttribute("aria-label", (t === WEEK ? "Subida da Semana" : t === BOOK ? B.name : W.TOWERS[t].name) + (top ? ", topo alcançado" : ""));
      if (top) b.classList.add("topped");
      b.setAttribute("aria-pressed", t === at());
      if (W.TOWERS[t] && i >= n && !saved(t).run) { b.disabled = true; b.append(MC.icon("lock")); b.setAttribute("aria-label", W.TOWERS[t].name + ", fechada"); }
      return b;
    }));
    $("to-about").textContent = `${t0() ? t0().theme + ". " : ""}${MC.towerText()}${W.TOWERS[at()] && n < W.LIST.length ? " Cada topo alcançado abre mais uma torre." : ""}`;
  }
  const t0 = () => (at() === BOOK ? B : W.TOWERS[at()]);

  // ---------- floors ----------
  // the way of playing of who has already beaten the player
  const known = (b) => { const f = MC.profile.get().foes[b.id]; return b.how && f && f.l ? ` Você já sabe: ${b.how}.` : ""; };
  function floors(run) {
    const now = run ? run.floor : -1, old = W.old(run), book = at() === BOOK;
    if (!run && (at() === WEEK || (book && B.missing()))) return []; // the climb of the week, or of the Caderno, before it can be known
    if (!run && book) run = W.bookRun(); // its order is never drawn: it can be seen before
    const t = run ? W.of(run) : t0(), last = t.bots.length - 1, bots = run && !old ? [...run.order.map((i) => t.bots[i]), t.bots[last]] : t.bots;
    return bots.map((b, i) => {
      const li = el("li", "floor" + (i === now ? " now" : i < now ? " done" : "") + (i === bots.length - 1 ? " boss" : "")), x = el("div", "sign"), win = el("span", "window"), rule = old ? t.rules[i] : i === last || book ? b.rule : null, here = run && !old && W.bot({ ...run, floor: i });
      if (i === now) li.setAttribute("aria-current", "step");
      x.append(el("b", "", b.name), el("small", "", rule && rule.name ? `${old || i !== last ? "" : "Chefe. "}${rule.name}` : b.bio));
      win.append(MC.botFace(b.id));
      const rate = old ? b.r : here ? here.r : "", state = i < now ? "Vencido" : i === now ? "Agora" : "";
      if (rate || state) { const line = el("span", "row-info"); line.append(...(rate ? [el("span", "rate", rate)] : []), ...(state ? [el("span", "state", state)] : [])); x.append(line); }
      li.append(el("span", "nth", run || i === last ? i + 1 : "?"), win, x);
      return li;
    }).reverse(); // the top is on top
  }
  const coins = (n, one, more, icon) => { const s = el("span", "coins"); s.setAttribute("role", "img"); s.setAttribute("aria-label", many(n, one, more)); s.append(...Array.from({ length: n }, () => MC.icon(icon))); return s; };

  // the building: the camera stands on the floor of now, and rises when a floor was beaten since the last look
  const looked = {};
  function camera(run) {
    const box = $("to-floors"), li = box.querySelector(".now"), key = at(), before = looked[key], place = (x) => x.offsetTop + x.offsetHeight / 2 - box.clientHeight / 2;
    looked[key] = run ? { seed: run.seed, floor: run.floor } : null;
    if (!li) { box.scrollTop = run ? 0 : box.scrollHeight; return; }
    const rose = before && before.seed === run.seed && run.floor > before.floor && MC.motion.on(), from = rose && [...box.children].reverse()[before.floor];
    box.scrollTop = place(from || li);
    if (from) setTimeout(() => box.scrollTo({ top: place(li), behavior: "smooth" }), 350);
  }

  // ---------- cards ----------
  const OLDKIND = { ajuda: "Ajuda", pontos: "Pontos", ritmo: "Ritmo" }, kindName = (k) => (W.KINDS[k] || [OLDKIND[k]])[0];
  // what a card in the hand says about itself: level, piece, fights left
  const detail = (d, c) => (d.mark ? W.MARKS[d.mark] : c.kind === "estudo" ? `nível ${d.n}` : c.fights > 1 ? many(d.n, "luta", "lutas") : "");
  MC.towerCard = (d, run) => { const c = W.card(d.id, run), x = d.foil && W.FOILS[d.foil]; return { ...c, name: c.name + (x ? " " + x.name : ""), text: c.text + (x ? " " + x.text : ""), more: detail(d, c) }; };
  function tilt(b) {
    b.onpointermove = (e) => {
      const r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      Object.entries({ "--ty": (x - .5) * 22 + "deg", "--tx": (.5 - y) * 16 + "deg", "--mx": x * 100 + "%", "--my": y * 100 + "%" }).forEach(([k, v]) => b.style.setProperty(k, v));
    };
    b.onpointerleave = () => ["--tx", "--ty"].forEach((k) => b.style.removeProperty(k));
  }
  function card(id, i, price, why, foil) {
    const c = MC.towerCard({ id, foil }, MC.towerRun()), b = el("button", "tcard " + c.kind + (foil ? " foil " + foil : ""));
    b.style.setProperty("--i", i);
    b.append(MC.cardArt(id), el("b", "", c.name), el("small", "", c.text), el("i", "", price === undefined ? kindName(c.kind) : `${kindName(c.kind)}, ${many(price, "moeda", "moedas")}`));
    tilt(b);
    if (why) { b.setAttribute("aria-disabled", "true"); b.classList.add("cant"); }
    return b;
  }
  const say = (t) => { $("to-say").textContent = t; };
  const focus = () => { if ($("tab-torre").classList.contains("on")) { const b = $("to-now").querySelector("button:not(:disabled)"); if (b) b.focus(); } };
  // a Reforço needs a piece: the question takes the place of the cards
  function pick(id, then) {
    const run = MC.towerRun();
    if (W.card(id, run).kind !== "reforco") return then();
    asking = id;
    const list = el("div", "chips"), x = W.card(id);
    list.append(...W.free(run).map((k) => button("chip", W.MARKS[k], () => { asking = null; then(k); })), button("chip", "Voltar", () => { asking = null; render(); focus(); }));
    $("to-now").replaceChildren(el("h2", "", `${x.name}: em qual peça?`), el("p", "", `${x.text} A marca vale até o fim da subida.`), list);
    focus();
  }
  // the chosen card flies, the others leave; what it did is already saved: closing the page loses nothing
  function chosen(hand, b, sound) {
    MC.sound.fx(sound);
    MC.effects.party("done");
    if (!hand.isConnected) { render(); return focus(); }
    hand.classList.remove("deal");
    for (const x of hand.children) { x.disabled = true; x.classList.add(x === b ? "taken" : "left"); }
    setTimeout(() => { hand.remove(); render(); focus(); }, MC.motion.on() ? 700 : 0);
  }
  function chest(run, box) {
    const old = box.querySelector(".hand"), hand = el("div", "hand deal"), key = "bau" + run.t + run.floor;
    if (old && old.dataset.key === key) return; // already on the table: do not deal again
    if (!W.old(run) && opened !== key + run.seed) return shut(run, box, key + run.seed);
    hand.dataset.key = key;
    hand.append(...run.offer.map((id, i) => {
      const why = W.old(run) ? "" : W.full(run, id), b = card(id, i, undefined, why, W.foil(run, id));
      b.onclick = () => (why ? say(why) : pick(id, (mark) => { MC.saveTowerRun(W.take(run, id, mark)); chosen(hand, b, "climb"); }));
      return b;
    }));
    box.replaceChildren(el("h2", "", W.old(run) ? "Escolha uma carta" : `Escolha 1 entre ${run.offer.length}`), ...inside(run), hand);
    if (!W.old(run)) box.append(button("", "Não quero nenhuma", () => { MC.saveTowerRun(W.take(run, null)); render(); focus(); }));
    run.offer.forEach((_, i) => MC.sound.fx("step", i * .13));
  }
  // closed at first: one touch opens it, and it shakes for a moment. What is inside was already drawn
  function shut(run, box, key) {
    const art = MC.scenery("caixa", "chest-art"), extra = (run.box || []).length;
    const b = button("primary", "Abrir o baú", () => {
      b.disabled = true;
      const show = () => { if (opened === key) return; opened = key; if (at() === run.t && $("tab-torre").classList.contains("on")) { render(); focus(); } };
      MC.effects.chest(art, extra + 1, show);
    });
    box.replaceChildren(el("h2", "", "Baú"), el("p", "", "Pode ter 1, 3 ou 5 prêmios."), art, b);
  }
  // the presents that come with the card
  function inside(run) {
    const list = run.box || [];
    if (!list.length) return [];
    const row = el("ul", "gifts"), names = Object.fromEntries(W.CARDS.filter((c) => c.idea).map((c) => [c.idea, c]));
    row.append(...list.map((x, i) => { const li = el("li", x.idea ? "tcard estudo" : ""); li.style.setProperty("--i", i); li.append(x.idea ? MC.cardArt(names[x.idea].id) : MC.icon("coin"), x.idea ? names[x.idea].name + ", mais 1 nível" : many(x.coins, "moeda", "moedas")); return li; }));
    return [el("p", "", `${list.length + 1} prêmios: a carta que você escolher, e mais estes.`), row];
  }
  // one champion for the rest of the climb
  function champions(run, box) {
    const hand = el("div", "hand deal"), old = box.querySelector(".hand");
    if (old && old.dataset.key === "campeao") return;
    hand.dataset.key = "campeao";
    hand.append(...run.saints.map((id, i) => { const b = card(id, i); b.onclick = () => { MC.saveTowerRun(W.bless(run, id)); chosen(hand, b, "climb"); }; return b; }));
    box.replaceChildren(el("h2", "", "Bênção dos campeões"), el("p", "", "Um campeão ajuda até o fim da subida. Escolha qual."), hand);
  }
  function shop(run, box) {
    const price = W.rollPrice(run), hand = el("div", "hand"), key = "loja" + run.t + run.floor + run.shop.rolls, old = box.querySelector(".hand");
    hand.dataset.key = key;
    if (!old || old.dataset.key !== key) hand.classList.add("deal");
    hand.append(...run.shop.list.map((id, i) => {
      const c = W.card(id), cost = W.price(run, id), why = W.full(run, id) || (cost > run.coins ? `${c.name} custa ${many(cost, "moeda", "moedas")}, e você tem ${run.coins}.` : ""), b = card(id, i, cost, why, W.foil(run, id));
      b.onclick = () => (why ? say(why) : pick(id, (mark) => { MC.saveTowerRun(W.buy(run, id, mark)); chosen(hand, b, "card"); }));
      return b;
    }));
    const roll = button("", `Trocar as ofertas (${many(price, "moeda", "moedas")})`, () => { MC.saveTowerRun(W.roll(run)); MC.sound.fx("step"); render(); focus(); });
    roll.disabled = price > run.coins;
    const row = el("div", "row"); row.append(button("primary", `Subir ao andar ${run.floor + 1}`, () => { MC.saveTowerRun(W.leave(run)); MC.sound.fx("climb"); render(); focus(); }), roll);
    const have = el("p", "purse"); have.append(MC.icon("coin"), `${many(run.coins, "moeda", "moedas")}. Cada 5 guardadas rendem 1 na próxima vitória, até 3.`);
    box.replaceChildren(el("h2", "", "Loja"), have, ...(run.shop.list.length ? [hand] : [el("p", "note", "Você levou tudo.")]), row);
    const gift = W.skip(run);
    if (gift) box.append(el("p", "note", "Ou não compre nada, e leve um prêmio:"), button("", `Pular a loja: ${gift.name}, ${gift.text}`, () => { MC.saveTowerRun(W.pass(run)); MC.sound.fx("climb"); render(); say(`Você pulou a loja e levou ${gift.name}.`); focus(); }));
  }
  function deck(run) {
    const list = W.deck(run);
    $("to-cardbox").hidden = !run;
    $("to-slots").textContent = W.old(run) ? "" : `Estilos: ${run.cards.length} de ${W.slots(run)}. Ajudas: ${run.items.length} de ${W.ITEMS}.`;
    $("to-cards").replaceChildren(...(list.length ? list.map((d) => {
      const c = MC.towerCard(d, run), li = el("li", "tcard-row tcard " + c.kind + (d.foil ? " foil " + d.foil : "")), t = el("span", "", `${c.name}${c.more ? ` (${c.more})` : ""}: `);
      t.append(c.text); li.append(MC.cardArt(d.id), t);
      if (c.concept) li.append(button("chip", "Ler o tema", () => MC.openConcept(c.concept)));
      if (!W.old(run) && ["estilo", "ajuda"].includes(c.kind)) li.append(button("chip", `Vender por ${W.sellPrice(d.id)}`, () => { MC.saveTowerRun(W.sell(MC.towerRun(), d.id)); MC.sound.fx("card"); $("to-now").replaceChildren(); render(); say(`${W.card(d.id).name}: vendida.`); }));
      return li;
    }) : [el("li", "note", "Nenhuma ainda. Você escolhe uma a cada andar vencido.")]));
  }

  // ---------- beginning ----------
  function begin(box) {
    const s = saved(), top = W.grades(s, level());
    if (at() === WEEK) {
      const week = W.week(), run = W.weekRun(week), done = s.last && s.last.week === week;
      box.replaceChildren(el("h2", "", "Subida da Semana"), el("p", "", `Nesta semana, ${W.TOWERS[run.at].name}. Os adversários, os baús e as lojas são os mesmos para todo mundo; a força segue o nível de cada um.`));
      if (done) box.append(el("p", "", `Seu resultado: ${s.last.score} pontos, ${s.last.top ? "no topo" : `${s.last.floor} de ${W.FLOORS} andares vencidos`}.`), button("", "Baixar o cartão", () => share(s.last)));
      box.append(Object.assign(button("primary", done ? "Subir de novo" : "Começar a subida", () => { save({ run: W.weekRun(week), week }); MC.startTower(); }), { id: "to-start" }));
      return;
    }
    const book = at() === BOOK, short = book && B.missing();
    if (short) return box.replaceChildren(el("h2", "", B.name), el("p", "", `Os andares saem das suas partidas. Quando elas acabam, eu analiso e anoto o que se repete. ${short === 1 ? "Falta 1 partida analisada" : `Faltam ${short} partidas analisadas`} para a torre abrir.`), button("primary", "Jogar uma partida", MC.quickPlay));
    grade = grade && grade <= top ? grade : top;
    const g = el("div", "chips"); g.setAttribute("role", "group"); g.setAttribute("aria-label", "Grau");
    g.append(...W.GRADES.map((x, i) => { const n = i + 1, b = button("chip" + (n === grade ? " on" : ""), `Grau ${x.name}${s.medals[n] ? `, ${s.medals[n].toLowerCase()}` : ""}`, () => { grade = n; render(); $("to-now").querySelector(".chip.on").focus(); }); b.setAttribute("aria-pressed", n === grade); b.disabled = n > top; return b; }));
    box.replaceChildren(...(book ? plan() : [el("h2", "", "Cinco adversários e um chefe"),
      el("p", "", "A ordem dos cinco é sorteada, e a força parte do seu nível. Vencer sobe; perder gasta uma ficha; empate não gasta. A meta de pontos melhora o baú e rende moedas.")]),
      g, el("p", "note", `Grau ${W.GRADES[grade - 1].name}. ${W.GRADES[grade - 1].text}${grade > 1 ? " Soma as regras dos anteriores." : ""}${top < W.GRADES.length ? " Chegar ao topo abre o grau seguinte." : ""}`),
      ...choices(),
      Object.assign(button("primary", "Começar a subida", () => { const opts = { grade, deck: start, clauses: terms }; MC.saveTowerRun(book ? W.bookRun(undefined, opts) : W.newRun(at(), opts)); MC.startTower(); }), { id: "to-start" }));
  }
  // what the floors of the Caderno are made of
  function plan() {
    const tags = B.tags(), extra = tags.length - W.FLOORS, own = N.defects().length, name = (t) => N.KIND[t].name.toLowerCase();
    return [el("h2", "", `${tags.length} andares, um erro em cada`),
      el("p", "", `${own ? `O chefe é o que mais se repete nas suas partidas: ${name(tags[tags.length - 1])}. ${own < W.FLOORS ? "Os outros andares completam com o que apareceu pouco e com erros comuns." : ""}` : "Nada se repete nas últimas partidas. Os andares treinam os erros mais comuns."} Cair no erro do andar custa ${B.COST} pontos e o multiplicador. Vencer sem cair vale uma estrela.`),
      el("p", "note", extra ? `${many(extra, "andar a mais", "andares a mais")}, por erro que você aposentou: ${tags.slice(0, extra).map(name).join(", ")}.` : "Cada erro que você aposentar no Caderno dá um andar novo à torre.")];
  }
  // the fantasma waits beside the Torre do Caderno, and costs nothing
  function ghost() {
    const box = $("to-ghost"), n = B.ghost().length, f = MC.profile.get().foes.fantasma, row = el("div", "row fact"), text = el("div");
    box.hidden = at() !== BOOK;
    if (box.hidden) return;
    text.append(el("h2", "", "Seu fantasma"), el("p", "", "Ele joga com as posições em que você mais errou. Para vencer, ache o lance que você não achou antes."));
    row.append(MC.botFace("fantasma"), text);
    const go = button("", "Enfrentar o fantasma", () => MC.goTo("pensar/fantasma")), left = B.LEAST - n;
    go.disabled = left > 0;
    box.replaceChildren(row, go, el("p", "note", left > 0 ? `${left === 1 ? "Falta 1 erro" : `Faltam ${left} erros`} de partida analisada para ele aparecer.` : f ? `Até aqui: ${many(f.w, "vitória sua", "vitórias suas")} e ${many(f.l, "dele", "dele")}. Não gasta fichas.` : "Não gasta fichas."));
  }

  // ---------- report of a climb that ended ----------
  // a climb that ended leaves this until the report is closed
  const ended = (run, top, floor, score) => ({ began: run.began || 0, end: Date.now(), n: run.n || 0, size: W.size(run), top, floor, score });
  function report(box, c) {
    const seen = B.climb({ t: at(), ...c }), close = () => { save({ climb: null }); $("to-now").replaceChildren(); render(); focus(); };
    const places = (l) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : l[0]);
    const rows = seen.list.map((w) => {
      const e = el("div", "entry"), k = N.KIND[w.tag];
      e.append(el("h3", "", k.name), el("p", "", w.of ? `Não apareceu nesta subida, mas está no Caderno: ${w.of[0]} das últimas ${w.of[1]} partidas.` : `${many(w.n, "vez", "vezes")} nesta subida${w.foes.length ? `, contra ${places(w.foes)}` : ""}.`),
        button("", "Estudar isto agora", () => { MC.reviewPlan.study(w.tag); MC.openTopic(B.lesson(w.tag)); }));
      return e;
    });
    const read = MC.looking() ? "Ainda estou lendo a última luta. O relatório se completa sozinho." : seen.n < c.n ? `Li ${seen.n} de ${many(c.n, "luta", "lutas")}. As muito curtas, as de regra diferente e as interrompidas ficam de fora.` : `Li ${seen.n === 1 ? "a luta" : `as ${seen.n} lutas`} desta subida.`;
    const h = N.homework(), busy = h && !h.done, tag = seen.list.length && seen.list[0].tag, task = [];
    if (busy) task.push(el("h3", "", "Sua tarefa"), el("p", "", `${N.KIND[h.tag].focus} Já foram ${h.games.length} de ${N.CLEAN} partidas, ${h.clean} sem esse erro.`));
    else if (tag) task.push(el("h3", "", "Sua tarefa"), el("p", "", `${N.KIND[tag].focus} Vale para as próximas ${N.CLEAN} partidas analisadas.`), button("primary", "Aceitar a tarefa", () => { N.give(tag); render(); say("Tarefa anotada no Caderno."); focus(); }));
    box.replaceChildren(el("h2", "", "Relatório da subida"), el("p", "", `${c.top ? "Você chegou ao topo" : `Parou no andar ${Math.min(c.floor + 1, c.size)} de ${c.size}`}, com ${c.score} pontos.`), el("p", "note", read),
      ...(rows.length ? rows : MC.looking() ? [] : [el("p", "", seen.n ? "Nenhum erro se destacou nesta subida." : "Sem luta analisada, não há fraqueza para apontar.")]), ...task,
      button(busy || !tag ? "primary" : "", "Fechar o relatório", close));
  }
  // the analysis of the last fight ends after the climb
  MC.climbSeen = () => { if ($("tab-torre").classList.contains("on") && !saved().run && saved().climb) { const held = $("to-now").contains(document.activeElement); render(); if (held) focus(); } };

  // the deck one begins with, and the contract: what gets worse, and what it pays
  function choices() {
    const d = W.DECKS[start], decks = el("div", "chips"), list = el("div", "terms"), w = W.heat({ clauses: terms }), last = W.tokens(grade, start) < 2, pact = el("details");
    if (last) terms = terms.filter((c) => c !== "ficha");
    decks.setAttribute("role", "group"); decks.setAttribute("aria-label", "Baralho inicial");
    decks.append(...Object.entries(W.DECKS).map(([k, x]) => { const b = button("chip" + (k === start ? " on" : ""), x.name, () => { start = k; render(); $("to-now").querySelector(`[data-deck="${k}"]`).focus(); }); b.dataset.deck = k; b.setAttribute("aria-pressed", k === start); return b; }));
    list.append(...W.CLAUSES.map((c) => {
      const l = el("label", "chk"), i = Object.assign(el("input"), { type: "checkbox", checked: terms.includes(c.id), disabled: c.id === "ficha" && last });
      i.onchange = () => { terms = i.checked ? [...terms, c.id] : terms.filter((x) => x !== c.id); sum.textContent = pays(); title.textContent = head(); };
      l.append(i, ` ${c.name}: ${c.text} `, el("b", "", "+" + c.w)); return l;
    }));
    const pays = () => { const n = W.heat({ clauses: terms }); return n ? `Peso ${n}: cada luta rende ${n * 10}% a mais de placar${n > 1 ? ` e ${many(Math.floor(n / 2), "moeda", "moedas")} por vitória` : ""}.` : "Marque o que você aceita piorar. Quanto mais peso, maior o prêmio."; };
    const head = () => { const n = W.heat({ clauses: terms }); return n ? `Contrato, peso ${n}` : "Contrato de dificuldade"; };
    const sum = Object.assign(el("p", "note", pays()), { role: "status" }), title = el("summary", "", head()), inner = el("div");
    inner.append(sum, list); pact.append(title, inner); pact.open = pactOpen || w > 0; pact.ontoggle = () => { pactOpen = pact.open; };
    return [el("h3", "", "Baralho inicial"), decks, el("p", "note", `${d.name}. ${d.text}`), pact];
  }
  let pactOpen = false;

  function render() {
    const s = saved(), { run } = s, box = $("to-now");
    picker();
    say("");
    ghost();
    const place = run ? run.at || run.t : at() === WEEK ? W.weekRun().at : at();
    $("to-floors").style.setProperty("--tw", `var(--tw-${place})`);
    $("to-floors").replaceChildren(...floors(run));
    $("to-floors").hidden = !$("to-floors").childElementCount;
    camera(run);
    $("to-best").textContent = s.best ? `Andar mais alto: ${s.best}${at() === BOOK ? "" : ` de ${W.FLOORS}`}. Maior placar: ${s.score}.${s.tops ? ` Topo alcançado: ${many(s.tops, "vez", "vezes")}.` : ""}` : "Você ainda não subiu.";
    $("to-quit").hidden = !run;
    if (!run) { $("to-cardbox").hidden = true; return s.climb ? report(box, s.climb) : begin(box); }
    deck(run);
    if (asking && box.childElementCount && (run.offer || run.shop || run.saints)) return;
    asking = null;
    if (run.offer) return chest(run, box);
    if (run.saints) return champions(run, box);
    if (run.shop) return shop(run, box);
    const bot = W.bot(run), rule = W.rule(run), old = W.old(run), vs = el("div", "versus"), you = el("div"), it = el("div");
    const king = el("span", "you"); king.append(MC.piece("k", W.human(run, rule)));
    you.append(king, el("b", "", MC.profile.get().name || "Você"), ...(old ? [] : [el("small", "", `Nível ${run.base}`)]));
    it.append(MC.botFace(bot.id), el("b", "", bot.name), el("small", "", `${old ? "Elo" : "Força"} ${bot.r}`));
    vs.append(you, el("span", "vs", "VS"), it);
    const facts = el("div", "row fact"); facts.append(coins(run.fichas, "ficha", "fichas", "flame"), ...(old ? [] : [el("span", "", many(run.coins, "moeda", "moedas"))]), el("span", "", `Placar ${run.score}`));
    const about = el("p", "", bot.bio + known(bot)), lines = [about];
    if (rule && rule.text) lines.push(el("p", "rule", `${rule.name}. ${rule.text}`));
    if (!old) lines.push(el("p", "", `Meta: ${W.goal(run)} pontos.${rule.clock ? ` Relógio: ${many(rule.clock[0], "minuto", "minutos")}${rule.clock[1] ? ` e ${rule.clock[1]} segundos por lance` : ""}.` : ""}`));
    const aim = W.aim(run), told = W.story(bot.id, MC.profile.get().foes);
    if (aim) lines.push(el("p", "", `Objetivo extra: ${aim.text} Vale uma estrela e 2 moedas.`));
    if (!old && W.heat(run)) lines.push(el("p", "", `Contrato: ${W.CLAUSES.filter((c) => W.signed(run, c.id)).map((c) => c.name.toLowerCase()).join(", ")}.`));
    if (told.length) lines.push(el("p", "story", told[told.length - 1]));
    box.replaceChildren(el("h2", "", bot.boss ? `Andar ${run.floor + 1}, o chefe` : `Andar ${run.floor + 1}`), vs, ...lines, facts, button("primary", "Lutar", () => MC.startTower()));
  }

  // ---------- end of a fight; returns what Magno says about it ----------
  MC.towerEnd = function (res, f, moves, id, alive, star) {
    const t = saved(id), run = t.run, old = W.old(run), bot = W.bot(run), rule = W.rule(run), goal = W.goal(run), out = W.end(run, f, res, moves, alive, star);
    const height = old ? (out.top ? W.FLOORS : Math.min(W.FLOORS - 1, run.floor + (res === 1 ? 1 : 0))) : run.floor + (res === 1 ? 1 : 0), medal = !old && out.top ? W.medal(out.score, run.grade, W.size(run)) : "", rank = (m) => W.MEDALS.findIndex((x) => x[0] === m);
    const before = open(), n = (run.n || 0) + 1;
    if (out.run) out.run = { ...out.run, n };
    if (star) MC.profile.bump("stars");
    save({ run: out.run, ...(out.run || old ? {} : { climb: ended({ ...run, n }, !!out.top, height, out.score) }), best: Math.max(t.best, height), score: Math.max(t.score, out.score), tops: t.tops + (out.top ? 1 : 0),
      grade: Math.max(t.grade || 1, old ? (out.top ? 2 : 1) : run.grade, out.top && !old && id !== WEEK ? Math.min(W.GRADES.length, run.grade + 1) : 1),
      medals: medal && (!t.medals[run.grade] || rank(medal) < rank(t.medals[run.grade])) ? { ...t.medals, [run.grade]: medal } : t.medals || {} }, id);
    if (id === WEEK && !out.run) { const last = saved(id).last, now = { week: t.week || W.week(), at: run.at, score: out.score, floor: height, top: !!out.top, level: run.base }; if (!last || last.week !== now.week || last.score <= now.score) save({ last: now }, id); }
    MC.unlocks();
    const news = out.top && id !== WEEK && open() > before ? ` Abriu mais uma torre: ${W.TOWERS[W.LIST[before]].name}.` : "";
    const back = [!out.run && !old ? "Ver o relatório da subida" : out.top ? "Ver a torre" : "Voltar à torre", () => { MC.goTo("torre"); if (!out.run && !old) $("to-now").scrollIntoView({ block: "start" }); }, "primary"], again = ["Tentar de novo", MC.startTower, "primary"];
    const study = rule && rule.concept ? [["Estudar o tema", () => MC.openConcept(rule.concept)]] : [];
    const told = W.story(bot.id, MC.profile.get().foes), f0 = MC.profile.get().foes[bot.id], fights = f0 ? f0.w + f0.d + f0.l : 0, friend = W.MET.includes(fights) && told.length ? ` ${bot.name} se abriu com você: ${told[told.length - 1]}` : "";
    const earned = (out.coins || []).length ? ` Moedas: ${out.coins.map(([k, n]) => `${n} de ${k}`).join(", ")}.` : "", how = bot.how ? ` Agora você sabe: ${bot.name} ${bot.how}.` : "";
    if (out.top) return { text: `O topo. ${bot.name} caiu, e a subida fecha com ${out.score} pontos${medal ? `: medalha de ${medal.toLowerCase()}` : ""}.${friend}${news}${!old && id !== WEEK && run.grade < W.GRADES.length ? ` O grau ${W.GRADES[run.grade].name} está aberto.` : ""}`, actions: [back] };
    if (res === 1) return old ? { text: `${bot.name} caiu. ${f.points} de jogadas, ${bot.r} do andar${out.speed ? ` e ${out.speed} de rapidez` : ""}: mais ${out.prize} pontos. Suba e escolha uma carta.`, actions: [back] }
      : { text: `${bot.name} caiu. ${f.points} pontos para uma meta de ${goal}: ${out.met ? "o baú vem com três cartas" : "o baú vem com duas cartas"}.${earned}${out.paid ? " Passou de 35 lances, e a Promessa levou uma ficha." : ""}${friend}`, actions: [["Abrir o baú", back[1], "primary"]] };
    if (res === .5) return { text: "Empate. Ninguém desce, ninguém sobe. Outra vez?" + friend, actions: [again, ["Voltar à torre", back[1]]] };
    if (out.run) return { text: `${bot.name} segurou o andar. ${out.saved ? "A Ficha extra pagou por você." : out.run.fichas === 1 ? "Resta uma ficha." : `Restam ${out.run.fichas} fichas.`}${how}${friend}`, actions: [again, ...study, ["Voltar à torre", back[1]]] };
    return { text: `As fichas acabaram no andar ${run.floor + 1}, com ${out.score} pontos.${how} Analise esta partida: foi ela que decidiu a subida.${friend}`, actions: [back, ...study] };
  };

  // ---------- card of the week: drawn here, saved by the player; nothing is sent anywhere ----------
  function share(r) {
    const css = getComputedStyle(document.documentElement), col = (k) => css.getPropertyValue(k).trim(), c = document.createElement("canvas"), x = c.getContext("2d"), t = W.TOWERS[r.at];
    c.width = 1080; c.height = 720;
    x.fillStyle = col("--surface"); x.fillRect(0, 0, 1080, 720);
    x.fillStyle = col("--accent"); x.fillRect(0, 0, 1080, 16); x.fillRect(0, 704, 1080, 16);
    const say = (text, y, size, k, font = "--font-ui") => { x.fillStyle = col(k); x.font = `700 ${size}px ${col(font)}`; x.fillText(text, 64, y, 950); };
    say("Subida da Semana", 116, 64, "--text", "--font-display");
    say(`${t.name}, semana de ${new Date(r.week + "T12:00").toLocaleDateString("pt-BR")}`, 170, 32, "--text-2");
    W.weekRun(r.week).order.concat(5).forEach((n, i) => {
      const b = t.bots[n];
      x.save(); x.translate(64 + i * 162, 214); x.scale(8.5, 8.5);
      x.globalAlpha = i < r.floor ? 1 : .3;
      for (const [k, d] of Object.entries(MC.FACES[b.id])) { x.fillStyle = col({ "#": "--mg-ink", w: "--pc-white" }[k] || `--bt-${b.id}-${k}`); x.fill(new Path2D(d)); }
      x.restore();
    });
    say(`${r.score} pontos`, 468, 96, "--primary", "--font-display");
    say(r.top ? "Topo alcançado" : `${r.floor} de ${W.FLOORS} andares vencidos`, 530, 40, "--text");
    say(`${MC.profile.get().name || "Jogador"}, nível ${r.level}`, 590, 34, "--text");
    say("lthlidol.github.io/magnumchess", 656, 28, "--text-2");
    c.toBlob((b) => MC.saveFile(b, `magnumchess-semana-${r.week}.png`));
  }

  MC.initTower = function () {
    MC.motion.hold($("to-quit"), "Desistir da subida", () => {
      const { run } = saved(), c = run && !W.old(run) && run.n ? ended(run, false, run.floor, run.score) : null;
      save({ run: null, climb: c }); asking = null; $("to-now").replaceChildren(); render(); });
    render();
  };
})(window.MC);

"use strict";
// Campeonato: choose the clock, prepare for it, and play the rounds. The games happen on the Partida screen.
(function (MC) {
  const $ = MC.$, C = MC.cup;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const S = { mode: "normal", mins: 10 };
  const get = () => MC.profile.get(), save = (c) => MC.profile.set("cup", c);
  const nameOf = (id) => (id === C.YOU ? get().name || "Você" : "Máquina " + id.slice(1));
  const rating = () => MC.coach.level(get());
  const points = (n) => String(n).replace(".5", ",5");
  const chip = (box, text, icon, on, go) => {
    const b = el("button", "chip" + (on ? " on" : ""));
    b.append(...(icon ? [MC.icon(icon)] : []), text);
    b.setAttribute("aria-pressed", on);
    b.onclick = () => { go(); MC.sound.fx("step"); render(); box.querySelector(".on").focus(); };
    return b;
  };

  function render() {
    const p = get(), c = p.cup, mode = C.MODES[S.mode], rec = p.pace[S.mode];
    $("ch-modes").replaceChildren(...Object.entries(C.MODES).map(([id, m]) => chip($("ch-modes"), m.name, m.icon, id === S.mode, () => { S.mode = id; S.mins = m.mins[0]; })));
    $("ch-about").textContent = mode.about;
    $("ch-mins").hidden = mode.mins.length < 2;
    $("ch-mins").replaceChildren(...mode.mins.map((n) => chip($("ch-mins"), MC.notes.times(n, "minuto", "minutos"), null, n === S.mins, () => { S.mins = n; })));
    $("ch-tips").replaceChildren(...mode.tips.map((t) => el("li", "", t)));
    const steps = mode.steps.map(([text, go, done]) => ({ text, go, done: !!done(p, rec) }));
    $("ch-ready").textContent = `Preparação ${steps.filter((s) => s.done).length}/${steps.length}`;
    $("ch-steps").replaceChildren(...steps.map((s) => {
      const b = el("button", "item", s.text);
      if (s.done) { b.append(MC.icon("check")); b.setAttribute("aria-label", s.text + ", feito"); }
      b.onclick = () => (s.go ? MC.goTo(s.go) : MC.startPace({ mode: s.text.includes("Blitz") ? "blitz" : S.mode, mins: s.text.includes("Blitz") ? 3 : S.mins }));
      return b;
    }));
    const row = (k, v) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; };
    const record = el("dl", "figures");
    if (rec.n) record.append(row("Partidas", rec.n), row("Vitórias, empates e derrotas", `${rec.w}, ${rec.d} e ${rec.l}`), row("Derrotas no tempo", rec.flag), row("Campeonatos vencidos", rec.cups), row("Melhor colocação", rec.best ? rec.best + "º" : "nenhuma"));
    $("ch-record").replaceChildren(rec.n ? record : el("p", "note", `Nenhuma partida de ${mode.name} ainda. A primeira serve só para sentir o relógio.`));

    const box = $("ch-now"), train = Object.assign(el("button", "", "Treinar uma partida"), { onclick: () => MC.startPace({ mode: S.mode, mins: S.mins }) });
    const fresh = Object.assign(el("button", "primary", "Começar campeonato"), { onclick: () => { save(C.start(S.mode, S.mins, rating())); render(); $("ch-now").querySelector("button").focus(); } });
    $("ch-tablebox").hidden = !c;
    if (!c) {
      box.replaceChildren(el("h2", "", `Campeonato de ${mode.name}`), el("p", "", `Oito jogadores, ${C.ROUNDS} rodadas, ${S.mins} ${S.mins === 1 ? "minuto" : "minutos"} para cada um. Vitória vale 1 ponto, empate vale meio. Partida começada e abandonada conta como derrota.`), fresh, train);
      return;
    }
    const title = `${C.MODES[c.mode].name}, ${c.mins} min`, table = C.table(c);
    if (C.over(c)) {
      const place = C.place(c);
      box.replaceChildren(el("h2", "", place === 1 ? "Campeão" : `${place}º lugar`), el("p", "", `${title}. Você fez ${points(table[place - 1].pts)} de ${C.ROUNDS} pontos.`), Object.assign(fresh, { textContent: `Novo campeonato de ${mode.name}` }), train);
    } else {
      const bot = C.bot(c, C.rival(c)), vs = el("div", "versus"), you = el("div"), it = el("div"), king = el("span", "you"), rook = el("span", "you");
      king.append(MC.piece("k", C.color(c)));
      rook.append(MC.piece("k", C.color(c) === "w" ? "b" : "w"));
      you.append(king, el("b", "", nameOf(C.YOU)), el("small", "", C.color(c) === "w" ? "brancas" : "pretas"));
      it.append(rook, el("b", "", bot.name), el("small", "", "nível " + bot.r));
      vs.append(you, el("span", "vs", "VS"), it);
      const quit = el("button", "danger");
      MC.motion.hold(quit, "Abandonar campeonato", () => { save(null); render(); });
      box.replaceChildren(el("h2", "", `${title}: rodada ${c.round + 1} de ${C.ROUNDS}`), vs,
        Object.assign(el("button", "primary", MC.paceOn() ? "Voltar à partida" : c.live && held() ? "Continuar a rodada" : "Jogar a rodada"), { onclick: () => (MC.paceOn() ? MC.goTo("treino") : MC.startPace({ mode: c.mode, mins: c.mins, cup: true })) }), quit);
    }
    const head = el("thead"), tr = el("tr"), body = el("tbody");
    for (const t of ["Nº", "Jogador", "Pontos"]) { const th = el("th", "", t); th.scope = "col"; tr.append(th); }
    head.append(tr);
    body.append(...table.map((q, i) => { const r = el("tr", q.id === C.YOU ? "me" : ""); r.append(el("td", "", i + 1), el("td", "", nameOf(q.id)), el("td", "", points(q.pts))); return r; }));
    $("ch-table").replaceChildren(head, body);
  }

  // called when a timed game ends; returns what Magno says about it
  MC.paceEnd = function (g, res, clock) {
    const p = get(), rec = { ...p.pace[g.mode] };
    rec.n++;
    rec[res === 1 ? "w" : res === 0 ? "l" : "d"]++;
    if (clock.flagged) rec.flag++;
    let text = C.clockTalk({ ...clock, mins: g.mins, res }), again = ["Outra partida", () => MC.startPace(g), "primary"];
    if (g.cup && p.cup) {
      const c = C.close(p.cup, res), place = C.place(c), over = C.over(c);
      if (over) { rec.cups += place === 1 ? 1 : 0; rec.best = rec.best ? Math.min(rec.best, place) : place; }
      save(c);
      text = (over ? (place === 1 ? "Campeão. Pode comemorar, eu deixo. " : `Fim do campeonato: ${place}º lugar. `) : `Rodada ${c.round} de ${C.ROUNDS} encerrada. Você está em ${place}º. `) + text;
      again = [over ? "Ver a classificação" : "Próxima rodada", () => MC.goTo("campeonato"), "primary"];
      if (over && place === 1) MC.effects.scene("stageEnd", "Campeão", `${C.MODES[c.mode].name}, ${c.mins} min`);
    }
    MC.profile.set("pace." + g.mode, rec);
    return { text, actions: [again] };
  };

  // the round is still kept from an earlier visit: it goes on, with the clock that did not stop
  const held = () => { const g = MC.savedGame(); return !!(g && g.pace && g.pace.cup); };

  MC.initCup = function () {
    const c = get().cup;
    if (c && c.live && !MC.paceOn() && !held()) { // the page was closed, or another game took the board, in the middle of a round
      const said = MC.paceEnd({ mode: c.mode, mins: c.mins, cup: true }, 0, { ms: [], left: 0, flagged: false });
      MC.magno.tell("A partida da rodada ficou pela metade e contou como derrota. " + said.text, { mood: "calmo" });
    }
    if (c && !C.over(c) && !S.seen) { S.mode = c.mode; S.mins = c.mins; }
    S.seen = true;
    render();
  };
})(window.MC);

"use strict";
// Relatório: the finished game move by move, with a badge for each move, both sides side by side and Magno's comment.
(function (MC) {
  const $ = MC.$, L = MC.coach.LABELS;
  const R = { d: null, ply: 0, board: null, game: new Chess(), retry: null };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const secs = (ms) => (ms < 10000 ? (ms / 1000).toFixed(1).replace(".", ",") : Math.round(ms / 1000)) + " s";

  // progress returning false gives up, and the answer is null
  // every position of a game: [{white: centipawns for White, best, alt: second line, line, turn}]
  MC.examine = async function (start, verbose, movetime, progress) {
    const g = new Chess(start), fens = [g.fen()], seen = [];
    for (const m of verbose) { g.move(m); fens.push(g.fen()); }
    for (let i = 0; i < fens.length; i++) {
      if (progress(i, fens.length) === false) return null;
      const turn = fens[i].split(" ")[1];
      let r;
      do { r = await MC.engine.analyze(fens[i], { movetime, multipv: 2 }); if (r.superseded) await new Promise((ok) => setTimeout(ok, 500)); } while (r.superseded); // another screen took the engine
      seen.push({ white: MC.toWhiteCp(r.top, turn), best: r.bestmove, alt: r.lines[1] ? MC.toWhiteCp(r.lines[1], turn) : null, line: r.top, turn });
    }
    return { fens, ev: seen.map((x) => x.white), best: seen.map((x) => x.best), alt: seen.map((x) => x.alt), lines: seen };
  };

  function badge(k) {
    const b = el("span", "badge cl-" + k), g = L[k].glyph;
    b.setAttribute("aria-hidden", "true");
    if (g.length > 2) b.append(MC.icon(g)); else b.textContent = g;
    return b;
  }

  function table() {
    const { sum, names, human } = R.d, t = $("rp-table"), sides = ["w", "b"];
    const row = (name, vals, b) => { const tr = el("tr"), th = el("th"); th.scope = "row"; if (b) th.append(b); th.append(name); tr.append(th, ...vals.map((v) => el("td", "", v))); return tr; };
    const head = el("tr"); head.append(el("th", "", ""), ...sides.map((c) => { const th = el("th", "", names[c] + (c === human ? " (você)" : "")); th.scope = "col"; return th; }));
    const acc = row("Precisão", sides.map((c) => sum.both[c].acc + "%")); acc.className = "acc";
    t.replaceChildren(head, acc, ...Object.keys(L).filter((k) => sides.some((c) => sum.both[c].count[k])).map((k) => row(L[k].name, sides.map((c) => sum.both[c].count[k] || 0), badge(k))));
  }
  // on a small screen his bubble would cover the board, so he writes in the panel
  function say(text, opts) { const w = MC.magno.wide(); $("rp-text").textContent = w ? "" : text; if (w) MC.magno.tell(text, { quiet: true, stay: true, ...opts }); else MC.magno.close(); }

  // how the game went; each move is a place to click
  function graph() {
    const { ev } = R.d, w = 300, h = 80, n = ev.length, x = (i) => (n > 1 ? (i / (n - 1)) * w : 0), y = (e) => h * (1 - MC.winProb(e)), NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg"), make = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); svg.append(e); return e; };
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("class", "evalgraph");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Chance de vitória ao longo da partida: a parte clara é das brancas. Clique para ir ao lance.");
    make("polygon", { points: `0,${h} ` + ev.map((e, i) => `${x(i).toFixed(1)},${y(e).toFixed(1)}`).join(" ") + ` ${w},${h}` });
    make("line", { x1: 0, x2: w, y1: h / 2, y2: h / 2 });
    if (R.turn) make("line", { class: "turn", x1: x(R.turn), x2: x(R.turn), y1: 0, y2: h });
    R.cover = make("rect", { class: "cover", x: 0, y: 0, width: w, height: h, visibility: "hidden" });
    R.cursor = make("line", { class: "cursor", y1: 0, y2: h });
    svg.onclick = (e) => { const r = svg.getBoundingClientRect(); go(Math.round(((e.clientX - r.left) / r.width) * (n - 1))); };
    $("rp-graph").replaceChildren(svg);
    R.x = x;
  }
  // the graph draws itself up to the move that decided the game and stops there; the rest comes at the end. A touch ends it
  function draw(end) {
    const at = R.x(R.turn || R.d.ev.length - 1), done = () => { go(R.turn); end(); };
    if (!MC.motion.on()) return done();
    const { cover, cursor } = R, slide = (x) => `translateX(${x}px)`;
    cover.setAttribute("visibility", "visible");
    const a = cover.animate([{ transform: slide(0), easing: "steps(30)" }, { transform: slide(at), offset: .62 }, { transform: slide(at), offset: .85, easing: "steps(10)" }, { transform: slide(300) }], { duration: 1700, fill: "both" });
    cursor.setAttribute("x1", 0);
    cursor.setAttribute("x2", 0);
    const b = cursor.animate([{ transform: slide(0), easing: "steps(30)" }, { transform: slide(at), offset: .62 }, { transform: slide(at) }], { duration: 1700, fill: "both" });
    MC.effects.show(1700, (left) => { a.cancel(); b.cancel(); cover.setAttribute("visibility", "hidden"); if (!left) done(); });
  }
  function facts() {
    const r = MC.gameReport(R.d.sum.moves), cap = (k) => k[0].toUpperCase() + k.slice(1);
    const rows = Object.entries(r.phases).map(([k, v]) => [cap(k), `${v.bad} ${v.bad === 1 ? "erro" : "erros"} em ${v.n} ${v.n === 1 ? "lance" : "lances"}`]);
    if (r.ms) rows.push(["Tempo médio por lance", secs(r.ms)]);
    if (r.ms && r.bad) rows.push([`Erros jogados em menos de ${MC.FAST / 1000} s`, `${r.fast} de ${r.bad}`]);
    const { left, verbose, human } = R.d;
    if (left && left.i !== null) {
      const m = verbose[left.i];
      rows.push([`${m.color === human ? "Você" : "O adversário"} saiu das aberturas conhecidas`, `lance ${Math.floor(left.i / 2) + 1}, com ${m.san}`]);
      if (left.known.length) rows.push(["Continuações conhecidas ali", left.known.join(", ")]);
    }
    $("rp-facts").replaceChildren(...rows.map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
  }

  // the move that was played and the best one, side by side. Only to look at: a grid of 64 squares
  function mini(m, uci, cls, title) {
    const box = el("figure", "mini " + cls), cap = el("figcaption"), san = MC.sanOf(m.fen, uci);
    cap.append(el("b", "", `${title}: ${san}.`), " " + MC.tellMove(new Chess(m.fen), san));
    box.append(MC.miniBoard(m.fen, { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }, m.color === "b"), cap);
    return box;
  }
  function duo(m) { $("rp-duo").replaceChildren(...(m ? [mini(m, m.uci, "err", m.color === R.d.human ? "Seu lance" : "Jogado"), mini(m, m.best, "ok", "O melhor")] : [])); }

  // what Magno says about one move; human = the colour of the player
  function comment(m, human) {
    const mine = m.color === human, who = mine ? "" : "O adversário jogou ", better = m.best && m.uci !== m.best ? MC.sanOf(m.fen, m.best) : "", t = `${who}${m.san}`;
    switch (m.label) {
      case "brilhante": return `${t}. Entregou material e a posição sustenta. Lance de mestre.`;
      case "otimo": return `${t}. Era o único lance que mantinha a posição.`;
      case "melhor": return `${t}. O melhor da posição.`;
      case "excelente": return `${t}. Quase igual ao melhor.`;
      case "bom": return `${t}. Lance sólido.${better ? ` Eu olharia também ${better}.` : ""}`;
      case "livro": { const o = MC.openingFor(m.after); return `${t}. Lance conhecido${o ? `: ${o.name}` : ""}.`; }
      case "chance": return `${t}. O adversário tinha errado, e a chance passou. ${m.why ? m.why.text : ""}`;
      case "imprecisao": return `${t}. Dá para jogar, mas havia melhor.`;
      default: return `${t}. ${m.why ? m.why.text : ""}`;
    }
  }

  MC.moveComment = comment;
  MC.moveBadge = badge;

  function go(ply) {
    const { start, verbose, lines, sum, fens } = R.d;
    R.ply = Math.max(0, Math.min(verbose.length, ply));
    R.retry = null;
    R.game.load(start);
    verbose.slice(0, R.ply).forEach((m) => R.game.move(m));
    const m = sum.all[R.ply - 1], b = R.board, l = lines[R.ply];
    b.opts.interactive = false;
    b.sel = null;
    b.setLastMove(verbose[R.ply - 1] || null);
    b.setHint(null);
    b.setArrow(null);
    if (m) { const mark = badge(m.label); b.el.querySelector(`[data-sq="${verbose[R.ply - 1].to}"]`).append(mark); MC.effects.stamp(mark, m.label); }
    $("rp-fill").style.setProperty("--adv", MC.winProb(l.white).toFixed(3));
    $("rp-num").textContent = R.game.in_checkmate() ? "#" : MC.evalLabel(l.line, l.turn);
    $("rp-bar").setAttribute("aria-label", "Avaliação: " + $("rp-num").textContent);
    R.cursor.setAttribute("x1", R.x(R.ply));
    R.cursor.setAttribute("x2", R.x(R.ply));
    $("rp-verdict").replaceChildren(...(m ? [badge(m.label), el("b", "", `${m.san}: ${L[m.label].name.toLowerCase()}`)] : [el("b", "", "Posição inicial")]));
    const hasBetter = !!m && !!m.best && m.uci !== m.best, weak = !!m && ["imprecisao", "erro", "capivarada", "chance"].includes(m.label);
    $("rp-show").disabled = !hasBetter;
    duo(hasBetter && weak ? m : null);
    $("rp-try").disabled = !(weak && hasBetter && m.color === R.d.human);
    const c = m && m.why && MC.library.byId[m.why.concept];
    $("rp-study").hidden = !c;
    if (c) { $("rp-study").textContent = "Estudar: " + c.name; $("rp-study").onclick = () => MC.openConcept(c.id); }
    $("rp-prev").disabled = $("rp-first").disabled = !R.ply;
    $("rp-next").disabled = R.ply === verbose.length;
    $("rp-key").disabled = !keys().length;
    MC.sheet($("rp-sheet"), verbose.map((x) => x.san), { start, ply: R.ply, onPick: go, marks: Object.fromEntries(sum.all.map((x, i) => [i, L[x.label].mark]).filter((x) => x[1])) });
    $("rp-text").textContent = "";
    if (m) say(comment(m, R.d.human), { mood: weak ? "pensa" : ["brilhante", "otimo", "melhor"].includes(m.label) ? "feliz" : "calmo" });
    $("rp-status").textContent = "";
    $("rp-dot").className = "dot";
  }
  // the moves that decided the game
  const keys = () => R.d.sum.all.map((m, i) => [m, i + 1]).filter(([m]) => ["brilhante", "otimo", "erro", "capivarada", "chance"].includes(m.label)).map((x) => x[1]);
  function nextKey() { const k = keys(); go(k.find((p) => p > R.ply) || k[0]); }

  // before the engine speaks: where does the player think the game turned?
  function story() {
    const sel = $("rp-when"), own = R.d.sum.all;
    $("rp-panel").classList.add("telling");
    $("rp-tell").hidden = false;
    $("rp-telltext").textContent = "";
    sel.replaceChildren(new Option("Escolha o lance", ""), ...own.map((m, i) => new Option(`${Math.floor(i / 2) + 1}${i % 2 ? "…" : "."} ${m.san}`, i)));
    const done = () => { $("rp-panel").classList.remove("telling"); draw(() => {}); };
    $("rp-skip").onclick = () => { $("rp-tell").hidden = true; done(); };
    $("rp-compare").onclick = () => {
      if (sel.value === "") return MC.fieldError(sel, "Escolha um lance ou pule esta parte.");
      MC.fieldError(sel);
      const i = +sel.value, worst = own.reduce((a, b) => (b.drop > a.drop ? b : a)), near = Math.abs(worst.i - i) <= 2;
      R.ply = worst.i + 1;
      $("rp-telltext").textContent = worst.drop < .1 ? "Para o motor não houve um momento único: a partida foi equilibrada, lance a lance." : `${near ? "Você sentiu a partida bem." : `Você apontou ${own[i].san}.`} Para o motor, virou em ${worst.san}, no lance ${Math.floor(worst.i / 2) + 1}: a chance de quem jogou caiu ${Math.round(100 * worst.drop)} pontos.`;
      $("rp-compare").hidden = $("rp-skip").hidden = true;
      done();
    };
    $("rp-compare").hidden = $("rp-skip").hidden = false;
  }

  function show() {
    const m = R.d.sum.all[R.ply - 1];
    go(R.ply - 1);
    R.board.setArrow(m.best);
    say(`Melhor era ${MC.sanOf(m.fen, m.best)}. Compare com ${m.san}: o que cada um deixa para o adversário?`);
  }
  function retry() {
    const m = R.d.sum.all[R.ply - 1], ply = R.ply;
    go(ply - 1);
    duo(null); // the answer is not on the screen while it is being looked for
    R.retry = { m, ply };
    R.board.opts.interactive = true;
    R.board.flip = m.color === "b";
    R.board.render();
    $("rp-status").textContent = `Ache um lance melhor que ${m.san}.`;
    $("rp-dot").className = "dot busy";
    say("A posição é a de antes do erro. Procure xeques, capturas e ameaças.", { mood: "pensa" });
  }
  function onMove(from, to, promo) {
    const t = R.retry;
    if (!t || t.busy) return false;
    const after = new Chess(R.game.fen()), mv = after.move({ from, to, promotion: promo || "q" });
    if (!mv) return false;
    t.busy = true;
    $("rp-status").textContent = `Conferindo ${mv.san}…`;
    MC.asGood(R.game.fen(), after).catch(() => false).then((good) => {
      if (R.retry !== t) return;
      t.busy = false;
      MC.effects.answer(R.board, good);
      $("rp-dot").className = "dot " + (good ? "ok" : "err");
      $("rp-status").textContent = good ? `${mv.san}. Era isso.` : `${mv.san} ainda não. Tente de novo.`;
      if (!good) return;
      R.retry = null;
      R.game.move(mv);
      R.board.opts.interactive = false;
      R.board.setLastMove(mv);
      R.board.render();
    });
    return false;
  }

  // d: {names {w, b}, human, start, verbose, spent, at, res, flag, from: screen to go back to} and what MC.examine returned
  MC.openReport = async function (d) {
    if (!d.sum) MC.notes.file(d); // already done when Magno looked at the game by himself
    await MC.library.load().catch(() => {}); // names of the concepts
    R.d = d;
    R.fresh = true;
    MC.goTo("relatorio");
  };

  MC.initReport = function () {
    if (!R.d) { MC.goTo("treino"); return; } // the report lives only while the page is open
    if (!R.board) {
      R.board = new MC.Board($("rp-board"), $("rp-arrowLayer"), { getGame: () => R.game, onMove, interactive: false, choosePromo: true });
      $("rp-first").onclick = () => go(0);
      $("rp-prev").onclick = () => go(R.ply - 1);
      $("rp-next").onclick = () => go(R.ply + 1);
      $("rp-key").onclick = nextKey;
      $("rp-show").onclick = show;
      $("rp-try").onclick = retry;
      $("rp-flip").onclick = () => { R.board.toggleFlip(); };
      $("rp-open").onclick = () => MC.openFenInAnalysis(R.game.fen());
      $("rp-again").onclick = () => MC.playFen(R.game.fen(), R.d.human);
      $("rp-keep").onclick = () => MC.keepPosition(R.game.fen());
      $("rp-guide").onclick = () => MC.openGuided(R.d);
      $("rp-back").onclick = () => MC.goTo(R.d.from);
    }
    if (!R.fresh) return go(R.ply);
    R.fresh = false;
    const { sum, redo, human } = R.d;
    R.board.flip = human === "b";
    $("rp-tell").hidden = true;
    $("rp-panel").classList.remove("telling");
    $("rp-redo").hidden = !redo.length;
    $("rp-redo").textContent = redo.length === 1 ? "Refazer o erro" : `Refazer os ${redo.length} erros`;
    $("rp-redo").onclick = () => MC.redoMistakes(redo);
    // where the chance of someone fell the most; 0 = no such move
    const fall = sum.all.reduce((a, b) => (b.drop > a.drop ? b : a), { drop: 0 }), who = fall.i >= 0 && R.d.verbose[fall.i].color === human ? "seu" : "do adversário";
    R.turn = fall.drop >= .1 ? fall.i + 1 : 0;
    $("rp-turn").textContent = R.turn ? `Lance decisivo: ${Math.floor(fall.i / 2) + 1}${fall.i % 2 ? "…" : "."} ${fall.san}, ${who}. A chance de quem jogou caiu ${Math.round(100 * fall.drop)} pontos.` : "Nenhum lance decidiu sozinho: a partida foi equilibrada.";
    table();
    graph();
    facts();
    go(0);
    MC.motion.reveal($("rp-panel"));
    if (sum.all.length >= 20 && R.d.from === "revisao" && !R.d.guided) { story(); MC.magno.close(); return; }
    const worst = Object.entries(sum.tags).sort((a, b) => b[1] - a[1])[0], shine = sum.both[human].count;
    const praise = shine.brilhante ? " Houve lance brilhante." : shine.otimo ? " Houve lance que só um atento acha." : "";
    draw(() => MC.magno.tell((R.d.rule ? `Nesta luta valia a regra "${R.d.rule}"${R.d.extra ? ", e foi ela que decidiu" : ""}. A análise olha só o xadrez comum: leia os erros com esse desconto. ` : "") + (redo.length ? `Precisão de ${sum.acc}%.${praise} O que mais pesou: ${MC.coach.TAGS[worst[0]].toLowerCase()}. Vamos lance a lance?` : `Precisão de ${sum.acc}% e nenhum erro grave.${praise} Suba o adversário na próxima.`),
      { mood: redo.length ? "calmo" : "feliz", actions: [[keys().length ? "Ir aos momentos decisivos" : "Ver do começo", () => go(keys()[0] || 1), "primary"]] }));
  };
})(window.MC);

"use strict";
// Revisão guiada (#guiada): the analysed game plays by itself, stops where it matters, Magno says why, and the player finds the better move.
// The numbers, the badges and the comments are the ones of the Relatório.
(function (MC) {
  const $ = MC.$, L = MC.coach.LABELS;
  const GOOD = ["brilhante", "otimo"], SLIP = ["imprecisao"], BAD = ["erro", "capivarada", "chance"], MOST = 12, PACE = 1000, BOOK = 550; // ms for each move, and for the known ones
  // d: as in MC.openReport; ply = half-moves on the board; stops = where it waits; fix = the position being played again; done: ply -> found it alone
  const G = { d: null, ply: 0, stops: [], on: false, timer: 0, fix: null, done: {}, board: null, game: new Chess() };

  MC.guided = {
    // plies where the game stops: the player's own moves. In a long game the small slips give way first
    stops(all, human) {
      const own = all.map((m, i) => ({ m, ply: i + 1 })).filter(({ m }) => m.color === human);
      const must = own.filter(({ m }) => BAD.includes(m.label)), more = own.filter(({ m }) => GOOD.includes(m.label) || SLIP.includes(m.label)).sort((a, b) => GOOD.includes(b.m.label) - GOOD.includes(a.m.label) || b.m.drop - a.m.drop);
      return [...must.sort((a, b) => b.m.drop - a.m.drop), ...more].slice(0, MOST).map((x) => x.ply).sort((a, b) => a - b);
    },
    // -2 to 2, and its name, from the chance of the player
    edge(p) { const n = p >= .8 ? 2 : p >= .6 ? 1 : p > .4 ? 0 : p > .2 ? -1 : -2; return [n, { 2: "Grande vantagem", 1: "Vantagem", 0: "Posição equilibrada", "-1": "Desvantagem", "-2": "Grande desvantagem" }[n]]; },
  };

  const move = () => G.d.sum.all[G.ply - 1];
  const weak = (m) => !!m && m.color === G.d.human && [...BAD, ...SLIP].includes(m.label) && !!m.best && m.uci !== m.best;
  const say = (text, mood, quiet = true) => { const wide = MC.magno.wide(); $("gu-text").textContent = wide ? "" : text; if (wide) MC.magno.tell(text, { quiet, stay: true, mood }); };
  function foot(cls, title, why = "") {
    $("gu-foot").className = "foot " + cls;
    $("gu-verdict").replaceChildren(...title);
    $("gu-why").textContent = why;
  }
  // the button in the middle is always the next thing to do
  function main(label, go) { const b = $("gu-go"); b.hidden = !label; if (label) { b.textContent = label; b.onclick = go; } }
  function stop() { clearTimeout(G.timer); G.on = false; }

  // the position after `ply` half-moves
  function show(ply) {
    const { start, verbose, lines, sum, human } = G.d, b = G.board;
    G.ply = Math.max(0, Math.min(verbose.length, ply));
    G.fix = null;
    G.game.load(start);
    verbose.slice(0, G.ply).forEach((m) => G.game.move(m));
    b.opts.interactive = false;
    b.sel = null;
    b.setLastMove(verbose[G.ply - 1] || null);
    b.setHint(null);
    b.setArrow(null);
    b.svg.classList.remove("threat");
    const white = MC.winProb(lines[G.ply].white), [n, name] = MC.guided.edge(human === "w" ? white : 1 - white), arrows = Array.from({ length: Math.abs(n) }, () => document.createElement("i"));
    $("gu-edge").className = "edge " + (n > 0 ? "up" : n < 0 ? "down" : "");
    $("gu-edge").replaceChildren(...arrows, name);
    $("gu-prog").style.setProperty("--v", (100 * G.ply) / verbose.length);
    $("gu-count").textContent = `Lance ${Math.ceil(G.ply / 2)} de ${Math.ceil(verbose.length / 2)}`;
    $("gu-prev").disabled = !G.ply;
    $("gu-next").disabled = false;
    $("gu-hint").hidden = true;
    foot("", [G.ply ? sum.all[G.ply - 1].san : "Posição inicial"]);
  }
  function tint(m, cls) { [m.from, m.to].forEach((sq) => G.board.el.querySelector(`[data-sq="${sq}"]`).classList.add("mv-" + cls)); }

  // what a move that matters was worth
  function judge() {
    const m = move(), bad = weak(m) || (m.color === G.d.human && BAD.includes(m.label)), cls = SLIP.includes(m.label) ? "warn" : bad ? "err" : "ok", mv = G.d.verbose[G.ply - 1];
    tint(mv, cls);
    const mark = MC.moveBadge(m.label);
    G.board.el.querySelector(`[data-sq="${mv.to}"]`).append(mark);
    MC.effects.stamp(mark, m.label);
    if (BAD.includes(m.label) && m.label !== "chance" && G.d.best[G.ply]) { G.board.setArrow(G.d.best[G.ply]); G.board.svg.classList.add("threat"); } // the answer that punishes it
    const lost = Math.round(100 * m.drop);
    foot(cls, [MC.moveBadge(m.label), `${m.san}: ${L[m.label].name.toLowerCase()}`], bad && lost >= 1 ? `Sua chance de vencer caiu ${lost} ${lost === 1 ? "ponto" : "pontos"}.` : "");
    say(MC.moveComment(m, G.d.human), bad ? "pensa" : "feliz", false);
    MC.sound.fx(bad ? "wrong" : "right");
    if (weak(m) && G.done[G.ply] === undefined) main("Corrigir o lance", correct); else main("Continuar", play);
  }

  // ---------- by itself ----------
  function play() {
    stop();
    if (G.ply >= G.d.verbose.length) return end();
    G.on = true;
    main("Pausar", pause);
    step();
  }
  function step() {
    if (!G.on) return;
    if (G.ply >= G.d.verbose.length) return end();
    show(G.ply + 1);
    if (G.stops.includes(G.ply)) { stop(); return judge(); }
    G.timer = setTimeout(step, move().label === "livro" ? BOOK : PACE);
  }
  function pause() { stop(); main("Continuar", play); }
  function jump(ply) {
    stop();
    if (ply > G.d.verbose.length) return end();
    show(ply);
    if (G.stops.includes(G.ply)) judge(); else main(G.ply ? "Continuar" : "Começar", play);
  }

  // ---------- the player looks for a better move ----------
  function correct() {
    const m = move(), ply = G.ply;
    show(ply - 1);
    G.fix = { m, ply, help: 0, busy: false };
    G.board.opts.interactive = true;
    G.board.render();
    $("gu-hint").hidden = false;
    main("");
    foot("", ["Sua vez"], `Ache um lance melhor que ${m.san}.`);
    say(m.label === "chance" ? "Ele tinha acabado de errar. O que dava para ganhar aqui?" : "Voltei para antes do erro. Procure xeques, capturas e ameaças.", "pensa");
  }
  function hint() {
    const f = G.fix;
    if (!f || f.busy) return;
    f.help++;
    if (f.help === 1) { G.board.setHint(f.m.best.slice(0, 2)); say("Olhe para a peça marcada.", "pensa"); return; }
    G.board.setHint(null);
    G.board.setArrow(f.m.best);
    say(`O lance é ${MC.sanOf(f.m.fen, f.m.best)}. Jogue para continuar.`);
  }
  function onMove(from, to, promo) {
    const f = G.fix;
    if (!f || f.busy) return false;
    const after = new Chess(G.game.fen()), mv = after.move({ from, to, promotion: promo || "q" });
    if (!mv) return false;
    f.busy = true;
    foot("", [`Conferindo ${mv.san}…`]);
    const known = mv.from + mv.to + (mv.promotion || "") === f.m.best;
    (known ? Promise.resolve(true) : MC.asGood(G.game.fen(), after).catch(() => false)).then((good) => {
      if (G.fix !== f) return; // left meanwhile
      f.busy = false;
      MC.effects.answer(G.board, good);
      if (!good) { f.missed = true; foot("err", [`${mv.san} ainda não`], "Tente outro, ou peça uma dica."); say("O que ele responde a esse lance?", "estranha"); return; }
      G.fix = null;
      G.done[f.ply] = f.help < 2;
      G.game.move(mv);
      G.board.opts.interactive = false;
      G.board.setHint(null);
      G.board.setArrow(null);
      G.board.setLastMove(mv);
      G.board.render();
      tint(mv, "ok");
      $("gu-hint").hidden = true;
      foot("ok", [MC.icon("check"), `${mv.san}: era isso`], "Agora a partida segue como foi.");
      say(`Isso. ${MC.tellMove(new Chess(f.m.fen), mv.san)}`, "feliz");
      main("Continuar", () => { show(f.ply); play(); });
      $("gu-go").focus({ preventScroll: true });
    });
    return false;
  }

  function end() {
    stop();
    const { sum, human, redo, res } = G.d, all = G.stops.filter((p) => weak(sum.all[p - 1])), got = all.filter((p) => G.done[p]).length;
    G.ply = G.d.verbose.length;
    $("gu-work").hidden = true;
    $("gu-end").hidden = false;
    $("gu-count").textContent = "";
    $("gu-prog").style.setProperty("--v", 100);
    $("gu-acc").textContent = sum.both[human].acc + "%";
    $("gu-got").textContent = all.length ? `${got} de ${all.length}` : "Nenhum erro";
    $("gu-redo").hidden = !redo.length;
    MC.effects.scene("done", "Revisão concluída", `Precisão de ${sum.both[human].acc}%`);
    say(!all.length ? "Partida limpa. Suba o adversário na próxima." : got === all.length ? "Você achou a saída em todos os erros. Na próxima partida, faça essas perguntas antes do lance." : res === 0 ? "Perder ensina quando a gente volta para olhar. Você voltou." : "Os erros ficaram guardados. Eles voltam nos puzzles, para firmar.", "feliz");
    $("gu-report").focus({ preventScroll: true });
  }

  function report() { stop(); G.d.guided = G.ply > 0; MC.openReport(G.d); } // at the first position, the Relatório still asks for the player's own version

  MC.openGuided = async function (d) {
    if (!d.sum) MC.notes.file(d);
    await MC.library.load().catch(() => {}); // names of the concepts
    Object.assign(G, { d, ply: 0, done: {}, stops: MC.guided.stops(d.sum.all, d.human) });
    MC.goTo("guiada");
  };
  MC.leaveGuided = stop;

  MC.initGuided = function () {
    if (!G.d) { MC.goTo("revisao"); return; } // the game lives only while the page is open
    if (!G.board) {
      G.board = new MC.Board($("gu-board"), $("gu-arrowLayer"), { getGame: () => G.game, onMove, interactive: false, choosePromo: true });
      $("gu-prev").onclick = () => jump(G.fix ? G.fix.ply : G.ply - 1);
      $("gu-next").onclick = () => jump(G.fix ? G.fix.ply + 1 : G.ply + 1);
      $("gu-hint").onclick = hint;
      $("gu-close").onclick = $("gu-report").onclick = report;
      $("gu-again").onclick = () => { $("gu-end").hidden = true; $("gu-work").hidden = false; begin(); };
      $("gu-redo").onclick = () => MC.redoMistakes(G.d.redo);
      addEventListener("keydown", (e) => {
        if (!$("tab-guiada").classList.contains("on") || $("gu-work").hidden || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
        // defaultPrevented: the arrow was already used to walk on the board
        if (e.key === "ArrowRight") $("gu-next").click(); else if (e.key === "ArrowLeft" && !$("gu-prev").disabled) $("gu-prev").click();
      });
    }
    G.board.flip = G.d.human === "b";
    $("gu-end").hidden = true;
    $("gu-work").hidden = false;
    begin();
  };
  function begin() {
    const { sum, names, human, verbose } = G.d, dots = $("gu-dots"), n = G.stops.length;
    G.done = {};
    dots.replaceChildren(...G.stops.map((p) => { const s = document.createElement("span"), m = sum.all[p - 1]; s.className = "cl-" + m.label; s.style.left = (100 * p) / verbose.length + "%"; return s; }));
    jump(0);
    say(`${names[human]}, vamos rever a partida. ${n ? `Eu paro em ${n} ${n === 1 ? "momento que merece" : "momentos que merecem"} conversa.` : "Não achei nenhum lance que peça conversa: foi uma partida limpa."}`, "calmo", false);
  }
})(window.MC);

"use strict";
// Position Laboratory: place/remove pieces freely, build a FEN, send to Analysis.
// Uses its own grid (positions may be illegal, so no chess.js until export).
(function (MC) {
  const $ = MC.$;
  const START = { // file->rank glyphs via placement
    placement: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR",
  };
  const L = { grid: {}, side: "w", sel: null }; // grid: "e4" -> "P" (FEN char) ; sel: FEN char or "x"

  function placementToGrid(placement) {
    const g = {};
    const rows = placement.split("/");
    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (/\d/.test(ch)) f += +ch;
        else { g[MC.FILES[f] + (8 - r)] = ch; f++; }
      }
    }
    return g;
  }
  function gridToPlacement() {
    const rows = [];
    for (let r = 8; r >= 1; r--) {
      let row = "", empty = 0;
      for (let f = 0; f < 8; f++) {
        const c = L.grid[MC.FILES[f] + r];
        if (c) { if (empty) { row += empty; empty = 0; } row += c; }
        else empty++;
      }
      if (empty) row += empty;
      rows.push(row);
    }
    return rows.join("/");
  }
  function fen() {
    const placement = gridToPlacement();
    return `${placement} ${L.side} ${MC.placementCastling(placement)} - 0 1`;
  }

  function render() {
    const el = $("lab-board");
    const hadFocus = el.contains(document.activeElement);
    el.innerHTML = "";
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const sq = MC.FILES[c] + (8 - r);
        const d = document.createElement("div");
        d.className = "sq " + ((r + c) % 2 === 0 ? "l" : "d");
        d.dataset.sq = sq;
        const ch = L.grid[sq];
        d.setAttribute("aria-label", MC.squareLabel(sq, ch && { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? "w" : "b" }));
        if (ch) d.appendChild(MC.piece(ch.toLowerCase(), ch === ch.toUpperCase() ? "w" : "b"));
        if (ch) d.classList.add("mine");
        if (L.board.grab && L.board.grab.sq === sq && L.board.grab.ghost) d.classList.add("lifted");
        d.onclick = () => {
          if (L.board.skip) return; // it was the end of a drag
          if (L.sel === "x" || !L.sel) delete L.grid[sq];
          else L.grid[sq] = L.sel;
          render();
        };
        el.appendChild(d);
      }
    MC.gridRestore(el, hadFocus);
    $("lab-fen").value = fen();
  }

  function buildPalette() {
    const pal = $("lab-palette");
    pal.innerHTML = "";
    const chars = ["K", "Q", "R", "B", "N", "P", "k", "q", "r", "b", "n", "p", "x"];
    chars.forEach((ch) => {
      const b = document.createElement("button");
      b.className = "pal";
      b.setAttribute("aria-pressed", "false");
      if (ch !== "x") b.setAttribute("aria-label", MC.squareLabel("", { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? "w" : "b" }).slice(2));
      if (ch === "x") { b.classList.add("erase"); b.append(MC.icon("erase"), "Apagar peça"); }
      else b.append(MC.piece(ch.toLowerCase(), ch === ch.toUpperCase() ? "w" : "b"));
      b.onclick = () => {
        L.sel = ch;
        [...pal.children].forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
      };
      pal.appendChild(b);
    });
  }

  MC.initLab = function () {
    if (MC._labInit) return;
    MC._labInit = true;
    L.grid = placementToGrid(START.placement);
    buildPalette();
    // only the dragging of the board is used here: any piece goes to any square
    L.board = new MC.Board($("lab-board"), null, { getGame: () => ({ get: (sq) => ({ type: L.grid[sq].toLowerCase(), color: L.grid[sq] < "a" ? "w" : "b" }) }) });
    Object.assign(L.board, {
      render, movable: (sq) => !!L.grid[sq],
      onClick(sq) {
        if (this.sel) { L.grid[sq] = L.grid[this.sel]; delete L.grid[this.sel]; this.sel = null; } else this.sel = sq;
        render();
      },
    });
    $("lab-side").onclick = () => {
      L.side = L.side === "w" ? "b" : "w";
      $("lab-side").textContent = "Jogam: " + (L.side === "w" ? "brancas" : "pretas");
      $("lab-fen").value = fen();
    };
    $("lab-clear").onclick = () => { L.grid = {}; render(); };
    $("lab-start").onclick = () => { L.grid = placementToGrid(START.placement); L.side = "w"; $("lab-side").textContent = "Jogam: brancas"; render(); };
    $("lab-open").onclick = () => {
      const f = fen();
      try {
        const t = new Chess();
        if (!t.load(f)) throw new Error("ilegal");
        MC.openFenInAnalysis(f);
      } catch (e) {
        $("lab-status").textContent = "Posição impossível. Confira: um rei de cada cor e nenhum peão na primeira ou na última fileira.";
      }
    };
    $("lab-keep").onclick = () => { const f = fen(); if (new Chess().load(f)) MC.keepPosition(f); else $("lab-status").textContent = "Só dá para guardar uma posição possível."; };

    // experiment: the marked position, one change, a guess, and the engine's word on both
    const about = $("lab-about"), out = $("lab-result");
    $("lab-mark").onclick = () => {
      const bad = MC.compose.legal(fen());
      out.textContent = bad;
      if (bad) return;
      L.from = fen();
      $("lab-guess").hidden = false;
      about.textContent = "Ponto de partida marcado. Mude um detalhe no tabuleiro e escolha o que você acha que acontece.";
    };
    $("lab-guess").querySelectorAll("button").forEach((b) => (b.onclick = async () => {
      const now = fen(), bad = now === L.from ? "Mude alguma coisa no tabuleiro primeiro." : MC.compose.legal(now);
      if (bad) { out.textContent = bad; return; }
      out.textContent = "Medindo as duas posições…";
      const from = L.from, val = async (f) => { const r = await MC.engine.analyze(f, { movetime: 700 }); return r.superseded || !r.top ? null : MC.toWhiteCp(r.top, f.split(" ")[1]); };
      const a = await val(from), z = a === null ? null : await val(now);
      if (z === null) { out.textContent = "O motor foi usado por outra tela. Tente de novo."; return; }
      const d = MC.winProb(z) - MC.winProb(a), real = Math.abs(d) < .08 ? 0 : Math.sign(d), pct = (x) => Math.round(100 * MC.winProb(x));
      out.textContent = `${real === +b.dataset.g ? "Você previu." : "Surpresa."} A chance das brancas foi de ${pct(a)}% para ${pct(z)}%. ${real ? `A mudança ajudou as ${real > 0 ? "brancas" : "pretas"}.` : "A mudança pesou pouco."}`;
    }));
    $("lab-test").onclick = () => {
      const f = fen(), v = $("lab-verdict"), bad = f.split(" ")[1] === "b" ? "Em um problema, as brancas jogam primeiro." : MC.compose.legal(f);
      v.textContent = bad || "Procurando soluções…";
      if (!bad) setTimeout(() => { const r = MC.compose.solve(f); v.textContent = MC.compose.verdict(r); if (r.keys.length === 1) v.append(" ", Object.assign(document.createElement("button"), { className: "chip", textContent: "Guardar no caderno", onclick: () => MC.keepPosition(f) })); }, 60); // lets the message appear before the search
    };
    render();
  };
})(window.MC);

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

"use strict";
// Inteligência: blindfold visualisation, calculation on a frozen board, diagnostic.
(function (MC) {
  const $ = MC.$;
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const setStatus = (pre, t, cls) => { $(pre + "-status").textContent = t; $(pre + "-dot").className = "dot" + (cls ? " " + cls : ""); };
  // "3. Nf3 Nc6 4. Bb5" starting from the side to move in `fen`
  function moveText(fen, sans) {
    const f = fen.split(" ");
    let n = +f[5], white = f[1] === "w";
    return sans.map((s, i) => {
      const t = white ? `${n}. ${s}` : (i === 0 ? `${n}… ${s}` : s);
      if (!white) n++;
      white = !white;
      return t;
    }).join(" ");
  }
  MC.moveText = moveText;

  // ---------- Visualização ----------
  // "Nbd2" and "Nd2" are the same idea: compare piece + target (pawns keep their file)
  const moveKey = (m) => (m.piece === "p" ? m.from[0] : m.piece) + m.to;
  const label = (m) => m.san.replace(/[+#]/, "");

  function randomPath(tree) {
    const path = [];
    for (let node = tree; Object.keys(node).length;) { const m = pick(Object.keys(node)); path.push(m); node = node[m]; }
    return path;
  }
  const movesAlong = (path, side) => {
    const g = new Chess(), out = [];
    path.forEach((san) => { if (g.turn() === side) out.push(...g.moves({ verbose: true })); g.move(san); });
    return out;
  };

  // Question from a real opening line: position, `n` unseen plies, then four moves of
  // which one is legal. It was impossible at the start; the wrong ones were legal earlier.
  MC.makeVision = function (tree, n) {
    for (;;) {
      const path = randomPath(tree);
      if (path.length < n + 2) continue;
      const start = 2 + ((Math.random() * (path.length - n - 1)) | 0);
      const g = new Chess();
      path.slice(0, start).forEach((m) => g.move(m));
      const fen = g.fen(), sans = path.slice(start, start + n);
      sans.forEach((m) => g.move(m));

      const legal = g.moves({ verbose: true }), now = new Set(legal.map(moveKey));
      // what this side could already do when it last had the move on the visible board
      const base = new Chess();
      path.slice(0, n % 2 ? start - 1 : start).forEach((m) => base.move(m));
      const before = new Set(base.moves({ verbose: true }).map(moveKey));
      const fresh = legal.filter((m) => !before.has(moveKey(m)));
      if (!fresh.length) continue;
      const answer = label(pick(fresh));

      const stale = [...shuffle(movesAlong(path.slice(0, start + n), g.turn())), ...shuffle(movesAlong(randomPath(tree), g.turn()))];
      const wrong = [...new Set(stale.filter((m) => !now.has(moveKey(m))).map(label))].slice(0, 3);
      if (wrong.length < 3) continue;
      return { fen, sans, answer, options: shuffle([answer, ...wrong]), final: g.fen() };
    }
  };

  const V = { board: null, game: new Chess(), q: null };

  async function newVision() {
    let tree;
    try { tree = await MC.loadTree(); } catch (e) { setStatus("vi", "Não foi possível carregar as posições.", "err"); return; }
    const q = (V.q = MC.makeVision(tree, +$("vi-n").value));
    V.game.load(q.fen);
    V.board.setLastMove(null);
    V.board.render();
    $("vi-moves").textContent = moveText(q.fen, q.sans);
    $("vi-ask").textContent = `Depois desses lances, qual destes as ${new Chess(q.final).turn() === "w" ? "brancas" : "pretas"} podem jogar?`;
    const box = $("vi-options");
    box.innerHTML = "";
    q.options.forEach((o) => {
      const b = document.createElement("button");
      b.className = "item";
      b.textContent = o;
      b.onclick = () => answerVision(o);
      box.appendChild(b);
    });
    $("vi-new").classList.remove("primary");
    MC.magno.card($("vi-magno"), [{ h: "Por onde começar", p: ["Não guarde o tabuleiro inteiro. Para cada lance, diga só duas coisas: que casa ficou vazia e que casa foi ocupada.", "No fim, volte às opções e descarte as que usam uma peça que saiu do lugar ou um caminho que fechou."] }], "pensa");
    setStatus("vi", "Imagine os lances. O tabuleiro não vai se mexer.", "busy");
  }

  function answerVision(o) {
    const q = V.q, ok = o === q.answer;
    [...$("vi-options").children].forEach((b) => { b.disabled = true; const right = b.textContent === q.answer; if (right) b.classList.add("on"); if (right || b.textContent === o) b.append(MC.icon(right ? "check" : "close")); });
    V.game.load(q.final);
    const mv = new Chess(q.final).move(q.answer);
    V.board.render();
    V.board.setArrow(mv.from + mv.to);
    MC.effects.answer(V.board, ok);
    if (ok) MC.profile.bump("visSolved");
    // every question is new, so the time is its id; 1, 2, 3-4, 6 and 8 moves are levels 1 to 5
    MC.profile.evidence({ id: "vis:" + Date.now(), ok, by: "vis", d: { 1: 1, 2: 2, 3: 3, 4: 3, 6: 4, 8: 5 }[q.sans.length], t: ["visao"] });
    $("vi-new").classList.add("primary");
    const g = new Chess(q.fen), told = q.sans.map((s) => { const b = new Chess(g.fen()); g.move(s); return `${s}: ${MC.tellMove(b, s)}`; });
    MC.magno.card($("vi-magno"), [{ h: "O que mudou no tabuleiro", ol: told },
      { h: `Por que ${q.answer}`, p: [`${MC.tellMove(new Chess(q.final), q.answer)} O caminho está livre na posição final.`] },
      ...(ok ? [] : [{ h: `Por que não ${o}`, p: [`Na posição final nenhuma peça da vez consegue fazer ${o}. Procure no tabuleiro a peça que o faria: ou ela saiu de lá, ou algo fechou o caminho.`] }]),
      { h: "Na sua partida", p: ["Antes de calcular longe, faça isto com dois lances: casa que esvazia, casa que enche. Quando os dois saírem sem esforço, passe a três."] }], ok ? "feliz" : "calmo");
    setStatus("vi", ok ? "Certo! Esta é a posição final." : `O lance possível era ${q.answer}. Esta é a posição final.`, ok ? "ok" : "err");
  }

  MC.initVision = function () {
    if (V.board) return;
    V.board = new MC.Board($("vi-board"), $("vi-arrowLayer"), { getGame: () => V.game, interactive: false });
    $("vi-new").onclick = () => { V.board.setArrow(null); newVision(); };
    $("vi-n").onchange = $("vi-new").onclick;
    newVision();
  };

  // ---------- Cálculo ----------
  const C = { board: null, shown: new Chess(), game: new Chess(), p: null, idx: 0, sans: [], over: true };

  async function newCalc() {
    const pool = (await MC.puzzlesReady).filter((p) => p.solution.length >= 3);
    if (!pool.length) { setStatus("ca", "Não foi possível carregar os exercícios.", "err"); return; }
    C.p = pick(MC.nearMe(pool));
    C.shown.load(C.p.fen);
    C.game.load(C.p.fen);
    C.idx = 0; C.sans = []; C.over = false;
    C.board.sel = null;
    C.board.flip = C.game.turn() === "b";
    C.board.setLastMove(null);
    C.board.render();
    $("ca-line").textContent = "";
    $("ca-empty").hidden = false;
    $("ca-new").classList.remove("primary");
    MC.magno.card($("ca-magno"), MC.explain.before(MC.explain.asExercise(C.p)), "pensa");
    setStatus("ca", `${C.game.turn() === "w" ? "Brancas" : "Pretas"} jogam. São ${(C.p.solution.length + 1) / 2} lances seus.`, "busy");
  }

  function showLine() { $("ca-line").textContent = moveText(C.p.fen, C.sans); $("ca-empty").hidden = true; }

  function onCalcSquare(sq) {
    if (C.over) return;
    const from = C.board.sel;
    C.board.sel = from ? null : sq;
    C.board.render();
    if (!from || from === sq) return;
    const r = MC.stepLine(C.game, C.p.solution, C.idx, from, sq);
    if (!r) { setStatus("ca", `${from}–${sq} é ilegal na posição imaginada.`, "err"); return; }
    if (!r.ok) return endCalc(false, `${r.sans[0]} não resolve.`, { missed: r.sans[0], fen: C.game.fen(), want: MC.sanOf(C.game.fen(), C.p.solution[C.idx]) });
    C.idx = r.idx;
    C.sans.push(...r.sans);
    showLine();
    if (r.done) return endCalc(true, "Linha completa!");
    MC.sound.fx("step");
    setStatus("ca", "Certo. O adversário respondeu; continue de cabeça.", "busy");
  }

  function endCalc(ok, msg, slip) {
    C.over = true;
    MC.effects.answer(C.board, ok);
    if (!MC.srs.state(C.p.id)) MC.profile.rate(C.p.themes, C.p.rating, ok);
    MC.srs.record(C.p.id, ok);
    MC.profile.evidence({ id: C.p.id, ok, by: "calc", d: MC.ratingLevel(C.p.rating), t: ["calculo", ...C.p.themes] });
    if (ok) MC.profile.bump("calcSolved");
    else {
      for (; C.idx < C.p.solution.length; C.idx++) {
        const u = C.p.solution[C.idx];
        C.sans.push(C.game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" }).san);
      }
    }
    showLine();
    C.shown.load(C.game.fen());
    C.board.render();
    $("ca-new").classList.add("primary");
    MC.magno.card($("ca-magno"), MC.explain.puzzle(C.p, { ...slip, played: C.sans }), ok ? "feliz" : "calmo");
    setStatus("ca", msg + (ok ? "" : " Veja a linha completa."), ok ? "ok" : "err");
  }

  MC.initCalc = function () {
    if (C.board) return;
    C.board = new MC.Board($("ca-board"), null, { getGame: () => C.shown, interactive: false, onSquare: onCalcSquare });
    C.board.render();
    $("ca-new").onclick = newCalc;
    $("ca-solve").onclick = () => { if (!C.over) endCalc(false, "Sem problema."); };
    newCalc();
  };

  // ---------- Diagnóstico ----------
  // One block for each development level. Every answer is saved, so the test can stop and go on another day.
  const D = { board: null, ex: null, x: null, puzzles: [], block: 0 };
  const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text || ""; return e; };
  const answers = () => { const d = MC.profile.get().diag; return d && d.answers ? d.answers : []; };
  const nextBlock = () => [1, 2, 3, 4].find((b) => MC.skills.question(answers(), b, D.puzzles)) || 0;

  function ask() {
    const S = MC.skills, x = S.question(answers(), D.block, D.puzzles);
    if (!x) { endBlock(); return; }
    D.x = x.puzzle ? MC.library.fromPuzzle(x.puzzle, MC.library.taskOf(x.puzzle)) : x;
    D.ex.load(D.x);
    $("di-skip").disabled = false;
    const t = S.tally(answers()), comps = S.list.filter((c) => c.level === D.block && S.measurable(c));
    const done = comps.reduce((n, c) => n + Math.min(S.MIN, t[c.id] ? t[c.id].n : 0), 0);
    $("di-meta").textContent = `Bloco ${D.block} de 4, ${S.levels[D.block - 1].title.toLowerCase()}: ${Math.round((100 * done) / (comps.length * S.MIN))}% feito.`;
  }

  // no feedback per question: it is a test, and answers would teach the next ones
  function answered(ok, ms) {
    const x = D.x, p = x.puzzle, d = MC.profile.get().diag;
    const e = p ? { id: p.id, ok, by: "diag", d: MC.ratingLevel(p.rating), t: p.themes } : { id: x.id, ok, by: "lib" };
    MC.profile.set("diag", { ...d, answers: [...d.answers, { at: Date.now(), ...e }] });
    if (p) { MC.profile.rate(p.themes, p.rating, ok); MC.profile.evidence(e); } else MC.library.record(x, ok, ms); // a miss comes back in the review
    ask();
  }

  function startBlock() {
    const d = MC.profile.get().diag;
    if (!d || !d.answers || d.end) MC.profile.set("diag", { at: Date.now(), end: 0, answers: [] });
    D.block = nextBlock();
    $("di-start").hidden = true;
    $("di-skip").hidden = false;
    $("di-result").replaceChildren();
    ask();
    MC.effects.scene("stage", `Bloco ${D.block} de 4`, MC.skills.levels[D.block - 1].title);
  }

  function endBlock() {
    MC.effects.scene("stageEnd", "Bloco concluído", `${D.block} de 4`);
    D.block = 0;
    D.x = null;
    if (!nextBlock()) MC.profile.set("diag", { ...MC.profile.get().diag, end: Date.now() });
    renderDiag();
    scrollTo(0, 0);
  }

  function renderDiag() {
    const S = MC.skills, d = MC.profile.get().diag, box = $("di-result"), next = nextBlock(), open = d && d.answers && !d.end;
    D.board.opts.interactive = false;
    D.board.opts.onSquare = null;
    $("di-opts").replaceChildren();
    $("di-skip").hidden = true;
    $("di-start").hidden = false;
    $("di-start").textContent = !open ? (d && d.end ? "Fazer de novo" : "Começar") : answers().length ? `Continuar: bloco ${next} de 4` : "Começar";
    $("di-ask").textContent = d && d.end ? `Diagnóstico concluído em ${new Date(d.end).toLocaleDateString("pt-BR")}.` : open && answers().length ? `${MC.notes.times(answers().length, "resposta salva", "respostas salvas")}. Continue agora ou outro dia.` : "Cerca de 40 perguntas em 4 blocos. A dificuldade se ajusta às suas respostas, e você pode parar e continuar depois.";
    $("di-meta").textContent = "";
    setStatus("di", "", "");
    box.replaceChildren();
    if (!d || !d.answers || !d.answers.length) return;

    const t = S.tally(d.answers), rank = S.ranking().filter((r) => t[r.c.id]);
    box.append(el("h2", "", d.end ? "Seu perfil" : "Resultado até aqui"));
    if (d.end) {
      const names = (l) => l.map((r) => r.c.name.toLowerCase()).join(", ");
      const strong = rank.filter((r) => r.st.score >= 40).slice(0, 3), weak = rank.filter((r) => r.st.score < 70 && !strong.includes(r)).slice(-3).reverse();
      if (strong.length) box.append(el("p", "", `Pontos fortes: ${names(strong)}.`));
      if (weak.length) box.append(el("p", "", `Mais a melhorar: ${names(weak)}.`));
    }
    const list = el("div", "library");
    S.list.filter((c) => t[c.id]).forEach((c) => {
      list.append(MC.skillItem(c), el("p", "note", `Neste diagnóstico: ${t[c.id].ok} de ${t[c.id].n} certas.`));
    });
    box.append(list, el("p", "note", "As notas são estimadas e juntam o diagnóstico com o que você já tinha respondido. Só ficam comprovadas com estudo em vários dias."));
    if (!d.end) return;
    const plan = el("ol", "plan");
    S.recommend().forEach((r) => { const li = el("li", ""), b = el("button", "item"), s = el("span", "", r.c.name); s.append(el("small", "", r.why)); b.append(s); b.onclick = () => MC.goTo("competencias/" + r.c.id); li.append(b); plan.append(li); });
    box.append(el("h2", "", "Por onde começar"), plan, el("h2", "", "Tempo e emoções"), el("p", "note", "Exercícios não mostram os seus hábitos. Responda sobre as suas partidas: não muda a nota nem é avaliação psicológica."), ...S.list.filter((c) => c.habits).map(MC.habits));
  }

  MC.initDiag = async function () {
    if (!D.board) {
      D.board = new MC.Board($("di-board"), $("di-arrowLayer"), { getGame: () => new Chess(), interactive: false, choosePromo: true });
      D.board.render();
      $("di-start").onclick = startBlock;
      $("di-skip").onclick = () => D.ex.skip();
    }
    if (!D.ex) {
      $("di-start").disabled = true;
      try { await MC.library.load(); } catch (e) { $("di-ask").textContent = "Não foi possível carregar as perguntas. Verifique a internet e abra a tela de novo."; return; }
      D.puzzles = await MC.puzzlesReady;
      D.ex = D.ex || MC.exercisePlayer("di", D.board, answered, true);
      $("di-start").disabled = false;
    }
    if (!D.block) renderDiag();
  };
})(window.MC);

"use strict";
// Pensar: trainings of the way of thinking, not of the answer. #pensar/<mode>
(function (MC) {
  const $ = MC.$, N = MC.notes, T = MC.coach;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
  const uciOf = (m) => m.from + m.to + (m.promotion || "");
  const side = (fen) => (fen.split(" ")[1] === "w" ? "brancas" : "pretas");
  const date = (at) => new Date(at).toLocaleDateString("pt-BR");
  const M = { board: null, game: new Chess(), mode: "", q: null, data: null, onMove: null, turn: 0, right: 0, n: 0 };
  const MODES = {
    voz: { name: "Pense em voz alta", text: "Ameaça, dois candidatos e a resposta esperada, nessa ordem. É o roteiro de quem joga bem." },
    golpe: { name: "Tem golpe ou não?", text: "Nem toda posição tem golpe. Saber quando procurar vale tanto quanto achar." },
    plano: { name: "Qual é o plano?", text: "Posições sem golpe. Escolha o lance pela ideia." },
    ensina: { name: "Agora você ensina", text: "O Magno errou. Mostre o que ele não viu e explique." },
    aula: { name: "Aula particular", text: "Dez minutos a partir de um erro seu." },
    antes: { name: "Você de antes", text: "Posições que você errou há um mês ou mais." },
    fantasma: { name: "Seu fantasma", text: "Ele joga com as posições em que você mais errou. Ache o lance que faltou." },
    converter: { name: "Converter e resistir", text: "Posições ganhas e difíceis das suas partidas, para jogar de novo." },
    mestre: { name: "Lance do mestre", text: "Partidas clássicas. Adivinhe cada lance antes de ver." },
    repertorio: { name: "Meu repertório", text: "Poucas aberturas, bem lembradas." },
  };

  const ask = (t) => ($("pe-ask").textContent = t);
  const say = (t, cls) => { $("pe-status").textContent = t; $("pe-dot").className = "dot " + (cls || ""); };
  const text = (...parts) => $("pe-text").replaceChildren(...parts.map((p) => (typeof p === "string" ? el("p", "", p) : p)));
  const told = (...list) => text(...MC.magno.blocks(list.flat()));
  const solved = (p, slip) => MC.explain.puzzle(p, { ...slip });
  // a calm position: the good move against the one that was chosen
  const compare = (fen, best, other) => { const san = MC.sanOf(fen, best), w = other && other !== best && MC.explain.wrong(fen, MC.sanOf(fen, other), san); return [{ h: "O melhor lance", p: [T.suggest(fen, best)], ol: [`${san}: ${MC.tellMove(new Chess(fen), san)}`] }, ...(w && w.why ? [{ h: `Por que não ${MC.sanOf(fen, other)}`, p: [w.why] }] : [])]; };
  const opts = (...list) => $("pe-opts").replaceChildren(...list);
  function show(fen, flip = fen.split(" ")[1] === "b") {
    const b = M.board;
    M.game.load(fen);
    b.flip = flip;
    b.sel = null; b.marks = [];
    b.setHint(null); b.setLastMove(null);
    b.render();
    b.setArrow(null);
  }
  // f(move) gets each legal move made on the board; true keeps it there
  function play(f) { M.onMove = f; M.board.opts.interactive = !!f; M.board.render(); }
  function next(label, f) { const b = $("pe-next"); b.hidden = !label; if (label) { b.textContent = label; b.onclick = f; } }
  // one answer: the score of the visit, the sound and the evidence for the competencies
  function mark(ok, id, theme, level = 3) {
    M.n++;
    if (ok) M.right++;
    MC.effects.answer(M.board, ok);
    MC.profile.evidence({ id, ok, by: "pen", d: level, t: ["pensar", theme] });
    if (ok) MC.profile.bump("think");
    $("pe-score").textContent = `${M.right} de ${M.n} nesta visita.`;
  }
  // options with one right answer; done(ok) runs once
  function choose(list, done) {
    const all = shuffle(list).map(({ t, ok, u }) => { const b = button("item", t, () => { all.forEach((x) => (x.b.disabled = true)); all.forEach((x) => x.ok && (x.b.classList.add("on"), x.b.append(MC.icon("check")))); if (!ok) b.append(MC.icon("close")); done(!!ok, u); }); return { b, ok }; });
    opts(...all.map((x) => x.b));
  }
  // the engine, asked again when another screen took it; null when the player left this question
  async function engine(fen, o) {
    const turn = M.turn;
    for (;;) {
      const r = await MC.engine.analyze(fen, o);
      if (turn !== M.turn) return null;
      if (!r.superseded) return r;
      await new Promise((ok) => setTimeout(ok, 400));
    }
  }
  const pickPuzzle = async (f) => { const all = (await MC.puzzlesReady).filter(f), near = MC.nearMe(all); return MC.pickOne(near.length ? near : all); };
  const unseen = (list) => { const seen = new Set(MC.profile.get().evid.slice(-300).map((e) => e.id)), fresh = list.filter((x) => !seen.has("pen:" + M.mode + ":" + x.id)); return MC.pickOne(fresh.length ? fresh : list); };
  const nobody = (t, label, go) => { ask(MODES[M.mode].name); say(""); text(t); opts(); next(label, go); play(null); };

  // why a move was bad, among things that are not true of the position
  function reasons(after, color, why) {
    const map = MC.pieceMap(after), hung = new Set(MC.hangingSquares(after).map((h) => h.square)), foe = color === "w" ? "b" : "w";
    const well = Object.keys(map).filter((s) => map[s].color === color && "nbr".includes(map[s].type) && !hung.has(s) && !MC.attackers(map, MC.FILES.indexOf(s[0]), +s[1] - 1, foe).length);
    const wrong = [];
    if (well.length) { const s = MC.pickOne(well), n = T.NAME[map[s].type]; wrong.push(`${n[0].toUpperCase() + n.slice(1)} em ${s} ficou para ser capturad${n[0] === "a" ? "a" : "o"}.`); }
    if (why.tag !== "mate") wrong.push("O rei ficou sem casas e leva mate no próximo lance.");
    if (why.tag !== "promocao") wrong.push("Um peão do adversário vira dama no próximo lance.");
    if (why.tag === "mate" || why.tag === "promocao") wrong.push("Foi só um lance lento, sem castigo imediato.");
    return [{ t: why.text, ok: true }, ...wrong.slice(0, 3).map((t) => ({ t }))];
  }

  const PLAY = {
    // ---- threat, two candidates, expected answer, verdict
    async voz() {
      const calm = Math.random() < .5, x = calm ? unseen(M.data.calmas) : await pickPuzzle((p) => !p.themes.includes("mateIn1")), fen = x.fen, turn = M.turn;
      show(fen);
      play(null); next(""); text(); opts();
      ask("O que o adversário ameaça?");
      say("O Magno prepara a posição…", "busy");
      const f = fen.split(" "); f[1] = f[1] === "w" ? "b" : "w"; f[3] = "-";
      const swap = f.join(" "), free = new Chess(), can = !M.game.in_check() && free.load(swap), here = await engine(fen, { movetime: 500, multipv: 3 });
      const th = can ? await engine(swap, { movetime: 350 }) : null;
      if (turn !== M.turn || !here || !here.top) return;
      const cp = (l) => (l.mate !== undefined ? (l.mate > 0 ? 9999 : -9999) : l.cp), won = th && th.bestmove && T.gain(swap, th.bestmove), real = won && cp(th.top) + cp(here.top) >= 150 && th.bestmove;
      const lines = [];
      const second = () => {
        const cand = [];
        ask("Mostre no tabuleiro dois lances que você consideraria.");
        say("Faça o primeiro. Ele não vale ainda.", "busy");
        next("");
        opts();
        play((m) => {
          if (cand.some((c) => c.san === m.san)) { say("Esse já está na lista. Mostre outro.", "busy"); return false; }
          cand.push(m);
          if (cand.length === 1) { say(`${m.san} anotado. Agora o segundo.`, "busy"); return false; }
          play(null);
          ask("Qual deles você joga?");
          say("Antes de escolher, veja a resposta do adversário a cada um.", "busy");
          opts(...cand.map((c) => button("item", `${c.san}. ${MC.tellMove(new Chess(fen), c.san)}`, () => third(c, cand.find((o) => o !== c)))));
          return false;
        });
      };
      const third = (mine, other) => {
        opts();
        M.board.setLastMove(M.game.move(mv(uciOf(mine))));
        M.board.render();
        const after = M.game.fen();
        if (M.game.game_over()) return last(mine, other, null, after);
        ask("O que você espera que ele responda?");
        say(`Faça o lance das ${side(after)}.`, "busy");
        play((m) => { play(null); last(mine, other, m, after); return true; });
      };
      const last = async (mine, other, reply, after) => {
        ask("O que o Magno achou");
        say("Conferindo…", "busy");
        MC.magno.think(true);
        const b = new Chess(fen); b.move(mv(uciOf(mine)));
        const good = await MC.asGood(fen, b).catch(() => false), exp = reply ? await engine(after, { movetime: 400, multipv: 3 }) : null;
        MC.magno.think(false);
        if (turn !== M.turn) return;
        const o = new Chess(fen); o.move(mv(uciOf(other)));
        const best = here.bestmove, top = exp && exp.lines ? exp.lines.map((l) => l.move) : [];
        lines.push(good ? `Seu lance, ${mine.san}, está entre os melhores.` : `${T.suggest(fen, best)} Com ${mine.san} você fica pior.`);
        if (!good && uciOf(other) === best) lines.push(`O outro candidato, ${other.san}, era o melhor. Você achou, faltou comparar.`);
        if (reply) lines.push(top.includes(uciOf(reply)) ? `Resposta esperada: ${reply.san} é mesmo uma das melhores.` : top[0] ? `Você esperava ${reply.san}. O melhor para ele era ${MC.sanOf(after, top[0])}.` : "");
        text(...lines.filter(Boolean));
        mark(good, `pen:voz:${x.id}`, "calculo", 3);
        say(good ? "Bom raciocínio." : "Compare e tente a próxima.", good ? "ok" : "err");
        next("Outra posição", begin);
      };
      if (!can) { lines.push("Você estava em xeque: a ameaça já é o próprio xeque."); return second(); }
      const others = shuffle(free.moves({ verbose: true }).filter((m) => uciOf(m) !== th.bestmove && !T.gain(swap, uciOf(m)))).sort((a, b) => !!b.captured - !!a.captured).slice(0, real ? 2 : 3);
      say("Imagine que ele joga de novo. O que faria?", "busy");
      choose([{ t: "Nada sério por enquanto", ok: !real }, ...others.map((m) => ({ t: `${m.san}. ${MC.tellMove(free, m.san)}` })), ...(real ? [{ t: `${MC.sanOf(swap, real)}. ${MC.tellMove(free, MC.sanOf(swap, real))}`, ok: true }] : [])], (ok) => {
        lines.push(ok ? "A ameaça você viu." : real ? `A ameaça era: ${won.text}.` : "Não havia ameaça séria: dava para cuidar do seu plano.");
        if (real) M.board.setArrow(real);
        say(lines[0], ok ? "ok" : "err");
        next("Continuar", second);
      });
    },

    async golpe() {
      const has = Math.random() < .5, x = has ? await pickPuzzle((p) => !p.themes.includes("mateIn1") && p.solution.length > 1) : unseen(M.data.calmas), id = `pen:golpe:${x.id}`;
      show(x.fen);
      text(); next(""); play(null);
      ask(`As ${side(x.fen)} jogam. Tem golpe aqui?`);
      say("Olhe xeques, capturas e ameaças antes de decidir.", "busy");
      choose([{ t: "Tem golpe", ok: has }, { t: "Posição calma", ok: !has }], (ok) => {
        if (!has) {
          mark(ok, id, "visao", 3);
          M.board.setArrow(x.best);
          told({ h: "Por que é calma", p: ["Nenhum xeque e nenhuma captura ganha algo aqui. Quando os dois testes falham, pare de procurar golpe e melhore a sua peça que menos trabalha."] }, compare(x.fen, x.best), { h: "Na sua partida", p: ["Gaste no máximo um minuto atrás do golpe: xeques, capturas, ameaças. Se nada aparecer, escolha uma peça e pergunte onde ela faria mais."] });
          say(ok ? "Certo: aqui se melhora a posição." : "Não havia golpe. Procurar à toa também gasta relógio.", ok ? "ok" : "err");
          return next("Outra posição", begin);
        }
        if (!ok) { mark(false, id, "visao", MC.ratingLevel(x.rating)); M.board.setArrow(x.solution[0]); told(solved(x)); say("Havia golpe.", "err"); return next("Outra posição", begin); }
        say("Tem mesmo. Jogue o golpe.", "busy");
        solve(x, (won, slip) => { told(solved(x, slip)); mark(won, id, "visao", MC.ratingLevel(x.rating)); say(won ? "Viu e executou." : "Você sentiu o golpe, mas o lance era outro.", won ? "ok" : "err"); next("Outra posição", begin); });
      });
    },

    plano() {
      const x = unseen(M.data.calmas.filter((c) => c.plan)), [right] = x.plan, san = (u) => MC.sanOf(x.fen, u);
      show(x.fen);
      text(); next(""); play(null);
      ask(`Sem golpe. Qual é o melhor plano para as ${side(x.fen)}?`);
      say("Pergunte qual peça trabalha menos.", "busy");
      choose(x.plan.map(([u, t], i) => ({ t: `${san(u)}: ${t}`, ok: !i, u })), (ok, u) => {
        mark(ok, `pen:plano:${x.id}`, "planejamento", 3);
        M.board.setArrow(right[0]);
        told(compare(x.fen, right[0], u), { h: "Na sua partida", p: ["Um plano bom responde a três perguntas: que peça minha está pior, para onde ela vai, e o que ele faz enquanto isso."] });
        say(ok ? "Boa leitura da posição." : `O plano era ${san(right[0])}.`, ok ? "ok" : "err");
        next("Outra posição", begin);
      });
    },

    ensina() {
      const x = unseen(M.data.ensina), before = x.fen, color = before.split(" ")[1], bad = MC.sanOf(before, x.bad);
      show(before, color === "b");
      M.board.setLastMove(M.game.move(mv(x.bad)));
      M.board.render();
      const after = M.game.fen(), why = T.why(before, x.best, after, x.reply);
      text(); next(""); opts();
      ask(`Eu joguei ${bad} e me arrependi. Que resposta eu não vi?`);
      say(`Faça o lance das ${side(after)}.`, "busy");
      let first = true, busy = false;
      const explain = () => {
        play(null);
        show(after, color === "b");
        M.board.setArrow(x.reply);
        ask("Agora explique: o que havia de errado?");
        say("Escolha a explicação.", "busy");
        choose(reasons(after, color, why), (ok) => {
          mark(ok && first, `pen:ensina:${x.id}`, "avaliacao", 2);
          told({ h: "O que havia de errado", p: [why.text] }, compare(before, x.best, x.bad), { h: "Na sua partida", p: ["Antes de soltar a peça, faça o papel do adversário por cinco segundos: qual é o lance que mais me incomoda?"] });
          say(ok ? "Obrigado, professor. Quem explica aprende duas vezes." : "Quase. Olhe a seta de novo.", ok ? "ok" : "err");
          next("Outra posição", begin);
        });
      };
      play((m) => {
        if (busy) return false;
        const g = new Chess(after); g.move(mv(uciOf(m)));
        if (uciOf(m) === x.reply || g.in_checkmate()) { say(`${m.san}! Foi isso.`, "ok"); explain(); return false; }
        busy = true;
        const turn = M.turn;
        say(`Conferindo ${m.san}…`, "busy");
        MC.asGood(after, g).catch(() => false).then((good) => {
          if (turn !== M.turn) return;
          busy = false;
          if (good) { say(`${m.san} também me castiga.`, "ok"); return explain(); }
          if (!first) { say(`Era ${MC.sanOf(after, x.reply)}.`, "err"); return explain(); }
          first = false;
          say(`Com ${m.san} eu escapo. Procure mais uma vez.`, "err");
        });
        return false;
      });
    },

    // ---- a private lesson: the mistake, why, three exercises of the same kind, and the position again
    async aula() {
      const all = MC.srs.mistakes().filter((m) => m.tag && m.played), top = N.defects()[0], due = MC.srs.dueQueue(all), m = due.find((x) => top && x.tag === top.tag) || due[0];
      if (!m) return nobody("A aula sai de um erro seu. Jogue uma partida: quando ela acabar, eu escolho a posição.", "Jogar agora", MC.quickPlay);
      await MC.library.load().catch(() => {});
      const color = m.fen.split(" ")[1], before = m.fen, bad = MC.sanOf(before, m.played), k = N.KIND[m.tag], c = MC.library.byId[m.concept];
      show(before);
      M.board.setLastMove(M.game.move(mv(m.played)));
      M.board.render();
      const after = M.game.fen(), why = T.why(before, m.solution[0], after, m.reply || null);
      play(null); next("");
      ask(`1 de 4. Em ${date(m.at)} você jogou ${bad}. O que deu errado?`);
      say("Escolha a explicação.", "busy");
      text();
      const learn = (ok) => {
        if (m.reply) M.board.setArrow(m.reply);
        say(ok ? "Isso." : "Olhe a posição de novo.", ok ? "ok" : "err");
        text(why.text, k.focus);
        next("Continuar", () => {
          show(before);
          ask(`2 de 4. A ideia: ${c ? c.name : k.name}`);
          opts(); say("Leia com calma.", "");
          text(...(c ? [c.how, "Cuidado: " + c.mistakes] : [k.focus]));
          next("Praticar", () => drill(0));
        });
      };
      const drill = async (i) => {
        const p = await pickPuzzle((x) => (k.theme ? x.themes.includes(k.theme) : x.themes.includes("quietMove") || x.themes.includes("defensiveMove")));
        show(p.fen);
        text(); next("");
        ask(`3 de 4. Exercício ${i + 1} de 3: as ${side(p.fen)} jogam.`);
        say("Ache o melhor lance.", "busy");
        solve(p, (won, slip) => { told(solved(p, slip)); mark(won, p.id, k.theme || "planejamento", MC.ratingLevel(p.rating)); say(won ? "Certo." : "A seta mostra a solução.", won ? "ok" : "err"); next(i < 2 ? "Próximo" : "Voltar à sua posição", () => (i < 2 ? drill(i + 1) : again())); });
      };
      const again = () => {
        show(before);
        text(); next("");
        ask("4 de 4. A mesma posição. E agora?");
        say(`Da outra vez foi ${bad}.`, "busy");
        solve(m, (won) => {
          MC.srs.record(m.id, won);
          mark(won, "pen:aula:" + m.id, "pensar", 3);
          say(won ? "Aula encerrada, e com a posição resolvida." : `Era ${MC.sanOf(before, m.solution[0])}. Ela volta na revisão.`, won ? "ok" : "err");
          told(compare(before, m.solution[0], m.played), { h: "Na sua partida", p: [k.focus] });
          next("Jogar com isso em mente", () => { N.give(m.tag); MC.quickPlay(); });
        }, true);
      };
      if (["plano", "chance"].includes(m.tag)) { opts(); learn(true); } else choose(reasons(after, color, why), learn);
    },

    antes() {
      const { list, next: day } = N.past(), m = list[0];
      if (!m) return nobody(day ? `A primeira posição fica pronta em ${date(day)}. Até lá, ela descansa.` : "Aqui voltam as posições que você errou há um mês. Elas aparecem depois das primeiras partidas analisadas.", "Jogar uma partida", MC.quickPlay);
      const bad = MC.sanOf(m.fen, m.played);
      show(m.fen);
      text(); opts(); next("");
      ask(`${date(m.at)}: esta posição venceu você. E hoje?`);
      say(`As ${side(m.fen)} jogam.`, "busy");
      solve(m, (won) => {
        MC.srs.record(m.id, won);
        if (won) MC.srs.past(m.id);
        mark(won, "pen:antes:" + m.id, "meusErros", 3);
        told({ h: "Antes e agora", p: [won ? `Naquele dia você jogou ${bad}. Hoje achou o melhor. Isso é aprender.` : `Naquele dia foi ${bad}. O melhor é ${MC.sanOf(m.fen, m.solution[0])}. Ela volta outro dia, sem pressa.`] }, compare(m.fen, m.solution[0], m.played));
        say(won ? "Você de hoje venceu o de antes." : "Ainda não.", won ? "ok" : "err");
        if (won) MC.effects.scene("done", "Você de antes", "superado nesta posição");
        next(list.length > 1 ? "Outra posição" : "", begin);
      }, true);
    },

    // ---- the player of other days as an opponent: each position found again takes a life from him
    fantasma() {
      const B = MC.towerBook, list = B.ghost(), need = B.need(list.length), at = { i: 0, you: 0, it: 0, log: [] }, left = B.LEAST - list.length;
      if (left > 0) return nobody(`O fantasma nasce dos seus erros. ${left === 1 ? "Falta 1 posição" : `Faltam ${left} posições`}: ${left === 1 ? "ela aparece" : "elas aparecem"} quando uma partida sua é analisada.`, "Jogar uma partida", MC.quickPlay);
      const lives = (name, n) => { const s = el("span", "coins"); s.setAttribute("role", "img"); s.setAttribute("aria-label", `${name}: ${n} de ${need} vidas`); s.append(...Array.from({ length: need }, (_, i) => { const x = MC.icon("flame"); if (i >= n) x.classList.add("out"); return x; })); return s; };
      const duel = () => { const v = el("div", "versus ghost"), you = el("div"), it = el("div"); you.append(el("b", "", MC.profile.get().name || "Você"), lives("Você", need - at.it)); it.append(MC.botFace("fantasma"), el("b", "", "Fantasma"), lives("Fantasma", need - at.you)); v.append(you, el("span", "vs", "VS"), it); return v; };
      const round = () => {
        const m = list[at.i];
        M.turn++;
        $("pe-ask").scrollIntoView({ block: "nearest" });
        show(m.fen); opts(); next(""); text(duel());
        ask(`Posição ${at.i + 1}: ache o lance que faltou`);
        say(`As ${side(m.fen)} jogam.`, "busy");
        solve(m, (won, slip) => {
          at.i++; won ? at.you++ : at.it++;
          at.log.push({ m, won });
          MC.srs.record(m.id, won);
          mark(won, "pen:fantasma:" + m.id, "meusErros", 3);
          const same = !won && slip.missed === MC.sanOf(m.fen, m.played);
          M.board.setArrow(null); // what was missing is told at the end
          if (same && m.reply) { const g = new Chess(m.fen); g.move(mv(m.played)); const back = g.move(mv(m.reply)); if (back) { M.game.load(g.fen()); M.board.setLastMove(back); M.board.render(); } }
          text(duel());
          say(won ? "Você achou. Ele perdeu uma vida." : same ? "O mesmo lance daquele dia. Veja a resposta no tabuleiro." : `${slip.missed} também não resolve. Ele leva o ponto.`, won ? "ok" : "err");
          const over = at.you >= need || at.it >= need;
          next(over ? "Ver o resultado" : "Próxima posição", over ? end : round);
          $("pe-next").scrollIntoView({ block: "nearest" });
        }, true);
      };
      const end = () => {
        const won = at.you >= need, lost = {};
        at.log.filter((x) => !x.won).forEach(({ m }) => (lost[m.tag] = (lost[m.tag] || 0) + 1));
        const tag = Object.keys(lost).sort((a, b) => lost[b] - lost[a])[0];
        N.met("fantasma", won ? 1 : 0);
        ask(won ? "Você venceu o seu fantasma" : "O fantasma venceu desta vez");
        say(`${at.you} a ${at.it}.`, won ? "ok" : "err");
        text(duel(), ...MC.magno.blocks([{ h: "Antes e agora", ol: at.log.map(({ m, won: ok }) => { const was = MC.sanOf(m.fen, m.played), good = MC.sanOf(m.fen, m.solution[0]); return ok ? `Antes, ${was}. Hoje você achou. O melhor é ${good}.` : `Antes, ${was}. Hoje ainda não. O lance era ${good}.`; }) }, { h: "Depois", p: [won ? "Ele volta com outras posições. As que você achou descansam primeiro." : "As posições perdidas voltam na próxima luta. Agora você sabe onde olhar."] }]));
        opts(...(tag ? [button("item", `Estudar: ${N.KIND[tag].name.toLowerCase()}`, () => { MC.reviewPlan.study(tag); MC.openTopic(B.lesson(tag)); })] : []));
        MC.effects.scene(won ? "win" : "lose", won ? "Vitória" : "Derrota", won ? "sobre quem você era" : "por enquanto");
        next("Outra luta", begin);
      };
      show(new Chess().fen()); play(null); opts();
      ask("Seu fantasma chegou");
      say(`${list.length} posições. Quem perder ${need === 1 ? "1 vida" : `${need} vidas`} primeiro cai.`);
      text(duel(), "Cada posição é de uma partida sua. Ele joga o lance que você jogou naquele dia. Ache um melhor e ele perde uma vida. Se não achar, quem perde é você.");
      next("Enfrentar", round);
      setTimeout(() => $("pe-next").scrollIntoView({ block: "nearest" }));
    },

    converter() {
      const KINDS = { ganha: ["Ganha", "Você estava melhor e a vitória escapou. Converta."], dificil: ["Difícil", "Você estava pior. Resista o quanto der."], revanche: ["Revanche", "A posição de antes do erro que decidiu."] };
      const own = MC.profile.get().spots, preset = T.GOALS;
      show(new Chess().fen());
      play(null); next(""); text("O adversário é o Stockfish, na força escolhida em Partida.");
      ask("Escolha uma posição para jogar");
      say(own.length ? "As mais recentes primeiro." : "Suas posições aparecem depois das primeiras partidas analisadas. Enquanto isso, treine a técnica.", "");
      const row = (title, note, fen, go) => { const b = button("item", "", go), t = el("span", "", title); t.append(el("small", "", note)); b.append(t); b.onmouseenter = b.onfocus = () => show(fen); return b; };
      opts(...own.slice(0, 12).map((s) => row(`${KINDS[s.kind][0]}: contra ${s.foe}, ${date(s.at)}`, KINDS[s.kind][1], s.fen, () => MC.playFen(s.fen, s.color))),
        ...(own.length ? [] : preset.map((g) => row(g.name, T.goalText(g), g.fen, () => MC.playFen(g.fen, g.fen.split(" ")[1])))));
    },

    // ---- a classic game from the winner's side: guess each move
    async mestre() {
      await MC.college.load().catch(() => {});
      const games = Object.entries({ ...(MC.library.index ? MC.library.index.games : {}), ...MC.college.games() }), best = MC.profile.get().best;
      show(new Chess().fen());
      play(null); next(""); text("Três pontos quando o lance é o do mestre, um quando é tão bom quanto. A abertura já vem jogada.");
      ask("Escolha a partida");
      say(games.length ? "" : "Não foi possível carregar as partidas.", "");
      opts(...games.map(([id, g]) => { const b = button("item", "", () => guess(id, g)), t = el("span", "", g.title), k = "mestre" + id; t.append(el("small", "", g.players)); b.append(t); if (best[k]) b.append(el("span", "count", `${best[k]}%`)); return b; }));
      function guess(id, g) {
        const line = g.moves.split(" "), all = new Chess(); line.forEach((s) => all.move(s));
        const hero = line.length % 2 ? "w" : "b"; // the last move is the winner's
        let i = 8 + (hero === "b"), pts = 0, max = 0, busy = false;
        const at = (n) => { const x = new Chess(); line.slice(0, n).forEach((s) => x.move(s)); return x; };
        opts();
        const turn = () => {
          const x = at(i), last = x.history({ verbose: true }).pop();
          show(x.fen(), hero === "b");
          M.board.setLastMove(last); M.board.render();
          busy = false;
          ask(`Lance ${Math.floor(i / 2) + 1}. O que você joga?`);
          $("pe-score").textContent = max ? `${pts} de ${max} pontos.` : "";
          play((m) => {
            if (busy) return false;
            busy = true;
            const real = line[i], fen = M.game.fen(), h = new Chess(fen), no = M.turn;
            h.move(mv(uciOf(m)));
            const go = (n, t) => {
              if (no !== M.turn) return;
              pts += n; max += 3;
              MC.effects.answer(M.board, n > 0);
              const y = at(i), said = MC.tellMove(y, real);
              M.board.setLastMove(M.game.move(real)); M.board.render();
              play(null);
              const w = n ? null : MC.explain.wrong(fen, m.san, real), good = T.idea(fen, uciOf(new Chess(fen).move(real)));
              text(`${t} ${said}${good ? ` A ideia: ${good}.` : ""}`, ...(w && w.why ? [w.why] : []), ...(line[i + 1] ? [`A resposta foi ${line[i + 1]}. ${MC.tellMove(at(i + 1), line[i + 1])}`] : []));
              say(n === 3 ? "O mesmo lance do mestre." : n ? `Bom lance. O mestre preferiu ${real}.` : `O mestre jogou ${real}.`, n ? "ok" : "err");
              i += 2;
              next(i < line.length ? "Próximo lance" : "Ver o resultado", i < line.length ? turn : end);
            };
            if (m.san.replace(/[+#]/, "") === real.replace(/[+#]/, "")) go(3, `${real}!`);
            else { say(`Conferindo ${m.san}…`, "busy"); MC.asGood(fen, h).catch(() => false).then((good) => go(good ? 1 : 0, `${real}.`)); }
            return false;
          });
          next("");
        };
        const end = () => {
          const share = Math.round((100 * pts) / max), k = "mestre" + id;
          if (share > (best[k] || 0)) MC.profile.set("best." + k, share);
          mark(share >= 40, "pen:mestre:" + id, "planejamento", 4);
          ask(`${g.title}: ${pts} de ${max} pontos`);
          say(`${share}% da partida.`, "ok");
          text(share >= 60 ? "Você acompanhou o mestre de perto." : "Repita daqui a uns dias. A mesma partida ensina outra coisa.");
          next("Escolher outra partida", begin);
        };
        text(`${g.players}. Você joga de ${hero === "w" ? "brancas" : "pretas"}.`);
        turn();
      }
    },

    // ---- own openings, few and well remembered
    repertorio() {
      const rep = MC.profile.get().rep, key = (c, l) => `rep:${c}:${l}`, all = ["w", "b"].flatMap((c) => rep[c].map((l) => ({ id: key(c, l), c, l }))), due = MC.srs.dueQueue(all);
      const nameOf = (l) => { const g = new Chess(); let name = ""; l.split(" ").forEach((s) => { g.move(s); const o = MC.openingFor(g.fen()); if (o) name = o.name; }); return name || l; };
      const setup = () => {
        M.turn++;
        show(new Chess().fen());
        play(null);
        ask("Monte o seu repertório");
        say("Até 5 linhas de cada cor. Comece com uma de brancas e duas de pretas.", "");
        const add = (c, l) => { const now = MC.profile.get().rep; if (now[c].length >= 5 || now[c].includes(l)) return say(now[c].includes(l) ? "Essa linha já está no repertório." : "Já são 5 linhas. Tire uma antes.", "err"); MC.profile.set("rep", { ...now, [c]: [...now[c], l] }); setup(); };
        const own = ["w", "b"].flatMap((c) => MC.profile.get().rep[c].map((l) => { const d = el("div", "goal"), t = el("div", "", nameOf(l)); t.append(el("small", "note", ` ${c === "w" ? "Brancas" : "Pretas"}: ${l}`)); d.append(t, button("", "Tirar", () => { const now = MC.profile.get().rep; MC.profile.set("rep", { ...now, [c]: now[c].filter((x) => x !== l) }); setup(); })); return d; }));
        const list = el("details"), body = el("div"), field = el("div", "field"), lab = el("label", "", "Outra linha, em notação (e4 e5 Nf3)"), inp = el("input");
        inp.id = "pe-line"; lab.htmlFor = "pe-line"; inp.autocomplete = "off"; inp.spellcheck = false;
        const typed = (c) => { const m = inp.value.trim().split(/\s+/).filter((s) => !/^\d+\.+$/.test(s)).map((s) => s.replace(/^\d+\.+/, "")), g = new Chess(); if (m.length < 2 || !m.every((s) => g.move(s))) return MC.fieldError(inp, "Confira os lances: algum não é possível."); MC.fieldError(inp); add(c, g.history().join(" ")); };
        field.append(lab, inp);
        const two = (f) => { const r = el("div", "ctrl"); r.append(button("", "Jogar de brancas", () => f("w")), button("", "Jogar de pretas", () => f("b"))); return r; };
        body.append(...MC.OPENING_IDEAS.map((o) => { const d = el("div", "entry"); d.append(el("b", "", o.name), el("p", "note", o.idea), two((c) => add(c, o.line))); return d; }), field, two(typed));
        list.append(el("summary", "", "Acrescentar uma abertura"), body);
        list.open = !own.length;
        text();
        opts(...own, list);
        next(own.length ? "Treinar" : "", begin);
      };
      if (!all.length || M.setup) { M.setup = false; return setup(); }
      const x = due[0] || MC.pickOne(all), line = x.l.split(" "), id = M.turn;
      let i = 0, ok = true;
      show(new Chess().fen(), x.c === "b");
      ask(`${nameOf(x.l)}, de ${x.c === "w" ? "brancas" : "pretas"}`);
      text(due.length ? `${N.times(due.length, "linha para rever", "linhas para rever")}.` : "Tudo em dia. Esta é só para manter.");
      opts(button("chip", "Mudar o repertório", () => { M.setup = true; begin(); }));
      next("");
      const foe = () => {
        if (i < line.length && (i % 2 === 0) !== (x.c === "w")) setTimeout(() => { if (id !== M.turn) return; M.board.setLastMove(M.game.move(line[i++])); M.board.render(); step(); }, 350); else step();
      };
      const step = () => {
        if (i >= line.length) {
          play(null);
          MC.srs.record(x.id, ok);
          mark(ok, "pen:" + x.id, "aberturas", 2);
          say(ok ? "Linha completa, de memória." : "Linha completa, com ajuda. Ela volta amanhã.", ok ? "ok" : "");
          return next("Próxima linha", begin);
        }
        say(`Lance ${Math.floor(i / 2) + 1}. O que você joga?`, "busy");
        play((m) => {
          if (m.san !== line[i]) { ok = false; const u = uciOf(new Chess(M.game.fen()).move(line[i])), good = T.idea(M.game.fen(), u); M.board.setArrow(u); text(`${line[i]} é o lance da linha${good ? `, porque ${good}` : ""}. Diga o motivo antes de jogar: é ele que faz lembrar.`); say(`Na sua linha é ${line[i]}. ${MC.tellMove(M.game, line[i])}`, "err"); return false; }
          M.board.setArrow(null);
          i++;
          setTimeout(() => id === M.turn && foe(), 0);
          return true;
        });
      };
      foe();
    },
  };

  // a puzzle on this board; end(ok) once. own = from a game: another move as good is right too
  function solve(p, end, own) {
    let idx = 0, busy = false;
    const turn = M.turn, stop = (ok, san) => { play(null); if (!ok) M.board.setArrow(p.solution[idx]); end(ok, ok ? null : { missed: san, fen: M.game.fen(), want: MC.sanOf(M.game.fen(), p.solution[idx]) }); };
    play((m) => {
      if (busy) return false;
      const fen = M.game.fen(), g = new Chess(fen), r = MC.stepLine(g, p.solution, idx, m.from, m.to);
      if (r && r.ok) {
        idx = r.idx;
        r.moves.forEach((x) => M.board.setLastMove(M.game.move(x.san)));
        M.board.render();
        if (r.done) stop(true); else say("Certo. Continue.", "busy");
        return false;
      }
      if (!own) { stop(false, m.san); return false; }
      busy = true;
      const h = new Chess(fen); h.move(mv(uciOf(m)));
      say(`Conferindo ${m.san}…`, "busy");
      MC.asGood(fen, h).catch(() => false).then((good) => { if (turn !== M.turn) return; busy = false; stop(good, m.san); });
      return false;
    });
  }

  function begin() { M.turn++; $("tab-pensar").classList.toggle("duel", M.mode === "fantasma"); PLAY[M.mode](); $("pe-ask").scrollIntoView({ block: "nearest" }); }
  function open(mode) {
    if (M.mode !== mode) { M.right = M.n = 0; $("pe-score").textContent = ""; }
    M.mode = mode;
    $("pe-modes").querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b.dataset.m === mode); b.setAttribute("aria-pressed", b.dataset.m === mode); });
    $("pe-about").textContent = MODES[mode].text;
    document.title = `${MODES[mode].name} | MagnumChess`;
    begin();
  }

  MC.initMind = async function () {
    if (!M.board) {
      M.board = new MC.Board($("pe-board"), $("pe-arrowLayer"), { getGame: () => M.game, interactive: false, choosePromo: true, onMove: (from, to, promotion) => {
        if (!M.onMove) return false;
        const g = new Chess(M.game.fen()), m = g.move({ from, to, promotion: promotion || "q" });
        if (!m || !M.onMove(m)) return false;
        M.board.setLastMove(M.game.move({ from, to, promotion: promotion || "q" }));
        return true;
      } });
      M.board.render();
      $("pe-modes").append(...Object.entries(MODES).map(([id, m]) => { const b = button("chip", m.name, () => MC.goTo("pensar/" + id)); b.dataset.m = id; return b; }));
    }
    const want = location.hash.split("/")[1], mode = Object.hasOwn(MODES, want || "") ? want : "voz";
    if (M.mode === mode && M.data && !$("pe-next").hidden) return; // came back to a finished question
    if (!M.data) {
      say("Carregando posições…", "busy");
      try { const r = await fetch("data/library/posicoes.json"); if (!r.ok) throw new Error("HTTP " + r.status); M.data = await r.json(); }
      catch (e) { ask("Pensar"); say("Não foi possível carregar as posições. Verifique a internet e abra a tela de novo.", "err"); return; }
    }
    open(mode);
  };
})(window.MC);

"use strict";
// Arena: three ways to practise under pressure. #arena/<mode>. The rules are in study/coach/arena.js.
(function (MC) {
  const $ = MC.$, A = MC.arena, NAMES = { p: "peão", n: "cavalo", b: "bispo", r: "torre", q: "dama", k: "rei" };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const ask = (t) => ($("ar-ask").textContent = t), say = (t, cls = "") => { $("ar-status").textContent = t; $("ar-dot").className = "dot " + cls; };
  const best = (k) => MC.profile.get().best[k] || 0, won = () => MC.profile.bump("arena");
  const MODES = {
    salvar: { name: "Salve a posição", text: `O adversário já ameaça algo. Jogue ${A.TURNS} lances sem perder nada.` },
    horda: { name: "Horda", text: "Ondas de peças diferentes, sem rei. Capture todas, e receba reforço entre uma e outra. O seu exército não se recompõe." },
    mini: { name: "Mini tabuleiros", text: "Xadrez de bolso: poucas casas, partida curta, e a tática começa no segundo lance." },
  };
  const S = { mode: "", turn: 0, data: null, board: null, game: new Chess() };

  // ---------- a board of any size: click, drag or keyboard ----------
  const G = { s: null, sel: -1, last: null, flip: false, on: false, act: null, grab: null };
  function draw(slide) {
    const box = $("ar-grid"), { s } = G, had = box.contains(document.activeElement), can = G.on && G.sel >= 0 ? new Set(A.moves(s).filter((m) => m[0] === G.sel).map((m) => m[1])) : new Set(), hurt = ["w", "b"].filter((c) => A.check(s, c)).map((c) => A.king(s, c));
    box.style.setProperty("--n", s.n);
    box.replaceChildren(...s.cells.map((_, k) => {
      const i = G.flip ? s.cells.length - 1 - k : k, p = s.cells[i], name = A.name(s, i), r = Math.floor(i / s.n), c = i % s.n, d = el("div", "sq " + ((r + c) % 2 ? "d" : "l"));
      d.dataset.sq = name; d.dataset.i = i;
      if (p) d.append(MC.piece(p[1], p[0]));
      if (Math.floor(k / s.n) === s.n - 1) d.append(el("span", "coord file", name[0]));
      if (k % s.n === 0) d.append(el("span", "coord rank", name.slice(1)));
      if (can.has(i)) d.append(el("span", "dot-move" + (p ? " cap" : "")));
      d.classList.toggle("sel", G.sel === i); d.classList.toggle("lastmove", !!G.last && G.last.includes(i)); d.classList.toggle("incheck", hurt.includes(i)); d.classList.toggle("mine", G.on && !!p && p[0] === s.turn);
      d.setAttribute("aria-pressed", G.sel === i);
      const female = p && "rq".includes(p[1]);
      d.setAttribute("aria-label", `${name}, ${p ? `${NAMES[p[1]]} ${p[0] === "w" ? "branc" : "pret"}${female ? "a" : "o"}` : "vazia"}${hurt.includes(i) ? ", em xeque" : ""}${can.has(i) ? ", lance possível" : ""}`);
      d.onclick = () => touch(i);
      return d;
    }));
    MC.gridRestore(box, had);
    if (!slide || !G.last || !MC.motion.on()) return;
    const [from, to] = G.last, at = (i) => { const k = G.flip ? s.cells.length - 1 - i : i; return [k % s.n, Math.floor(k / s.n)]; }, [x, y] = at(from), [u, v] = at(to), pc = box.querySelector(`[data-i="${to}"] .pc`), size = box.clientWidth / s.n;
    if (pc) pc.animate([{ transform: `translate(${(x - u) * size}px, ${(y - v) * size}px)` }, { transform: "none" }], { duration: 190, easing: "steps(6)" });
  }
  function touch(i) {
    if (!G.on || G.skip) return;
    const { s } = G, p = s.cells[i], move = G.sel >= 0 && A.moves(s).find((m) => m[0] === G.sel && m[1] === i);
    if (move) { G.sel = -1; return go(move, !G.dropped); }
    G.sel = p && p[0] === s.turn && G.sel !== i ? i : -1;
    if (G.sel >= 0) MC.sound.fx("pick");
    draw();
  }
  // a move on the small board, by either side; then the owner decides
  function go(m, slide = true) {
    const took = !!G.s.cells[m[1]];
    G.s = A.make(G.s, m); G.last = m; G.dropped = false;
    MC.sound.fx(took ? "take" : "move");
    if (A.check(G.s, G.s.turn)) MC.sound.fx("check", .15);
    draw(slide);
    G.act();
  }
  function drags(box) {
    const drop = (e) => {
      const g = G.grab; G.grab = null;
      if (!g || !g.ghost) return;
      g.ghost.remove();
      const d = e && document.elementFromPoint(e.clientX, e.clientY), sq = d && d.closest("#ar-grid [data-i]");
      if (sq && +sq.dataset.i !== g.i) { G.dropped = true; touch(+sq.dataset.i); G.dropped = false; } else draw();
      G.skip = true; setTimeout(() => (G.skip = false));
    };
    box.addEventListener("pointerdown", (e) => { const sq = e.target.closest("[data-i]"), i = sq ? +sq.dataset.i : -1, p = i >= 0 && G.s.cells[i]; if (G.on && !e.button && e.isPrimary && p && p[0] === G.s.turn) G.grab = { i, x: e.clientX, y: e.clientY, id: e.pointerId }; });
    addEventListener("pointermove", (e) => {
      const g = G.grab;
      if (!g || e.pointerId !== g.id) return;
      if (!g.ghost) {
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return;
        const p = G.s.cells[g.i], size = box.clientWidth / G.s.n;
        g.ghost = el("div", "held"); g.ghost.style.width = g.ghost.style.height = size + "px"; g.ghost.append(MC.piece(p[1], p[0])); document.body.append(g.ghost);
        box.setPointerCapture(g.id); // drawing again removes the square under the finger
        G.sel = g.i; draw(); box.querySelector(`[data-i="${g.i}"]`).classList.add("lifted");
      }
      g.ghost.style.translate = `calc(${e.clientX}px - 50%) calc(${e.clientY}px - 50%)`;
    });
    addEventListener("pointerup", (e) => { if (G.grab && e.pointerId === G.grab.id) drop(e); });
    addEventListener("pointercancel", () => drop(null));
  }
  const small = (on) => { $("ar-grid").hidden = !on; $("ar-board").hidden = $("ar-arrowLayer").toggleAttribute("hidden", on); };
  const options = (label, ...list) => { $("ar-opts").replaceChildren(...(label ? [el("h3", "", label)] : []), ...list); };
  const main = (label, f) => { $("ar-go").hidden = !label; $("ar-go").textContent = label; $("ar-go").onclick = f; $("ar-go").classList.toggle("primary", label !== "Desistir"); };
  const score = (big, left, record) => { $("ar-score").textContent = big; $("ar-left").textContent = left; $("ar-best").textContent = record; };
  // the machine answers after a moment; nothing happens if the player left this game meanwhile
  const later = (f, ms = 380) => { const t = S.turn; setTimeout(() => { if (t === S.turn) f(); }, ms); };

  // ---------- save the position ----------
  const R = { q: null, left: 0, run: 0 };
  async function engine(fen) {
    const t = S.turn;
    for (;;) {
      const r = await MC.engine.analyze(fen, { movetime: 450 });
      if (t !== S.turn) return null;
      if (!r.superseded) return r;
      await new Promise((ok) => setTimeout(ok, 400));
    }
  }
  const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
  const tally = () => score(R.run, "seguidas", best("salvar") ? `Recorde: ${best("salvar")} seguidas.` : "Sem recorde ainda.");
  function pose(q) {
    S.turn++;
    Object.assign(R, { q, left: A.TURNS, first: "", busy: false });
    S.game.load(q.fen);
    const me = (R.me = q.fen.split(" ")[1]), b = S.board;
    b.flip = me === "b"; b.sel = null; b.setLastMove(null); b.setHint(null); b.setArrow(null); b.opts.interactive = true;
    warn();
    b.render();
    ask(`Você joga de ${me === "w" ? "brancas" : "pretas"}. Sobreviva.`);
    say(`Ache a ameaça antes de mover. ${many(R.left, "lance", "lances")} para salvar.`, "busy");
    $("ar-text").replaceChildren(); options(""); main("", null); tally();
  }
  const warn = () => { const t = MC.profile.get().settings.threats; S.board.danger = (t === null ? MC.coach.level(MC.profile.get()) < 500 : t) ? new Set(MC.attacked(S.game.fen(), R.me === "w" ? "b" : "w")) : null; };
  function nextSave() {
    const mine = MC.profile.get().elo.r, seen = new Set(MC.profile.get().evid.slice(-200).map((e) => e.id)), near = S.data.filter((q) => !R.q || q.id !== R.q.id).sort((x, y) => Math.abs(x.rating - mine) - Math.abs(y.rating - mine)), fresh = near.filter((q) => !seen.has("pen:salvar:" + q.id));
    pose(MC.pickOne((fresh.length ? fresh : near).slice(0, 8)));
  }
  function saved(ok, text) {
    const again = R.tried === R.q.id;
    R.tried = R.q.id;
    S.board.opts.interactive = false; S.board.danger = null; S.board.render();
    if (!again) { R.run = ok ? R.run + 1 : 0; MC.profile.evidence({ id: "pen:salvar:" + R.q.id, ok, by: "pen", d: Math.min(5, Math.max(1, Math.round((R.q.rating - 300) / 400))), t: ["pensar", "calculo"] }); }
    const record = R.run > best("salvar");
    if (record) MC.profile.set("best.salvar", R.run);
    if (ok) won();
    MC.effects.answer(S.board, ok);
    if (ok) MC.effects.scene(record ? "win" : "done", record ? "Novo recorde" : "Posição salva", many(R.run, "seguida", "seguidas"));
    say(ok ? "Salva. Nada se perdeu." : "Não segurou.", ok ? "ok" : "err");
    $("ar-text").replaceChildren(el("p", "", text));
    tally();
    options("", ...(ok ? [] : [button("", "Tentar esta de novo", () => pose(R.q))]));
    main("Próxima posição", nextSave);
  }
  async function defend(from, to, promotion) {
    if (R.busy) return false;
    const before = S.game.fen(), m = S.game.move({ from, to, promotion: promotion || "q" });
    if (!m) return false;
    R.busy = true; R.left--;
    S.board.danger = null; S.board.setHint(null); S.board.setLastMove(m); S.board.render();
    if (S.game.in_checkmate()) return saved(true, `${m.san} é mate. A melhor defesa foi essa.`), true;
    if (S.game.game_over()) return saved(true, "Empate. Você não perdeu nada."), true;
    say("O adversário procura o ponto fraco…", "busy");
    const r = await engine(S.game.fen());
    if (!r || !r.bestmove) return true;
    const cp = r.top.mate !== undefined ? (r.top.mate > 0 ? 9999 : -9999) : r.top.cp, reply = S.game.move(mv(r.bestmove));
    S.board.setLastMove(reply);
    if (cp >= 180) {
      const good = await engine(before);
      if (!good) return true;
      S.board.render();
      return saved(false, `Depois de ${m.san}, ${reply.san} ${cp > 9000 ? "leva ao mate" : "ganha material"}. ${good.bestmove ? `Aqui segurava ${MC.sanOf(before, good.bestmove)}: ${MC.tellMove(new Chess(before), MC.sanOf(before, good.bestmove))}` : ""}`), true;
    }
    if (!R.left || S.game.game_over()) { S.board.render(); return saved(true, `Você passou por ${many(A.TURNS - R.left, "lance", "lances")} e continua inteiro. A ordem que funciona: ver a ameaça, procurar o lance que a impede, e só depois o seu plano.`), true; }
    R.busy = false;
    warn(); S.board.render();
    say(`${reply.san}. ${R.left === 1 ? "Falta 1 lance." : `Faltam ${R.left} lances.`}`, "busy");
    return true;
  }

  // ---------- the horde ----------
  const H = { k: 0, alone: 0, over: true, pick: false };
  const horde = () => { score(H.k ? H.k - 1 : 0, H.k === 2 ? "onda vencida" : "ondas vencidas", best("horda") ? `Recorde: ${many(best("horda"), "onda", "ondas")}.` : "Sem recorde ainda."); };
  function wave() {
    const w = A.wave(H.k);
    H.pick = false;
    G.s = A.land(G.s, w.pieces); G.last = null; G.sel = -1; G.on = true;
    draw(); horde(); options("");
    ask(`Onda ${H.k}: ${w.name}`);
    say(`${many(A.alive(G.s), "peça inimiga", "peças inimigas")}. Seu lance.`, "busy");
    MC.effects.scene("stage", `Onda ${H.k}`, w.name);
  }
  function newHorde() {
    S.turn++;
    Object.assign(H, { k: 1, alone: 0, over: false }); G.s = A.army(); G.flip = false; G.act = hordeTurn;
    $("ar-text").replaceChildren();
    main("Desistir", () => endHorde("Você parou."));
    wave();
  }
  function endHorde(text) {
    const n = H.k - 1, record = n > best("horda");
    S.turn++; H.over = true; H.pick = false; G.on = false; G.sel = -1; draw();
    if (record) MC.profile.set("best.horda", n);
    say(`${text} ${many(n, "onda vencida", "ondas vencidas")}.`, record ? "ok" : "err");
    MC.effects.scene(record ? "win" : "lose", record ? "Novo recorde" : "Fim da horda", many(n, "onda", "ondas"));
    options(""); horde(); main("Começar de novo", newHorde);
    $("ar-text").replaceChildren(el("p", "", "Contra muitas peças, junte as suas: uma defendendo a outra. Troque sempre que a sua valer menos."));
  }
  function hordeTurn() {
    let fled = false;
    if (G.s.turn === "b") H.alone = A.alive(G.s) === 1 ? H.alone + 1 : 0; // the player has just moved
    if (H.alone > A.FLEE) { fled = true; H.alone = 0; G.s = { ...G.s, cells: G.s.cells.map((p) => (p && p[0] === "b" ? null : p)) }; }
    const e = A.horde(G.s);
    if (e === "onda") {
      won(); H.k++; H.pick = true; G.on = false; draw(); horde();
      if (H.k - 1 > best("horda")) MC.profile.set("best.horda", H.k - 1);
      const two = A.offers(H.k);
      ask("Escolha o reforço"); say((fled ? "A última peça fugiu: onda vencida." : "Onda vencida.") + " Quem entra no seu exército?", "ok");
      options("", ...two.map((t) => { const b = button("item", ""), x = A.HELP[t]; b.append(MC.piece(t, "w"), el("span", "", x[0].toUpperCase() + x.slice(1))); b.onclick = () => { G.s = A.help({ ...G.s, turn: "w" }, t); MC.sound.fx("promo"); wave(); }; return b; }));
      return MC.sound.fx("ko");
    }
    if (e === "fim") return endHorde(A.check(G.s, "w") ? "Xeque-mate." : "Você ficou sem lance.");
    if (G.s.turn === "w") { G.on = true; draw(); return say(`${many(A.alive(G.s), "peça inimiga", "peças inimigas")}. Seu lance.`, "busy"); }
    G.on = false;
    draw();
    later(() => { const m = A.think(G.s, H.k < 3 ? 1 : 2, H.k < 6 ? 40 : 0); if (m) go(m); else { G.s = { ...G.s, turn: "w" }; hordeTurn(); } });
  }

  // ---------- mini boards ----------
  const N = { size: "cinco", level: "", me: "w", over: true };
  const minis = () => score(best(N.size), best(N.size) === 1 ? "vitória" : "vitórias", `No tabuleiro ${A.MINIS[N.size].name}.`);
  function setMini() {
    if (!N.level) { const r = MC.coach.level(MC.profile.get()); N.level = r < 500 ? "leve" : r < 1100 ? "normal" : "firme"; }
    const chips = (label, list, now, pick) => { const g = el("div", "chips"); g.setAttribute("role", "group"); g.setAttribute("aria-label", label); g.append(...list.map(([id, name]) => { const b = button("chip" + (id === now ? " on" : ""), name, () => { pick(id); newMini(); $("ar-opts").querySelector(`[data-id="${id}"]`).focus(); }); b.dataset.id = id; b.setAttribute("aria-pressed", id === now); return b; })); return g; };
    options("Tamanho", chips("Tamanho", Object.entries(A.MINIS).map(([id, m]) => [id, m.name]), N.size, (id) => { N.size = id; }), el("h3", "", "Força da máquina"), chips("Força da máquina", A.LEVELS.map((l) => [l.id, l.name]), N.level, (id) => { N.level = id; }));
  }
  function newMini() {
    S.turn++;
    N.over = false;
    Object.assign(G, { s: A.parse(A.MINIS[N.size].rows), sel: -1, last: null, flip: N.me === "b", act: miniTurn });
    ask(`Tabuleiro ${A.MINIS[N.size].name}`);
    $("ar-text").replaceChildren(el("p", "", A.MINIS[N.size].text));
    main("", null); setMini(); minis(); miniTurn();
  }
  function miniTurn() {
    const r = A.result(G.s);
    G.on = !r && G.s.turn === N.me;
    draw(true);
    if (r) {
      const res = r.color === N.me;
      N.over = true;
      if (res) { MC.profile.set("best." + N.size, best(N.size) + 1); won(); }
      say(`${r.text}${r.color ? (res ? " Você venceu." : " Você perdeu.") : ""}`, r.color && !res ? "err" : "ok");
      MC.effects.scene(res ? "win" : r.color ? "lose" : "draw", res ? "Vitória" : r.color ? "Derrota" : "Empate", `Tabuleiro ${A.MINIS[N.size].name}`);
      minis();
      N.me = N.me === "w" ? "b" : "w";
      return main("Jogar de novo", newMini);
    }
    if (G.on) return say(`Seu lance. Você joga de ${N.me === "w" ? "brancas" : "pretas"}.`, "busy");
    say("A máquina pensa…", "busy");
    const l = A.LEVELS.find((x) => x.id === N.level);
    later(() => go(A.think(G.s, l.depth, l.miss)));
  }

  // ---------- the screen ----------
  function open(mode) {
    S.mode = mode;
    S.turn++;
    H.over = N.over = true;
    $("ar-about").textContent = MODES[mode].text;
    $("ar-modes").querySelectorAll(".chip").forEach((b) => { const on = b.dataset.m === mode; b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    small(mode !== "salvar");
    $("ar-text").replaceChildren(); options("");
    if (mode === "salvar") return nextSave();
    if (mode === "mini") return newMini();
    G.s = A.army(); G.on = false; G.last = null; G.sel = -1; G.flip = false; draw(); horde();
    ask("Horda"); say("Seu exército espera a primeira onda."); main("Começar", newHorde);
  }
  MC.initArena = async function () {
    if (!S.board) {
      S.board = new MC.Board($("ar-board"), $("ar-arrowLayer"), { getGame: () => S.game, interactive: false, choosePromo: true, onMove: (a, b, p) => { const g = new Chess(S.game.fen()); if (R.busy || !g.move({ from: a, to: b, promotion: p || "q" })) return false; defend(a, b, p); return true; } });
      $("ar-modes").append(...Object.entries(MODES).map(([id, m]) => { const b = button("chip", m.name, () => MC.goTo("arena/" + id)); b.dataset.m = id; return b; }));
      MC.gridNav($("ar-grid"));
      drags($("ar-grid"));
    }
    const want = location.hash.split("/")[1], mode = Object.hasOwn(MODES, want || "") ? want : S.mode || "salvar";
    if (S.mode === mode && (mode !== "salvar" || S.data)) return; // back to what was going on
    if (mode === "salvar" && !S.data) {
      S.mode = "";
      say("Carregando posições…", "busy");
      try { const r = await fetch("data/puzzles/salvar.json"); if (!r.ok) throw new Error("HTTP " + r.status); S.data = await r.json(); }
      catch (e) { ask("Salve a posição"); say("Não foi possível carregar as posições. Verifique a internet e abra a tela de novo.", "err"); return; }
      if (!/^#arena/.test(location.hash) || (location.hash.split("/")[1] || "salvar") !== "salvar") return;
    }
    open(mode);
  };
})(window.MC);

"use strict";
// Evolução: profile and achievements, study diary.
(function (MC) {
  const $ = MC.$;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  // ---------- Perfil ----------
  const games = (p) => Object.values(p.pace).reduce((t, m) => t + m.n, 0), done = (l, p) => l.filter((x) => p.lessons[x.id]).length;
  // name, how, icon, how much is needed (a number, or a function), how much there is
  MC.ACHIEVEMENTS = [
    ["Primeira aula", "Conclua uma aula", "book", 1, (p) => Object.keys(p.lessons).length],
    ["Base sólida", "Conclua as aulas de Iniciante", "tower", () => MC.LESSONS.filter((l) => l.level === "Iniciante").length, (p) => done(MC.LESSONS.filter((l) => l.level === "Iniciante"), p)],
    ["Formado", "Conclua todas as aulas", "cap", () => MC.LESSONS.length, (p) => done(MC.LESSONS, p)],
    ["Autoconhecimento", "Faça o diagnóstico", "search", 1, (p) => +(!!p.diag && !!(p.diag.end || p.diag.areas))],
    ["Caçador de mates", "Acerte 10 mates em 1 de primeira", "target", 10, (p) => (p.themes.mateIn1 || { ok: 0 }).ok],
    ["Tático", "Resolva 50 puzzles", "swords", 50, (p) => p.stats.puzzlesSolved],
    ["Olhos fechados", "Acerte 20 visualizações", "eye", 20, (p) => p.stats.visSolved],
    ["Calculista", "Complete 10 linhas de cálculo", "chart", 10, (p) => p.stats.calcSolved],
    ["Autocrítico", "Revise 3 partidas", "repeat", 3, (p) => p.stats.gamesReviewed],
    ["Uma semana", "Chegue a uma sequência de 7 dias", "flame", 7, () => MC.profile.streak()],
    ["Apresentações feitas", "Termine o desafio das 5 partidas", "pawn", 5, (p) => (!p.test ? 0 : p.test.end ? 5 : Math.min(4, p.test.games.length))],
    ["Técnica de final", "Cumpra 5 finais com objetivo", "flag", 5, (p) => p.stats.goals],
    ["Meio caminho", "Vença o 4º andar da Torre Clássica", "steps", 4, (p) => p.tower.best],
    ["Dono da Torre", "Chegue ao topo da Torre Clássica", "crown", 6, (p) => (p.tower.tops ? 6 : Math.min(5, p.tower.best))],
    ["Olho tático", "Chegue ao topo da Torre da Tática", "hint", 6, (p) => (p.towers.tatica.tops ? 6 : Math.min(5, p.towers.tatica.best))],
    ["No ritmo", "Jogue 10 partidas com relógio de campeonato", "clock", 10, games],
    ["Campeão", "Vença um campeonato", "trophy", 1, (p) => Object.values(p.pace).reduce((t, m) => t + m.cups, 0)],
    ["Bom reflexo", "Acerte 100 perguntas em Reflexos", "bolt", 100, (p) => p.stats.drills],
    ["Palavra cumprida", "Alcance a meta do dia 10 vezes", "check", 10, (p) => Object.keys(p.hits).length],
    ["Quatro dígitos", "Alcance 1000 de Elo de treino", "gem", 1000, (p) => (p.elo.n ? p.elo.r : 0)],
  ].map(([name, how, icon, of, now]) => ({ name, how, icon, of: () => (typeof of === "number" ? of : of()), now }));

  MC.syncThemeUI = function () { $("pf-theme").checked = document.documentElement.getAttribute("data-theme") === "light"; };

  MC.syncSoundUI = function () {
    const s = MC.profile.get().settings;
    $("pf-voice").checked = s.voice;
    $("pf-speech").checked = s.speech;
    $("pf-music").checked = $("p-music").checked = s.music;
    $("pf-volume").value = s.volume;
  };
  function initSound() {
    MC.syncSoundUI();
    for (const k of ["voice", "speech", "music"]) $("pf-" + k).onchange = () => { MC.profile.set("settings." + k, $("pf-" + k).checked); MC.sound.apply(); };
    $("pf-volume").onchange = () => { MC.profile.set("settings.volume", +$("pf-volume").value); MC.sound.apply(); };
    $("pf-listen").onclick = () => {
      if (!MC.profile.get().settings.voice) { $("pf-voice").checked = true; $("pf-voice").onchange(); }
      MC.magno.tell(MC.profile.get().settings.speech && !MC.sound.canRead() ? "Este aparelho não tem uma voz em português instalada. Continuo no meu murmúrio." : "Calma. A posição não vai a lugar nenhum. Olhe outra vez.");
    };
    $("pf-mentor").checked = MC.profile.get().settings.mentor;
    $("pf-mentor").onchange = () => { MC.profile.set("settings.mentor", $("pf-mentor").checked); MC.magno.apply(); };
    $("pf-goal").value = MC.profile.get().items;
    $("pf-goal").onchange = () => MC.profile.set("items", +$("pf-goal").value);
  }

  // pieces, boards and backdrops; what is locked says how to earn it
  function renderLooks() {
    for (const [kind, box] of [["pieces", $("pf-pieces")], ["board", $("pf-boards")], ["backdrop", $("pf-backdrops")], ["palette", $("pf-palettes")]]) {
      box.replaceChildren(...MC.LOOKS[kind].map((x) => {
        const free = MC.habit.free(kind, x), on = MC.profile.get().settings[kind] === x.id, b = el("button", "item" + (on ? " on" : "")), t = el("span", "", x.name);
        if (!free) { b.append(MC.icon("lock")); t.append(el("small", "", x.need[0])); }
        b.append(t);
        b.disabled = !free;
        b.setAttribute("aria-pressed", on);
        b.onclick = () => { MC.look.choose(kind, x.id); MC.syncThemeUI(); renderLooks(); box.children[MC.LOOKS[kind].indexOf(x)].focus(); };
        return b;
      }));
    }
    $("pf-sample").replaceChildren(..."kqrbnp".split("").flatMap((t, i) => ["w", "b"].map((c, j) => { const d = el("div", "sq " + ((i + j) % 2 ? "d" : "l")); d.append(MC.piece(t, c)); return d; })));
  }

  // does the player come back, and remember? Only what there is already enough to tell
  function renderHabit() {
    const { back, reviews, week, usual } = MC.events.habit(), pct = (x) => `${Math.round((100 * x.ok) / x.n)}%`, rows = [
      ["Voltou no dia seguinte", back[1]], ["Voltou em até 7 dias", back[7]], ["Voltou em até 30 dias", back[30]], ["Acertos nas revisões, em 30 dias", reviews],
    ].filter(([, x]) => x.n).map(([k, x]) => [k, `${pct(x)} (${x.ok} de ${x.n})`]);
    if (week) rows.push(["Visitas em 7 dias", `${week}${usual === null ? "" : `, antes ${usual.toFixed(1).replace(".", ",")} por semana`}`]);
    $("pf-habit").replaceChildren(...rows.map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
    $("pf-habitn").textContent = rows.length ? "Conta depois de cada dia de estudo. A sequência mostra hábito; o que importa é voltar e lembrar. Estes números ficam só neste aparelho." : "Estude em dois dias diferentes para começar a medir.";
  }

  // done, right at the first try and mistakes, for each kind of exercise
  async function renderTally() {
    const L = MC.library, puzzles = new Set((await MC.puzzlesReady).map((p) => p.id));
    await L.load().catch(() => {}); // without it, every exercise is taken as still existing
    const saved = new Set(MC.srs.mistakes().map((m) => m.id));
    $("pf-tally").replaceChildren(...[
      ["Puzzles", MC.srs.tally("puzzle", (id) => puzzles.has(id)), () => MC.openPuzzles("", "erros")],
      ["Desafios e Biblioteca", MC.srs.tally("lib", (id) => !L.index || !!L.exById[id.slice(4)]), () => MC.openChallenges("erros")],
      ["Erros das suas partidas", MC.srs.tally("game", (id) => saved.has(id)), () => MC.openPuzzles("", "mistakes"), saved.size],
    ].map(([name, t, go, stock], i) => {
      const box = el("div", "done-kind"), dl = el("dl", "figures"), rows = [["Feitos", stock === undefined ? t.n : `${t.n} de ${Math.max(t.n, stock)}`]];
      if (t.tried) rows.push(["Certos de primeira", `${Math.round((100 * t.ok) / t.tried)}% (${t.ok} de ${t.tried})`]);
      if (t.n) rows.push(["Erros a recuperar", t.errors ? `${t.errors} (${t.due} para agora)` : 0], ["Erros recuperados", t.won]);
      dl.append(...rows.map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
      if (!t.n && !stock) {
        const [text, first] = [["Resolver o primeiro puzzle", () => MC.goTo("puzzles")], ["Fazer o primeiro desafio", () => MC.goTo("desafios")], ["Analisar uma partida sua", () => MC.goTo("revisao")]][i];
        box.append(el("h3", "", name), invite(text, first));
        return box;
      }
      box.append(el("h3", "", name), dl);
      const n = stock === undefined ? t.due : MC.srs.dueQueue(MC.srs.mistakes()).length; // a position of a game waits even before the first try
      if (n > 0) box.append(Object.assign(el("button", "", n === 1 ? "Rever 1 erro" : `Rever ${n} erros`), { onclick: go }));
      return box;
    }));
  }

  MC.initSettings = function () {
    const p = MC.profile.get();
    $("pf-name").value = p.name || "";
    $("pf-name").oninput = () => MC.profile.set("name", $("pf-name").value);
    MC.initBackup();
    MC.syncThemeUI();
    $("pf-theme").onchange = () => { MC.profile.toggleTheme(); MC.look.apply(); renderLooks(); };
    initSound();
    renderLooks();
    $("pf-letter").checked = p.settings.letter === "pixel";
    $("pf-letter").onchange = () => MC.look.choose("letter", $("pf-letter").checked ? "pixel" : "leitura");
    $("pf-tv").checked = p.settings.tv;
    $("pf-tv").onchange = () => MC.look.choose("tv", $("pf-tv").checked);
    $("pf-motion").checked = MC.motion.on();
    $("pf-motion").onchange = () => MC.setMotion($("pf-motion").checked);
    MC.motion.hold($("pf-reset"), "Zerar progresso", () => {
      if (!MC.keepCopy()) { $("pf-status").textContent = "Nada mudou: não há espaço para a cópia que permite desfazer. Baixe um backup e use \"Apagar todos os meus dados\"."; return; }
      MC.profile.reset();
      MC.srs.forget("");
      MC.events.clear();
      MC.keep.drop("play");
      MC.keep.drop("exam");
      MC.motion.apply(MC.profile.get().settings.motion);
      MC.initSettings();
      $("pf-status").textContent = "Progresso zerado. O diário, o nome e as preferências ficaram. Mudou de ideia? Use o botão de desfazer.";
      $("pf-undo").focus();
    });
    const copy = MC.keep.get("undo");
    $("pf-undo").hidden = !copy;
    if (copy) MC.motion.hold($("pf-undo"), `Desfazer: voltar ao progresso de ${new Date(copy.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`, () => {
      if (MC.undoCopy()) location.reload(); else $("pf-status").textContent = "O navegador não deixou desfazer. Nada mudou.";
    });
    $("pf-save").onclick = async () => { $("pf-status").textContent = await MC.saveBackup() ? "Backup baixado." : "O backup não foi salvo."; };

    MC.motion.hold($("pf-wipe"), "Apagar todos os meus dados", () => {
      if (!MC.wipe()) { $("pf-wiped").textContent = "O navegador não deixou apagar. Limpe os dados do site nas opções dele."; return; }
      history.replaceState(null, "", location.pathname);
      location.reload();
    });
  };

  // a row of zeros tells a beginner nothing: until there is something to count, an invitation
  const invite = (text, go) => Object.assign(el("button", "", text), { onclick: go });

  // ---- one month at a time: days of study and days off
  let month = 0; // 0 = this one, -1 = the one before
  function calendar() {
    const days = MC.profile.get().days, offs = MC.profile.chain().offs, now = new Date(), first = new Date(now.getFullYear(), now.getMonth() + month, 1), key = (d) => d.toLocaleDateString("en-CA");
    const t = $("pf-days"), week = el("tr"), rows = [], last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    for (let i = 0; i < 7; i++) { const d = new Date(2023, 0, 1 + i), th = el("th", "", d.toLocaleDateString("pt-BR", { weekday: "narrow" })); th.scope = "col"; th.setAttribute("aria-label", d.toLocaleDateString("pt-BR", { weekday: "long" })); week.append(th); }
    let n = 0;
    for (let i = 1 - first.getDay(); i <= last; i += 7) {
      const tr = el("tr");
      for (let k = i; k < i + 7; k++) {
        const td = el("td"), id = key(new Date(first.getFullYear(), first.getMonth(), k));
        if (k >= 1 && k <= last) {
          const what = days[id] ? "estudo" : offs.includes(id) ? "folga" : "";
          td.append(el("span", what + (id === key(now) ? " today" : ""), k));
          if (what || id === key(now)) td.setAttribute("aria-label", [k, what, id === key(now) ? "hoje" : ""].filter(Boolean).join(", "));
          if (what === "estudo") n++;
        }
        tr.append(td);
      }
      rows.push(tr);
    }
    t.replaceChildren(week, ...rows);
    const name = first.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    $("pf-month").textContent = name[0].toUpperCase() + name.slice(1);
    $("pf-run").textContent = `${n} ${n === 1 ? "dia" : "dias"} de estudo neste mês.`;
    $("pf-after").disabled = month === 0;
    $("pf-before").disabled = !Object.keys(days).some((d) => d < key(first));
    $("pf-before").onclick = () => { month--; calendar(); };
    $("pf-after").onclick = () => { month++; calendar(); };
  }

  MC.initPerfil = function () {
    const p = MC.profile.get(), s = p.stats;
    $("pf-test").textContent = p.test && p.test.end ? `Desafio do Magno: Elo estimado em ${p.test.r}.` : "Desafio do Magno: ainda não terminado.";
    $("pf-retest").textContent = !p.test ? "Fazer o desafio das 5 partidas" : p.test.end ? "Medir de novo" : "Continuar o desafio";
    $("pf-retest").onclick = MC.startTest;
    const xp = MC.profile.xp(), lv = MC.profile.level(xp);
    $("pf-level").textContent = `Nível ${lv}`;
    $("pf-orb").firstElementChild.textContent = lv;
    $("pf-orb").style.setProperty("--fill", (xp - 50 * (lv - 1) ** 2) / (50 * (2 * lv - 1)));
    $("pf-xp").textContent = `${xp} XP. Faltam ${50 * lv * lv - xp} para o nível ${lv + 1}.`;
    month = 0;
    calendar();
    $("pf-streak").textContent = MC.profile.streakText() + ".";
    $("pf-elo").textContent = p.elo.n ? `Elo de treino: ${p.elo.r} (${p.elo.n} resultado${p.elo.n > 1 ? "s" : ""})` : "Elo de treino: faça o Diagnóstico para estimar.";

    const rows = [
      ["Aulas concluídas", Object.keys(p.lessons).length, ` de ${MC.LESSONS.length}`],
      ["Visualizações certas", s.visSolved],
      ["Linhas calculadas", s.calcSolved],
      ["Partidas revisadas", s.gamesReviewed],
      ["Partidas jogadas", s.gamesPlayed],
      ["Finais com objetivo cumprido", s.goals],
      ["Acertos em Reflexos", s.drills],
      ["Acertos em Pensar e textos da Faculdade", s.think],
      ["Dias com a meta cumprida", Object.keys(p.hits).length],
    ].filter(([, v]) => v);
    $("pf-stats").replaceChildren(...rows.map(([k, v, of = ""]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v + of)); return d; }));
    $("pf-first").replaceChildren(...(rows.length ? [] : [el("p", "", "Tudo começa com um. Escolha o seu:"), invite("Fazer a primeira aula", () => MC.goTo("aulas")), invite("Resolver o primeiro puzzle", () => MC.goTo("puzzles")), invite("Jogar a primeira partida", () => MC.goTo("treino"))]));

    renderHabit();
    renderTally();

    const themes = $("pf-themes");
    themes.innerHTML = "";
    Object.entries(p.themes).sort(([, a], [, b]) => a.ok / a.n - b.ok / b.n)
      .forEach(([k, t]) => themes.appendChild(el("li", "", `${MC.THEMES[k]}: ${Math.round((100 * t.ok) / t.n)}% de primeira (${t.ok}/${t.n})`)));
    if (!themes.children.length) themes.appendChild(el("li", "", "Resolva puzzles para ver seus pontos fortes e fracos."));

    const ach = $("pf-ach");
    ach.innerHTML = "";
    const all = MC.ACHIEVEMENTS.map((x) => { const of = x.of(), now = Math.min(of, x.now(p)); return { ...x, of, now, got: now >= of }; });
    $("pf-achn").textContent = `${all.filter((x) => x.got).length} de ${all.length} conquistadas.`;
    // earned first, then the closest ones
    all.sort((x, y) => y.got - x.got || y.now / y.of - x.now / x.of).forEach((x) => {
      const li = el("li", x.got ? "got" : ""), t = el("div");
      t.append(el("b", "", x.name), el("small", "", x.how));
      if (!x.got && x.of > 1) { const m = el("span", "meter proven"), i = el("i"); i.style.setProperty("--v", (100 * x.now) / x.of); m.append(i); t.append(m); }
      li.append(MC.icon(x.icon), t, el("span", "count", x.got ? "Conquistada" : `${x.now} de ${x.of}`));
      ach.appendChild(li);
    });
  };

  // ---------- Diário ----------
  function renderDiary() {
    const box = $("dy-list");
    box.innerHTML = "";
    const list = MC.profile.get().diary;
    if (!list.length) box.appendChild(el("p", "note", "Nenhuma anotação ainda. Comece com uma frase sobre o último erro que você percebeu."));
    list.forEach((e) => {
      const card = el("article", "entry");
      const del = el("button", "chip danger");
      MC.motion.hold(del, "Excluir", () => { MC.profile.set("diary", MC.profile.get().diary.filter((x) => x !== e)); renderDiary(); });
      const head = el("div", "row");
      head.append(el("span", "meta", new Date(e.at).toLocaleString("pt-BR", { dateStyle: "medium", timeStyle: "short" })), del);
      card.append(head, el("p", "entry-text", e.text));
      box.appendChild(card);
    });
  }

  MC.initDiary = function () {
    $("dy-save").onclick = () => {
      const text = $("dy-text").value.trim();
      if (!text) { MC.fieldError($("dy-text"), "Escreva algo antes de salvar."); return; }
      const before = MC.profile.get().diary;
      if (!MC.profile.set("diary", [{ at: Date.now(), text }, ...before])) {
        MC.profile.set("diary", before);
        $("dy-status").textContent = "Não foi possível salvar: o navegador recusou o armazenamento. Copie o texto.";
        return;
      }
      $("dy-text").value = "";
      $("dy-status").textContent = "Salvo.";
      renderDiary();
    };
    renderDiary();
  };
})(window.MC);

"use strict";
// Coleção: what was won by playing. Medals of the Curso, blows, favourite piece, cards and opponents of the Torre. What is missing stays a dark shape.
(function (MC) {
  const $ = MC.$, W = MC.tower, G = MC.golpes;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`, button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const PIECES = [["n", "Cavalo"], ["b", "Bispo"], ["r", "Torre"], ["q", "Dama"], ["p", "Peão"], ["k", "Rei"]];
  // the drawing on the medal of each discipline
  const ON = { regras: "pawn", "rei-e-mate": "crown", principios: "star", "tatica-um": "target", mates: "flag", "tatica-dois": "swords", "finais-um": "steps", "aberturas-um": "book", peoes: "chart", "centro-pecas": "gem", "aberturas-dois": "repeat", combinacoes: "flame", planos: "eye", "ataque-defesa": "bolt", "finais-dois": "clock", competidor: "trophy" };

  function medals() {
    const list = MC.course.stages.flatMap((s, i) => s.courses.map((c) => ({ c, stage: i + 1, got: MC.course.passed(c) })));
    $("cl-medaln").textContent = `${list.filter((x) => x.got).length} de ${list.length}. Cada prova aprovada no Curso dá uma.`;
    $("cl-medals").replaceChildren(...list.map(({ c, stage, got }) => {
      const b = button("piece-of" + (got ? " got" : ""), "", () => MC.goTo("curso/" + c.id)), art = el("span", "medal");
      art.append(MC.badge(stage), MC.icon(ON[c.id] || "cap"));
      b.append(art, el("b", "", c.name), el("small", "", got ? "Aprovado" : "Falta a prova"));
      return b;
    }));
  }
  function blows() {
    const mine = MC.profile.get().moves;
    $("cl-blown").textContent = `${G.LIST.filter((g) => mine[g.id]).length} de ${G.LIST.length}. Entram quando você acerta numa partida de verdade.`;
    $("cl-blows").replaceChildren(...G.LIST.map((g) => {
      const m = mine[g.id], li = el("li", m ? "got" : ""), t = el("div"), row = el("div", "row");
      t.append(el("b", "", g.name), el("small", "", g.text + (m ? "" : " Ainda não.")));
      row.append(m ? button("chip", "Ver a posição", () => MC.openFenInAnalysis(m.fen)) : button("chip", "Aprender", () => MC.openConcept(g.concept)));
      if (m) t.append(el("small", "count", `${many(m.n, "vez", "vezes")}. A primeira: ${m.san}, em ${new Date(m.at).toLocaleDateString("pt-BR")}.`));
      t.append(row);
      li.append(MC.icon(m ? "check" : "lock"), t);
      return li;
    }));
  }
  function favourite() {
    const { type, xp } = MC.profile.get().fav;
    $("cl-fav").replaceChildren(...PIECES.map(([t, name]) => {
      const n = xp[t] || 0, r = G.rank(n), b = button("piece-of got" + (t === type ? " on" : ""), "", () => { MC.profile.set("fav.type", t === type ? "" : t); favourite(); $("cl-fav").querySelector(`[data-t="${t}"]`).focus(); }), sq = el("span", "sample-sq"), pc = MC.piece(t, "w"), next = G.RANKS[r + 1], m = el("span", "meter proven"), i = el("i");
      if (r) pc.classList.add("fav", "fav-" + r);
      i.style.setProperty("--v", next ? (100 * (n - G.RANKS[r][0])) / (next[0] - G.RANKS[r][0]) : 100);
      m.append(i); sq.append(pc); b.dataset.t = t; b.setAttribute("aria-pressed", t === type);
      b.append(sq, el("b", "", name), el("small", "", `${G.RANKS[r][1]}, ${n}${next ? ` de ${next[0]}` : ""} de experiência`), m);
      return b;
    }));
    $("cl-favnow").textContent = type ? `Sua peça favorita: ${PIECES.find((p) => p[0] === type)[1]}. Ela muda de visual nos seus tabuleiros de partida.` : "Escolha uma. Todas ganham experiência quando você joga, e a favorita mostra isso no tabuleiro.";
  }
  function cards() {
    const mine = MC.profile.get().cards, all = [...W.CARDS, ...W.SAINTS], tell = (c) => {
      const f = mine[c.id], box = $("cl-card");
      box.replaceChildren(el("b", "", f ? c.name : "Carta ainda não encontrada"), el("p", "", f ? c.text : `${W.KINDS[c.kind][0]}. ${c.kind === "bencao" ? "Os campeões aparecem depois do 2º andar." : "Procure nos baús e nas lojas da Torre."}`));
      if (f && c.kind === "estilo") box.append(el("p", "note", `Versões especiais: ${Object.entries(W.FOILS).map(([k, x]) => `${x.name} ${f.includes(k) ? "encontrada" : "falta"}`).join(", ")}.`));
    };
    $("cl-cardn").textContent = `${all.filter((c) => mine[c.id]).length} de ${all.length} cartas.`;
    $("cl-cards").replaceChildren(...all.map((c) => {
      const f = mine[c.id], b = button(`tcard album ${c.kind}${f ? "" : " missing"}${f && f.length ? " foil " + f[f.length - 1] : ""}`, "", () => tell(c));
      b.append(MC.cardArt(c.id)); b.setAttribute("aria-label", f ? c.name : `Carta de ${W.KINDS[c.kind][0]}, não encontrada`);
      return b;
    }));
  }
  function foes() {
    const mine = MC.profile.get().foes, met = (b) => mine[b.id] && mine[b.id].w + mine[b.id].d + mine[b.id].l, all = W.LIST.flatMap((t) => W.TOWERS[t].bots);
    const tell = (b, t) => {
      const f = mine[b.id], n = met(b), box = $("cl-foe"), told = W.story(b.id, mine), next = W.MET[told.length];
      box.replaceChildren(el("b", "", n ? b.name : "Adversário desconhecido"), el("p", "", n ? b.bio : `Mora na ${W.TOWERS[t].name}.`));
      if (!n) return;
      box.append(el("p", "", `${many(f.w, "vitória", "vitórias")} sua${f.w === 1 ? "" : "s"}, ${many(f.l, "derrota", "derrotas")}, ${many(f.d, "empate", "empates")}.${f.l && b.how ? ` Você já sabe: ${b.how}.` : ""}`), ...told.map((x) => el("p", "story", x)));
      if (next) box.append(el("p", "note", `${told.length ? "Mais" : "Vai contar"} algo depois de ${next} lutas. Vocês jogaram ${n}.`));
    };
    $("cl-foen").textContent = `${all.filter((b) => mine[b.id] && mine[b.id].w).length} vencidos, ${all.filter(met).length} conhecidos, de ${all.length}.`;
    $("cl-foes").replaceChildren(...W.LIST.flatMap((t) => {
      const row = el("div", "faces");
      row.append(...W.TOWERS[t].bots.map((b, i) => { const n = met(b), x = button("face" + (n ? "" : " missing") + (i === 5 ? " boss" : ""), "", () => tell(b, t)); x.append(MC.botFace(b.id)); if (n && mine[b.id].w) x.append(MC.icon("check")); x.setAttribute("aria-label", n ? `${b.name}${mine[b.id].w ? ", vencido" : ""}` : `${i === 5 ? "Chefe" : "Adversário"} desconhecido da ${W.TOWERS[t].name}`); return x; }));
      return [el("h3", "", W.TOWERS[t].name), row];
    }));
  }
  MC.initCollection = async function () {
    blows(); favourite(); cards(); foes();
    $("cl-stars").textContent = `Estrelas de objetivos extras: ${MC.profile.get().stats.stars}.`;
    try { await MC.library.load(); } catch (e) { $("cl-medaln").textContent = "Não foi possível carregar o Curso. Verifique a internet."; return; }
    medals();
  };
})(window.MC);

"use strict";
// Caderno do Magno: what repeats, the plan of the week, homework, what was overcome, the monthly bulletin, best moments and the card to share.
(function (MC) {
  const $ = MC.$, N = MC.notes;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const date = (at) => new Date(at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const note = (t) => el("p", "note", t);
  // the rows of a list, or a note while there is none
  const figures = (rows, empty) => { if (!rows.length) return note(empty); const dl = el("dl", "figures"); dl.append(...rows); return dl; };
  // opens what trains one kind of mistake
  const train = (k) => (k.theme ? MC.openPuzzles(k.theme) : MC.goTo("pensar/" + k.mode));
  const item = (title, small, go, count) => { const b = button("item", "", go), t = el("span", "", title); t.append(el("small", "", small)); b.append(t); if (count) b.append(el("span", "count", count)); return b; };
  // a position only to look at. move = {from, to} marks where it went; the board is then the one after the move
  MC.miniBoard = function (fen, move, flip) {
    const g = new Chess(fen), mv = move && g.move(move), grid = el("div", "mini-board");
    const order = [...MC.FILES].flatMap((f, x) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => ({ sq: f + r, x, r }))).sort((a, b) => (flip ? a.r - b.r || b.x - a.x : b.r - a.r || a.x - b.x));
    grid.append(...order.map(({ sq, x, r }) => { const s = el("span", ((x + r) % 2 ? "d" : "l") + (mv && sq === mv.from ? " from" : mv && sq === mv.to ? " to" : "")), p = g.get(sq); if (p) s.append(MC.piece(p.type, p.color)); return s; }));
    grid.setAttribute("aria-hidden", "true");
    return grid;
  };

  // a defect that is gone, with ceremony
  MC.celebrate = function (tag) {
    MC.effects.scene("stageEnd", "Erro aposentado", N.KIND[tag].name);
    MC.magno.tell(`${N.KIND[tag].name}: cinco partidas seguidas sem isso. Pode riscar do caderno. Fui eu que anotei, mas quem apagou foi você. A Torre do Caderno ganha um andar na próxima subida.`, { mood: "feliz", actions: [["Ver o andar novo", () => { MC.profile.set("towerAt", "caderno"); MC.goTo("torre"); }], ["Ver no caderno", () => MC.goTo("caderno")]] });
  };

  function week() {
    const list = N.week(), box = $("cm-week");
    box.replaceChildren(...list.map((w) => item(w.name, w.own ? `Aparece nas suas partidas. ${w.focus}` : w.focus, () => train(w), w.now >= w.of ? "Feito" : `${w.now} de ${w.of}`)));
    $("cm-weeknote").textContent = list.every((w) => w.now >= w.of) ? "Plano da semana cumprido. Segunda-feira tem outro." : "Oito acertos em cada treino. Vale até domingo.";
  }

  function defects() {
    const all = N.defects(), games = MC.profile.get().games.filter((g) => Number.isFinite(g.acc)).length, box = $("cm-defects");
    if (games < N.REPEAT) return box.replaceChildren(note(`Anoto um defeito só quando ele aparece em ${N.REPEAT} das últimas ${N.WINDOW} partidas. Analisadas até agora: ${games}.`), button("primary", "Jogar uma partida", MC.quickPlay));
    if (!all.length) return box.replaceChildren(note("Nada se repete nas últimas partidas. O caderno está limpo."));
    box.replaceChildren(...all.map((d) => {
      const e = el("div", "entry"), k = N.KIND[d.tag], row = el("div", "ctrl");
      row.append(button("", "Treinar", () => train(k)), button("", "Tarefa de casa", () => { N.give(d.tag); homework(); $("cm-task").scrollIntoView({ block: "center" }); }));
      e.append(el("b", "", `${k.name}: ${d.n} das últimas ${d.of} partidas`), note(k.focus), note("Partidas: " + d.games.map((g) => `${date(g.at)}${g.foe ? ` contra ${g.foe}` : ""}`).join("; ") + "."), row);
      return e;
    }));
  }

  function retired() {
    const r = Object.entries(MC.profile.get().retired).sort((a, b) => b[1] - a[1]);
    $("cm-retired").replaceChildren(figures(r.map(([t, at]) => { const d = el("div"); d.append(el("dt", "", N.KIND[t].name), el("dd", "", `desde ${date(at)}`)); return d; }), `Um defeito do caderno se aposenta depois de ${N.CLEAN} partidas seguidas sem ele.`));
  }

  function homework() {
    const h = N.homework(), box = $("cm-task"), tag = (N.defects()[0] || { tag: "indefesa" }).tag;
    if (!h) return box.replaceChildren(note("Um foco só, para as próximas cinco partidas analisadas. Valem as daqui e as que o Raio-X trouxer."), button("", `Aceitar: ${N.KIND[tag].name.toLowerCase()}`, () => { N.give(tag); homework(); }));
    const k = N.KIND[h.tag], marks = el("div", "marks");
    marks.append(...Array.from({ length: N.CLEAN }, (_, i) => { const g = h.games[i], m = el("span", g ? (g.ok ? "ok" : "err") : ""); if (g) m.append(MC.icon(g.ok ? "check" : "close")); return m; }));
    marks.setAttribute("role", "img");
    marks.setAttribute("aria-label", `${h.games.length} de ${N.CLEAN} partidas jogadas, ${h.clean} sem esse erro`);
    box.replaceChildren(el("b", "", k.focus), marks, note(h.done ? `Conferido: ${h.clean} de ${N.CLEAN} partidas sem "${k.name.toLowerCase()}".${h.clean >= 4 ? " Tarefa muito bem feita." : " Vale repetir o foco."}` : `${N.times(N.CLEAN - h.games.length, "partida", "partidas")} pela frente.`),
      button("", h.done ? "Nova tarefa" : "Trocar a tarefa", () => { MC.profile.set("task", null); homework(); }));
  }

  function lines() {
    const R = MC.reviewPlan, all = MC.profile.get().lines, box = $("cm-lines");
    if (!all.length) return box.replaceChildren(note("Na Revisão, aba Rival, guarde uma abertura de um adversário. Ela vira exercício aqui."), button("", "Preparar um rival", () => MC.goTo("revisao/rival")));
    box.replaceChildren(...all.map((l) => {
      const e = el("div", "entry"), row = el("div", "ctrl");
      row.append(button("", "Treinar", () => MC.trainList(R.items(l))), button("", "Remover", () => { R.dropLine(l); MC.sound.fx("back"); lines(); }));
      e.append(el("b", "", `${l.name}, contra ${l.rival}`), note(`Você de ${l.color === "w" ? "brancas" : "pretas"}: ${l.moves}`), row);
      return e;
    }));
  }

  function wants() {
    const all = N.intents(), sure = MC.profile.get().sure, row = (k, v) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; };
    $("cm-intents").replaceChildren(figures(all.map((x) => row(x.r.label, `${x.did} de ${x.n}`)), "Com o Magno ensinando durante a partida, ele pergunta o que você queria com um lance. Aqui fica quantas vezes o lance fez isso."));
    const names = { certeza: "Com certeza", acho: "Achando que sabia", chute: "No chute" }, rows = Object.keys(names).filter((k) => sure[k]).map((k) => row(names[k], `${sure[k].ok} de ${sure[k].n} certas`));
    $("cm-sure").replaceChildren(figures(rows, "Em alguns exercícios aparece a pergunta \"Quanta certeza você tem?\". Responder separa o que você sabe do que deu sorte."));
    const c = sure.certeza, g = sure.chute;
    $("cm-surenote").textContent = c && c.n >= 8 && c.ok / c.n < .6 ? "Você tem certeza em respostas que erra. Confira o adversário antes de fechar." : g && g.n >= 8 && g.ok / g.n > .6 ? "Seus chutes acertam bastante: você sabe mais do que pensa." : "";
  }

  function bulletin() {
    const b = N.bulletin(), box = $("cm-month"), ul = (t, l) => { const d = el("div"), u = el("ul", "tips"); u.append(...l.map((x) => el("li", "", x))); d.append(el("h3", "", t), u); return d; };
    if (b.short) return box.replaceChildren(note(`Faltam ${N.times(b.short, "partida analisada", "partidas analisadas")} neste mês para o boletim.`));
    const head = el("p", "", `${N.times(b.now.n, "partida", "partidas")} neste mês, com ${b.now.acc}% de precisão e ${b.now.bad.toFixed(1).replace(".", ",")} erros por partida.`);
    box.replaceChildren(head, ...(b.before.n < 3 ? [note("No mês que vem dá para comparar.")] : [...(b.up.length ? [ul("Melhorou", b.up)] : []), ...(b.down.length ? [ul("Pede atenção", b.down)] : []), ...(!b.up.length && !b.down.length ? [note("Parecido com o mês passado.")] : [])]));
  }

  function album() {
    const all = MC.profile.get().album;
    $("cm-album").replaceChildren(...(all.length ? all.slice(0, 9).map((a) => {
      const f = el("figure", "mini ok"), c = el("figcaption"), san = MC.sanOf(a.fen, a.uci);
      c.append(el("b", "", `${san}, ${MC.coach.LABELS[a.label].name.toLowerCase()}. `), `${date(a.at)}${a.foe ? ", contra " + a.foe : ""}. `, button("chip", "Abrir", () => MC.openFenInAnalysis(a.fen)));
      f.append(MC.miniBoard(a.fen, { from: a.uci.slice(0, 2), to: a.uci.slice(2, 4), promotion: a.uci[4] }, a.fen.split(" ")[1] === "b"), c);
      return f;
    }) : [note("Lances ótimos e brilhantes das suas partidas analisadas ficam guardados aqui.")]));
  }

  // ---------- card to share: drawn here, saved by the player; nothing is sent anywhere ----------
  function card() {
    const p = MC.profile.get(), css = getComputedStyle(document.documentElement), col = (k) => css.getPropertyValue(k).trim(), c = $("cm-canvas"), x = c.getContext("2d"), W = c.width, H = c.height;
    const r = MC.coach.report(p.games.slice(0, 20)), gone = Object.keys(p.retired), passed = Object.entries(p.exams).filter(([k, e]) => e.pass && MC.course.byId[k]).length;
    x.fillStyle = col("--surface"); x.fillRect(0, 0, W, H);
    x.fillStyle = col("--accent"); x.fillRect(0, 0, W, 16); x.fillRect(0, H - 16, W, 16);
    for (let i = 0; i < 8; i++) { x.fillStyle = col(i % 2 ? "--sq-dark" : "--sq-light"); x.fillRect(W - 96 - (i % 2) * 40, 60 + i * 60, 40, 60); }
    const say = (t, y, size, k, font = "--font-ui") => { x.fillStyle = col(k); x.font = `700 ${size}px ${col(font)}`; x.fillText(t, 64, y, W - 230); };
    say(p.name || "Meu xadrez", 130, 64, "--text", "--font-display");
    say(`Nível ${MC.profile.level(MC.profile.xp())}`, 190, 34, "--primary");
    const rows = [...(gone.length ? [`Aposentei: ${N.KIND[gone[gone.length - 1]].name.toLowerCase()}`] : []), ...(r.n >= 3 ? [`${r.acc}% de precisão nas últimas ${r.n} partidas`] : []), ...(passed ? [`${N.times(passed, "disciplina concluída", "disciplinas concluídas")}`] : []), ...(p.album.length ? [N.times(p.album.length, "lance de mestre guardado", "lances de mestre guardados")] : []), `${N.times(Object.keys(p.days).length, "dia", "dias")} de estudo`].slice(0, 4);
    rows.forEach((t, i) => say(t, 270 + i * 58, 32, "--text"));
    say("MagnumChess", H - 48, 28, "--text-2", "--font-display");
    c.setAttribute("aria-label", `Cartão: ${rows.join("; ")}`);
    return c;
  }

  MC.initNotebook = async function () {
    try { await MC.library.load(); } catch (e) { /* only the names of concepts and courses are missing */ }
    N.retire();
    week(); defects(); retired(); homework(); lines(); wants(); bulletin(); album();
    await document.fonts.ready;
    card();
    $("cm-lesson").onclick = () => MC.goTo("pensar/aula");
    $("cm-past").onclick = () => MC.goTo("pensar/antes");
    $("cm-save").onclick = () => card().toBlob((b) => MC.saveFile(b, "magnumchess-cartao.png"));
  };
})(window.MC);

"use strict";
// "Ouvir": Magno reads a topic or a lesson aloud, from recordings made by tools/voz.py. It never starts by itself, and each
// recording is only fetched when it is asked for; the service worker keeps it for the next time, with or without internet.
(function (MC) {
  const RATES = [1, 1.25, 1.5, .75];
  const R = { box: null, list: [], i: 0, audio: null, turn: 0 }; // what is being read now; turn: an older download must not start
  let have = null, rate = 0; // have: key -> hash of the text that was recorded

  const known = () => (have = have || fetch("data/magno/aulas.json").then((r) => (r.ok ? r.json() : {})).catch(() => { have = null; return {}; }));
  const label = (box, text, icon) => box.firstChild.replaceChildren(MC.icon(icon), text);
  const mark = (on) => { const p = R.list[R.i]; if (!p) return; p[1].classList.toggle("reading", on); if (!on) return; const d = p[1].closest("details"); if (d) d.open = true; p[1].scrollIntoView({ block: "nearest", behavior: MC.motion.on() ? "smooth" : "auto" }); };
  const alone = (on) => { MC.sound.duck(on); MC.magno.talk(on); };

  function stop() {
    R.turn++;
    if (R.audio) { R.audio.pause(); URL.revokeObjectURL(R.audio.src); R.audio = null; alone(false); }
    if (R.box) { mark(false); label(R.box, "Ouvir", "sound"); R.box.classList.remove("playing"); R.box = null; }
  }
  async function read(i) {
    if (R.audio) { URL.revokeObjectURL(R.audio.src); R.audio = null; }
    mark(false);
    if (i >= R.list.length) return stop();
    R.i = i;
    const id = ++R.turn, box = R.box;
    try {
      const r = await fetch(`assets/audio/aulas/${R.list[i][0]}.mp3`);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const blob = await r.blob();
      if (id !== R.turn) return;
      const a = (R.audio = new Audio(URL.createObjectURL(blob)));
      a.playbackRate = RATES[rate];
      a.volume = MC.profile.get().settings.volume / 100;
      a.onended = () => { if (id === R.turn) read(i + 1); };
      mark(true);
      await a.play();
      alone(true);
    } catch (e) {
      if (id !== R.turn) return;
      stop();
      label(box, "Sem conexão para ouvir. Tentar de novo", "alert");
    }
  }
  function toggle(box, parts) {
    if (R.box !== box) { stop(); MC.sound.hush(); R.box = box; R.list = parts; box.classList.add("playing"); label(box, "Pausar", "mute"); read(0); return; }
    if (!R.audio) return; // still arriving
    if (R.audio.paused) { R.audio.play(); label(box, "Pausar", "mute"); alone(true); }
    else { R.audio.pause(); label(box, "Continuar", "sound"); alone(false); }
  }

  MC.listen = {
    stop,
    // parts: [[key, element with the text]]. The buttons only appear when all of it was recorded
    async show(box, parts) {
      stop();
      box.hidden = true;
      const turn = (box.turn = (box.turn || 0) + 1), list = await known();
      if (turn !== box.turn || !parts.every(([k]) => list[k])) return;
      const b = document.createElement("button"), speed = document.createElement("button"), tell = () => { speed.textContent = `Velocidade ${String(RATES[rate]).replace(".", ",")}×`; };
      box.replaceChildren(b, speed);
      label(box, "Ouvir", "sound");
      b.onclick = () => toggle(box, parts);
      speed.onclick = () => { rate = (rate + 1) % RATES.length; if (R.audio) R.audio.playbackRate = RATES[rate]; tell(); };
      tell();
      box.hidden = false;
    },
  };
})(window.MC);

"use strict";
// Screens of the Biblioteca: list with filters, concept page and Desafios.
(function (MC) {
  const $ = MC.$, L = MC.library;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const NEAR = 50; // centipawns: a move this close to the best one is as good; short searches vary by about that much
  // Stockfish's opinion on a move outside the answer list. No answer in 6 s = not good.
  async function asGood(fen, after) {
    if (after.in_checkmate()) return true;
    const ask = (f) => Promise.race([MC.engine.analyze(f, { movetime: 400 }), new Promise((r) => setTimeout(r, 6000, {}))]);
    const uci = (await ask(fen)).bestmove, best = new Chess(fen);
    if (!uci || !best.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })) return false;
    if (best.fen() === after.fen()) return true;
    if (best.in_checkmate()) return false;
    // both seen with the opponent to move: the score of a position and the score after a move are not comparable
    const value = async (g) => { const top = g.in_draw() ? { cp: 0 } : (await ask(g.fen())).top; return top ? -MC.toWhiteCp(top, "w") : null; };
    const a = await value(best), b = await value(after);
    return a !== null && b !== null && a - b <= NEAR;
  }
  MC.asGood = asGood;
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const FAIL = "Não foi possível carregar a biblioteca. Verifique a internet e abra a tela de novo.";
  const STATES = { novo: "não iniciado", estudando: "em estudo", rever: "hora de rever", dominado: "dominado" };
  const DISC = { novo: "s0", estudando: "s1", rever: "s1", dominado: "s2" };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // ---------- One exercise on a board: move, square, choice, line (every move of a sequence, by heart) or order (its moves, shuffled) ----------
  // p = id prefix of the screen; onDone(ok, ms) runs when the exercise ends
  // E.onMiss, if set, runs after each wrong answer
  // test = one try, nothing revealed and nothing recorded here (Diagnóstico)
  function player(p, board, onDone, test) {
    const E = { x: null, game: new Chess(), step: 0, help: 0, failed: false, done: true, checking: false, t0: 0 };
    const say = (t, cls) => { $(p + "-status").textContent = t; $(p + "-dot").className = "dot " + cls; };
    const buttons = () => {
      if (test) return;
      $(p + "-hint").disabled = $(p + "-solve").disabled = E.done;
      $(p + "-solve").hidden = !!E.x.stars || (!E.done && !E.help && !E.failed); // first a try or a hint, then the answer; stars have a hint for each move and no line to show
    };

    const X = MC.explain, card = (list, mood) => MC.magno.card($(p + "-magno"), list, mood);
    const bar = () => { const b = $(p + "-bar"); if (b) { b.hidden = !E.x.line; b.firstElementChild.style.setProperty("--v", E.x.line ? (100 * E.step) / E.x.line.length : 0); } };
    const time = () => Math.min(Date.now() - E.t0, 300000); // a forgotten tab is not study time
    E.load = function (x) {
      if (!test && !E.done && (E.failed || E.help)) L.record(E.x, false, time()); // left after a miss: it still counts
      Object.assign(E, { x, game: x.stars ? L.solo(x.start) : L.game(x.start), step: 0, help: 0, failed: false, shown: false, done: false, checking: false, t0: Date.now(), slip: null });
      E.from = E.game.history().length; // moves that only set the position up
      Object.assign(board.opts, { getGame: () => E.game, interactive: x.kind === "move" || x.kind === "line" || x.kind === "stars", onMove: x.stars ? fetchStar : onMove, onSquare: x.kind === "square" ? onSquare : null });
      board.sel = board.hint = null;
      board.marks = [];
      board.stars = x.stars || [];
      board.flip = E.game.turn() === "b";
      board.setLastMove(null);
      board.setArrow(null);
      board.render();
      $(p + "-ask").textContent = x.ask;
      // the right option comes first in the file, so shuffle
      const order = x.kind === "choice" ? x.options.map((o, i) => ({ o, i, r: Math.random() })).sort((a, b) => a.r - b.r) : [];
      $(p + "-opts").replaceChildren(...order.map(({ o, i }) => { const b = button("item", o, () => choose(b, i)); b.dataset.i = i; return b; }));
      if (x.kind === "order") $(p + "-opts").replaceChildren(...x.line.map((s) => ({ s, r: Math.random() })).sort((a, b) => a.r - b.r).map(({ s }) => { const b = button("item", s, () => pickMove(b, s)); return b; }));
      $(p + "-opts").classList.toggle("moves", x.kind === "order");
      say(x.idea && p !== "li" ? "Pergunta sobre a ideia. O tabuleiro só ilustra." : { move: "Faça o lance no tabuleiro.", square: "Clique na casa.", choice: "Escolha uma resposta.", line: `Jogue os ${x.line && x.line.length} lances, um lado e depois o outro.`, order: "Clique nos lances, na ordem em que acontecem.", stars: "Toque na peça e depois na casa." }[x.kind], "busy");
      bar();
      buttons();
      certainty();
      if (!test) card(X.before(x, p === "li"), "pensa"); // in Desafios the name of the topic would give the answer away
    };
    // now and then, before the answer: is it knowledge or a guess? Answering is optional and changes no score
    function certainty() {
      const old = $(p + "-opts").parentNode.querySelector(".sure");
      if (old) old.remove();
      E.sure = "";
      if (test || p === "li" || Math.random() > 1 / 3) return; // the lesson keeps one question on the screen
      const box = el("div", "sure chips"), chips = [["certeza", "Tenho certeza"], ["acho", "Acho que sei"], ["chute", "Vou chutar"]].map(([k, t]) => { const b = button("chip", t, () => { E.sure = k; chips.forEach((c) => { c.classList.toggle("on", c === b); c.setAttribute("aria-pressed", c === b); }); }); b.setAttribute("aria-pressed", "false"); return b; });
      box.append(el("span", "note", "Quanta certeza você tem?"), ...chips);
      $(p + "-opts").before(box);
    }
    function weigh(ok) {
      if (!E.sure) return;
      const all = MC.profile.get().sure, s = all[E.sure] || { ok: 0, n: 0 };
      MC.profile.set("sure", { ...all, [E.sure]: { ok: s.ok + ok, n: s.n + 1 } });
      E.sure = "";
    }

    function endTest(ok, given = "") {
      E.done = true;
      board.opts.interactive = false;
      board.opts.onSquare = null;
      MC.sound.fx("step"); // the same for right and wrong
      onDone(ok, time(), given);
      return ok;
    }
    function miss(text, given) { if (test) return endTest(false, given); E.failed = true; buttons(); say(text, "err"); if (given) { E.slip = { missed: given, fen: E.game.fen(), want: wanted()[0] }; card(E.said = X.miss(E.x, E.slip.fen, given, E.slip.want), "pensa"); } MC.effects.answer(board, false); if (E.onMiss) E.onMiss(); return false; }

    function finish(late, given) {
      if (test) return endTest(true, given);
      const ok = !E.failed && !E.help;
      E.done = true;
      if (!E.shown) MC.effects.answer(board, true);
      board.opts.interactive = false;
      board.opts.onSquare = null;
      board.hint = null;
      board.setArrow(null);
      board.render();
      weigh(ok);
      const r = L.record(E.x, ok, time());
      const again = E.x.puzzle || E.x.step || E.x.stars ? "" : !r.counted ? " Já contou: a próxima revisão vale de novo." : r.days ? ` Volta em ${plural(r.days, "dia", "dias")}.` : " Fica marcado para rever.";
      say(`${ok ? "Certo!" : late ? "O tempo acabou." : E.shown || E.help ? "Resposta mostrada ou com ajuda." : "Agora sim!"}${again}`, ok ? "ok" : "");
      card(X.after(E.x, { ...E.slip, played: E.x.kind === "move" ? E.game.history().slice(E.from) : null }), ok ? "feliz" : "calmo");
      buttons();
      onDone(ok, time());
      return true;
    }

    const wanted = () => (E.x.line ? [E.x.line[E.step]] : E.x.kind !== "move" ? [E.x.kind === "choice" ? E.x.options[E.x.right] : ""] : E.step ? [E.x.then[E.step * 2 - 1]] : E.x.accept);
    // one more move of a line is on the board: say what it does, then wait for the next
    function along(before, mv) {
      board.setLastMove(mv);
      E.step++;
      board.setArrow(null);
      board.setHint(null);
      bar();
      if (E.step === E.x.line.length) return finish();
      MC.sound.fx("step");
      say(`${E.step} de ${E.x.line.length}. ${MC.tellMove(before, mv.san)}`, "busy");
      return true;
    }
    // a move of the line that comes later is not a mistake of idea, only of order
    const later = (san) => E.x.kind === "line" && E.x.line.slice(E.step).includes(san);
    function pickMove(b, san) {
      if (E.done) return;
      if (san !== wanted()[0]) { miss(`${san} não é o ${E.step + 1}º lance. Tente outro.`, san); return; }
      const before = new Chess(E.game.fen());
      b.disabled = true;
      b.classList.add("on");
      b.append(el("span", "count", `${E.step + 1}º`));
      along(before, E.game.move(san));
    }
    function advance(given) { // after a right move: play the reply, or end
      const reply = E.x.then[E.step * 2];
      if (E.game.in_checkmate() || !reply) return finish(false, given);
      board.setLastMove(E.game.move(reply));
      E.step++;
      board.setArrow(null);
      board.setHint(null);
      say(`Certo. A resposta foi ${reply}. Continue.`, "busy");
      return true;
    }
    function onMove(from, to, promotion) {
      if (E.done || E.checking) return false;
      const fen = E.game.fen(), mv = E.game.move({ from, to, promotion });
      if (!mv) return false;
      if (!wanted().includes(mv.san) && !(E.game.in_checkmate() && wanted()[0].endsWith("#"))) {
        const after = new Chess(E.game.fen());
        E.game.undo();
        if (later(mv.san)) { say(`${mv.san} faz parte da sequência, mas vem depois. Não contou como erro.`, "busy"); return false; }
        if (E.x.line) return miss(`${mv.san} não é o ${E.step + 1}º lance. Tente de novo.`, mv.san);
        if (E.x.rule || E.x.puzzle) return miss(`${mv.san} não é a resposta. Tente de novo.`, mv.san); // these have a single answer
        judge(fen, mv.san, after);
        return false;
      }
      if (E.x.line) return along(new Chess(fen), mv);
      board.setLastMove(mv);
      return advance(mv.san);
    }
    // stars: every move of the piece is good; the last star ends it
    function fetchStar(from, to) {
      if (E.done) return false;
      const mv = E.game.moves({ square: from, verbose: true }).find((m) => m.to === to);
      if (!mv) return false;
      E.game.move(mv);
      const fen = E.game.fen().split(" ");
      fen[1] = "w"; fen[3] = "-"; // no opponent: the turn comes back
      E.game = L.solo(fen.join(" "));
      E.step++;
      board.setLastMove(mv);
      board.setArrow(null);
      board.hint = null;
      const n = board.stars.length;
      board.stars = board.stars.filter((s) => s !== to);
      if (!board.stars.length) return finish();
      if (board.stars.length < n) MC.sound.fx("combo");
      say(board.stars.length === 1 ? "Falta uma estrela." : `Faltam ${board.stars.length} estrelas.`, "busy");
      return true;
    }
    // a good move that is not the answer must not count as a mistake
    async function judge(fen, san, after) {
      const x = E.x;
      E.checking = true;
      say(`Conferindo ${san}…`, "busy");
      MC.magno.think(true);
      const good = await asGood(fen, after).catch(() => false);
      MC.magno.think(false);
      if (E.x !== x || !E.checking) return; // another exercise was opened
      E.checking = false;
      if (E.done || E.game.fen() !== fen) return; // the answer was shown meanwhile
      if (good) say(`${san} também é um bom lance, mas o exercício pede outra ideia. Não contou como erro.`, "busy");
      else miss(`${san} não é a resposta. Tente de novo.`, san);
    }
    function onSquare(sq) {
      if (E.done) return;
      if (!E.x.squares.includes(sq)) return miss(`${sq} não é a casa pedida. Tente de novo.`, sq);
      board.marks = E.x.squares;
      finish(false, sq);
    }
    function choose(b, i) {
      if (E.done) return;
      if (test) { endTest(i === E.x.right, E.x.options[i]); return; }
      if (i !== E.x.right) { b.disabled = true; b.append(MC.icon("close")); miss("Não é essa. Tente de novo.", E.x.options[i]); return; }
      mark();
      finish();
    }
    function mark() { $(p + "-opts").querySelectorAll("button").forEach((b) => { const right = +b.dataset.i === E.x.right; b.classList.toggle("on", right); b.disabled = !right; if (right) b.appendChild(MC.icon("check")); }); }

    E.hint = function () {
      if (E.done) return; // also before the first exercise arrives
      E.help++; buttons();
      if (E.x.kind === "choice") {
        const wrong = [...$(p + "-opts").children].filter((b) => !b.disabled && +b.dataset.i !== E.x.right);
        if (wrong.length > 1) { wrong[0].disabled = true; say("Uma opção errada saiu da lista.", "busy"); } else E.solve();
      } else if (E.x.kind === "square") {
        if (E.help > 1) E.solve(); else say(`Procure na coluna ${E.x.squares[0][0]}.`, "busy");
      } else if (E.x.kind === "order") {
        const b = [...$(p + "-opts").children].find((x) => !x.disabled && x.firstChild.textContent === wanted()[0]);
        b.focus();
        say(`O ${E.step + 1}º lance é ${wanted()[0]}.`, "busy");
      } else {
        const mv = E.x.stars ? L.route(E.game.fen(), board.stars)[0] : E.game.moves({ verbose: true }).find((m) => m.san === wanted()[0]);
        if (board.hint === mv.from) { board.setArrow(mv.from + mv.to); say("Dica: este é o lance.", "busy"); }
        else { board.setHint(mv.from); say("Dica: mova esta peça.", "busy"); }
      }
    };
    E.solve = function (late) {
      if (E.done) return;
      E.failed = E.shown = true;
      if (E.x.kind === "choice") mark();
      else if (E.x.kind === "square") board.marks = E.x.squares;
      else if (E.x.line) { E.x.line.slice(E.step).forEach((s) => board.setLastMove(E.game.move(s))); E.step = E.x.line.length; bar(); $(p + "-opts").replaceChildren(); }
      else [wanted()[0], ...E.x.then.slice(E.step * 2)].forEach((s) => board.setLastMove(E.game.move(s)));
      finish(late);
    };
    E.skip = () => { if (!E.done) endTest(false); };
    if (test) return E;
    $(p + "-hint").onclick = E.hint;
    $(p + "-solve").onclick = () => E.solve();
    return E;
  }
  MC.exercisePlayer = player;

  // ---------- List ----------
  const FIELDS = ["module", "level", "type", "piece", "state"];

  function conceptItem(c, srs) {
    const st = L.state(c, srs), b = button("item", "", () => MC.openTopic(c.id)), t = el("span", "", c.name);
    t.appendChild(el("small", "", `${c.intl}, ${L.index.levels[c.level - 1].toLowerCase()}`));
    b.append(el("span", "disc " + DISC[st]), t);
    if (st === "rever") b.append(el("span", "count", "rever"));
    b.setAttribute("aria-label", `${c.name}, ${c.intl}, ${L.index.levels[c.level - 1]}: ${STATES[st]}`);
    return b;
  }

  MC.conceptItem = conceptItem;

  function renderList() {
    const f = Object.fromEntries(FIELDS.map((k) => [k, $("bi-" + k).value]));
    f.q = $("bi-q").value;
    const hits = L.search(f), srs = MC.srs.all(), filtered = Object.values(f).some(Boolean);
    $("bi-count").textContent = hits.length ? plural(hits.length, "conceito", "conceitos") : "Nada encontrado. Tente outra palavra ou limpe os filtros.";
    $("bi-clear").hidden = !filtered;
    if (f.q.trim()) { // by relevance, not by module
      $("bi-list").replaceChildren(...hits.map((c) => conceptItem(c, srs)));
      return;
    }
    $("bi-list").replaceChildren(...L.index.modules.map((m) => {
      const list = hits.filter((c) => c.module === m);
      if (!list.length) return null;
      const d = el("details"), s = el("summary", "", m.title), box = el("div");
      s.appendChild(el("span", "note", `${list.filter((c) => L.state(c, srs) === "dominado").length} de ${list.length} dominados`));
      Object.entries(m.subs).forEach(([id, title]) => {
        const sub = list.filter((c) => c.sub === id);
        if (sub.length) box.append(el("h2", "list-title", title), ...sub.map((c) => conceptItem(c, srs)));
      });
      d.open = filtered;
      d.append(s, box);
      return d;
    }).filter(Boolean));
  }

  function renderNext() {
    const s = L.suggest(), box = $("bi-next");
    box.hidden = !s;
    if (!s) return;
    box.replaceChildren(el("p", "note", s.why), button("primary", s.c.name, () => MC.openConcept(s.c.id)));
  }

  // what each book taught, in our words, and the concepts that came from it
  function renderBooks() {
    $("bi-books").replaceChildren(...MC.course.books.map((b) => {
      const d = el("details"), box = el("div"), chips = el("div", "chips");
      chips.append(...links(b.concepts));
      box.append(el("p", "note", b.author), el("p", "", b.learned), chips);
      d.append(el("summary", "", b.title), box);
      return d;
    }));
  }

  function renderProgress() {
    const lib = MC.profile.get().library, srs = MC.srs.all(), sum = (list, k) => list.reduce((t, c) => t + ((lib[c.id] || {})[k] || 0), 0);
    $("bi-stats").replaceChildren(...L.index.modules.map((m) => {
      const list = L.all.filter((c) => c.module === m), n = sum(list, "n"), d = el("div");
      const done = list.filter((c) => L.state(c, srs) === "dominado").length;
      d.append(el("dt", "", m.title), el("dd", "", `${done}/${list.length} dominados` + (n ? `, ${Math.round((100 * sum(list, "ok")) / n)}% de acerto, ${Math.max(1, Math.round(sum(list, "ms") / 60000))} min` : "")));
      return d;
    }));
    const weak = L.all.filter((c) => lib[c.id] && lib[c.id].ok < lib[c.id].n).sort((a, b) => lib[a.id].ok / lib[a.id].n - lib[b.id].ok / lib[b.id].n).slice(0, 5);
    $("bi-weak").replaceChildren(...(weak.length ? weak.map((c) => conceptItem(c, srs)) : [el("p", "note", "Os conceitos em que você errar aparecem aqui.")]));
    const log = MC.profile.get().libLog.slice(0, 10).map((e) => ({ e, c: (L.exById[e.ex] || {}).concept })).filter((r) => r.c);
    $("bi-log").replaceChildren(...log.map(({ e, c }) => el("li", "", `${new Date(e.at).toLocaleDateString("pt-BR")}: ${c.name}, ${e.ok ? "certo" : "errado"}`)));
  }

  MC.initLibrary = async function () {
    if (!L.index) MC.motion.skeleton($("bi-list"), 5);
    $("bi-list").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("bi-list").replaceChildren(el("p", "note", FAIL)); return; }
    if ($("bi-module").options.length === 1) {
      const add = (id, pairs) => pairs.forEach(([v, t]) => $(id).add(new Option(t, v)));
      add("bi-module", L.index.modules.map((m) => [m.id, m.title]));
      add("bi-level", L.index.levels.map((t, i) => [i + 1, t]));
      add("bi-type", [...new Set(L.all.map((c) => c.type))].sort((a, b) => a.localeCompare(b, "pt")).map((t) => [t, t[0].toUpperCase() + t.slice(1)]));
      add("bi-piece", Object.entries(L.PIECES).map(([v, t]) => [v, t[0].toUpperCase() + t.slice(1)]));
      add("bi-state", Object.entries(STATES).map(([v, t]) => [v, t[0].toUpperCase() + t.slice(1)]));
      FIELDS.forEach((k) => ($("bi-" + k).onchange = renderList));
      $("bi-q").oninput = renderList;
      $("bi-clear").onclick = () => { [...FIELDS, "q"].forEach((k) => ($("bi-" + k).value = "")); renderList(); $("bi-q").focus(); };
    }
    renderNext();
    renderBooks();
    renderList();
    renderProgress();
  };

  // ---------- Concept page: only for reading. What is done is in the lesson (unit-ui.js) ----------
  function links(ids) { return ids.map((id) => button("chip", L.byId[id].name, () => MC.openConcept(id))); }

  MC.openConcept = function (id) { MC.goTo("biblioteca/" + id); };

  MC.initConcept = async function () {
    const id = location.hash.split("/")[1];
    $("co-def").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("co-def").textContent = FAIL; return; }
    if (location.hash.split("/")[1] !== id) return; // left while loading
    const c = L.byId[id];
    $("co-body").hidden = $("co-course").hidden = !c;
    if (!c) { $("co-listen").hidden = true; $("co-name").textContent = "Conceito não encontrado"; $("co-def").textContent = "Este endereço não existe na Biblioteca. Volte à lista e use a busca."; return; }
    document.title = c.name + " | MagnumChess";
    $("co-name").textContent = c.name;
    $("co-def").textContent = c.def;
    $("co-course").textContent = `${c.course.name}: ${c.course.concepts.indexOf(c) + 1} de ${c.course.concepts.length}`;
    $("co-course").onclick = () => MC.goTo("curso/" + c.course.id);
    $("co-meta").textContent = `${c.module.title}, ${c.module.subs[c.sub].toLowerCase()}. Dificuldade: ${L.index.levels[c.level - 1].toLowerCase()}. Tipo: ${c.type}.`;
    $("co-names").textContent = `Nome internacional: ${c.intl}.` + (c.aka.length ? ` Também chamado de: ${c.aka.join(", ")}.` : "");
    $("co-why").textContent = c.why;
    $("co-how").textContent = c.how;
    $("co-pass").replaceChildren(...c.steps.map((t) => el("li", "", t)));
    $("co-mistakes").textContent = c.mistakes;
    // theory with an example of the student's own
    const mine = MC.srs.mistakes().find((m) => m.concept === c.id && m.played), own = $("co-own");
    own.hidden = !mine;
    if (mine) own.replaceChildren(el("h2", "", "Um exemplo seu"), MC.miniBoard(mine.fen, null, mine.fen.split(" ")[1] === "b"), el("p", "", `Em ${new Date(mine.at).toLocaleDateString("pt-BR")}, nesta posição, você jogou ${MC.sanOf(mine.fen, mine.played)}. ${MC.coach.why(mine.fen, mine.solution[0], MC.fenAfter(mine.fen, mine.played), mine.reply || null).text}`), button("", "Resolver agora", () => MC.redoMistakes([mine])));
    MC.listen.show($("co-listen"), ["def", "how", "mistakes", "why"].map((k) => [`${c.id}-${k}`, $("co-" + k)]));
    $("co-summary").replaceChildren(...c.summary.map((t) => el("li", "", t)));
    $("co-requires").replaceChildren(...(c.requires.length ? links(c.requires) : [el("p", "note", "Nenhum. Pode começar por aqui.")]));
    $("co-related").replaceChildren(...links(c.related));
    const more = [], extra = L.exercises.filter((x) => x.concept === c && !x.drill && !c.path.includes(x)), comp = extra.length && MC.skills.list.find((k) => k.concepts.includes(c.id));
    if (comp) more.push(button("", "Mais exercícios em Desafios", () => MC.openChallenges("c:" + comp.id)));
    if (c.lesson) more.push(button("", "Fazer a aula", () => MC.openLesson(c.lesson)));
    if (c.theme) more.push(button("", "Puzzles deste tema", () => MC.openPuzzles(c.theme)));
    if (c.opening) more.push(button("", "Ver na árvore de aberturas", () => MC.openOpening(c.opening)));
    const e = c.examples[0], base = e.game ? L.index.games[e.game].moves.split(" ").slice(0, e.ply).join(" ") : e.start;
    more.push(button("", "Abrir o exemplo na Análise", () => MC.openFenInAnalysis(L.game(base).fen())));
    $("co-more").replaceChildren(...more);
    const st = L.state(c), p = MC.profile.get().library[c.id];
    $("co-do").textContent = st === "novo" ? "Fazer a lição" : "Refazer a lição";
    $("co-do").onclick = () => MC.openTopic(c.id);
    $("co-state").textContent = `Situação: ${STATES[st]}.` + (p ? ` Acertos de primeira: ${p.ok} de ${p.n}.` : "");
  };

  // 1 to 9 answer, Enter goes on: in the topics, in Desafios and in the exams
  document.addEventListener("keydown", (e) => {
    const on = document.querySelector(".section.on"), [p, go] = { "tab-licao": ["li", "li-go"], "tab-desafios": ["de", "de-new"], "tab-prova": ["pr"] }[on && on.id] || [];
    if (!p || e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.target.closest("input, select, textarea, dialog, .board")) return;
    const opts = $(p + "-opts");
    if (/^[1-9]$/.test(e.key)) { const b = opts.children[e.key - 1]; if (b) { e.preventDefault(); b.click(); } }
    else if (e.key === "Enter" && go && (!e.target.closest("button, a, summary") || opts.contains(e.target)) && !$(go).disabled && $(go).offsetParent && (p === "li" || (D.ex && D.ex.done))) { e.preventDefault(); $(go).click(); }
  });

  // ---------- Desafios ----------
  const D = { board: null, ex: null, x: null, puzzles: [], run: null, left: 0, timer: 0 };
  const SECONDS = [30, 45, 60, 90, 120]; // by level of the exercise

  const same = (x) => !!D.x && x.id === D.x.id;
  // at the level the student is ready for; half the time from the Biblioteca, so the puzzles do not hide it
  function nearest(list, level) {
    const kind = Math.random() < 0.5, part = list.filter((x) => !!x.puzzle === kind), from = part.length ? part : list;
    const gap = Math.min(...from.map((x) => Math.abs(x.level - level))), best = from.filter((x) => Math.abs(x.level - level) === gap);
    return best[(Math.random() * best.length) | 0];
  }
  // ---- against the clock: running out of time is a miss, and the answer also measures "Gestão de tempo"
  const showClock = () => { $("de-clock").lastElementChild.textContent = `${Math.floor(D.left / 60)}:${String(D.left % 60).padStart(2, "0")}`; };
  function stopClock() { clearInterval(D.timer); D.timer = 0; }
  function startClock() {
    stopClock();
    const on = $("de-timed").checked && !!D.x && !D.run;
    $("de-clock").hidden = !on;
    if (!on) return;
    D.left = SECONDS[D.x.level - 1];
    showClock();
    D.timer = setInterval(() => {
      if (!$("tab-desafios").classList.contains("on") || document.hidden) return; // another screen: paused
      D.left--;
      showClock();
      if (D.left <= 0) D.ex.solve(true);
    }, 1000);
  }

  // ---- integrated: one position in steps
  function newRun() {
    const max = +$("de-level").value, done = new Set(MC.profile.get().evid.map((e) => e.id));
    const pool = L.integrated.filter((g) => !max || g.level <= max), fresh = pool.filter((g) => !done.has(g.steps[0].id));
    const from = fresh.length ? fresh : pool.length > 1 && D.run ? pool.filter((g) => g !== D.run.g) : pool;
    if (!from.length) return false;
    D.run = { g: from[(Math.random() * from.length) | 0], i: -1, ok: [] };
    $("de-info").textContent = `${plural(pool.length, "posição", "posições")} neste filtro, ${fresh.length} ainda não ${fresh.length === 1 ? "feita" : "feitas"}.`;
    $("de-help").hidden = false;
    $("de-study").hidden = true;
    nextStep();
    return true;
  }
  function nextStep() {
    const r = D.run;
    D.x = r.g.steps[++r.i];
    D.ex.load(D.x);
    $("de-ask").textContent = `Etapa ${r.i + 1} de ${r.g.steps.length}. ${D.x.ask}`;
    $("de-new").textContent = "Próxima etapa";
    $("de-new").disabled = true;
    MC.sound.fx("step");
    startClock();
  }
  function endStep(ok) {
    const r = D.run, last = r.i === r.g.steps.length - 1;
    r.ok.push(ok);
    $("de-new").disabled = false;
    if (!last) return;
    $("de-new").textContent = "Nova posição";
    MC.effects.scene("done", "Posição resolvida", `${r.ok.filter(Boolean).length} de ${r.ok.length} etapas de primeira`);
    const failed = r.g.steps.filter((s, i) => !r.ok[i]).map((s) => MC.skills.byId[s.comp]);
    $("de-result").replaceChildren(el("h2", "", `${r.ok.filter(Boolean).length} de ${r.ok.length} etapas certas de primeira`),
      el("p", "note", failed.length ? "A posição travou nestas competências. Abra uma para treinar:" : "Você resolveu a posição inteira."),
      ...failed.map((c) => MC.skillItem(c)));
  }

  function advanceChallenge() { if (D.run && D.run.i < D.run.g.steps.length - 1) nextStep(); else if (!MC.review.next()) nextChallenge(); }
  function nextChallenge() {
    const steps = $("de-task").value === "i";
    $("de-result").replaceChildren();
    $("de-timed").disabled = steps;
    $("de-new").disabled = false;
    if (steps && newRun()) return;
    D.run = null;
    $("de-new").textContent = "Novo desafio";
    pickChallenge();
    startClock();
  }
  function pickChallenge() {
    const task = $("de-task").value, skill = task.startsWith("c:") && MC.skills.byId[task.slice(2)];
    const pool = task === "i" ? [] : skill ? MC.skills.pool(skill, +$("de-level").value, D.puzzles) : task === "rever" ? L.review() : task.startsWith("d:") ? MC.course.due(MC.course.byId[task.slice(2)]) : task === "erros" ? L.errors() : L.pool(task === "" ? null : +task, +$("de-level").value, D.puzzles);
    const fresh = pool.filter((x) => !same(x) && (x.puzzle ? !MC.srs.state(x.id) : L.counts(x)));
    const from = fresh.length ? fresh : pool.filter((x) => pool.length === 1 || !same(x));
    const empty = !from.length;
    $("de-help").hidden = empty;
    $("de-info").textContent = empty ? "" : MC.review.label() || `${plural(pool.length, "exercício", "exercícios")} neste filtro, ${fresh.length} para contar agora.`;
    if (empty) {
      MC.magno.card($("de-magno"));
      D.x = null;
      D.board.opts.interactive = false;
      D.board.opts.onSquare = null;
      $("de-opts").replaceChildren();
      $("de-study").hidden = true;
      $("de-ask").textContent = task === "rever" || task.startsWith("d:") ? "Nada para rever agora. Escolha um tipo de desafio." : task === "erros" ? "Nenhum erro para rever agora. O que você acertou hoje volta em outro dia, para confirmar." : "Nenhum exercício com este filtro. Aumente a dificuldade.";
      $("de-status").textContent = "";
      $("de-dot").className = "dot";
      return;
    }
    const cap = MC.ratingLevel(MC.profile.get().elo.r) + 1, fit = +$("de-level").value ? from : from.filter((x) => !x.puzzle || x.level <= cap); // no level chosen: nothing far above the player
    D.x = skill ? nearest(from, MC.skills.target(skill)) : MC.pickOne(fit.length ? fit : from);
    if (D.x.puzzle) D.x = L.fromPuzzle(D.x.puzzle, D.x.task ?? L.taskOf(D.x.puzzle)); // only the chosen one is converted
    D.ex.load(D.x);
    $("de-study").hidden = true; // the concept name would give the answer away
  }

  // the review of one course, opened from the trail: an entry of its own while it is in use
  function reviewOf(task) {
    const old = $("de-task").querySelector('[value^="d:"]');
    if (old) old.remove();
    $("de-task").add(new Option("Rever: " + MC.course.byId[task.slice(2)].name, task), 1);
  }
  MC.openChallenges = async function (task) { MC.review.stop(); MC.goTo("desafios"); await MC.initChallenges(); if (L.index) { if (task.startsWith("d:")) reviewOf(task); $("de-task").value = task; nextChallenge(); } };

  let starting = null;
  MC.initChallenges = function () { return (starting = starting || startChallenges()); };
  async function startChallenges() {
    D.board = D.board || new MC.Board($("de-board"), $("de-arrowLayer"), { getGame: () => new Chess(), interactive: false, choosePromo: true });
    D.board.render();
    $("de-ask").textContent = "Carregando desafios…";
    try { await L.load(); } catch (e) { starting = null; $("de-ask").textContent = FAIL; return; }
    D.puzzles = await MC.puzzlesReady;
    D.ex = player("de", D.board, (ok) => {
      if (D.run) { endStep(ok); return; }
      if (D.timer) { stopClock(); MC.profile.evidence({ id: "t:" + D.x.id, ok, by: "puz", d: D.x.level, t: ["relogio"] }); }
      const c = D.x.concept;
      $("de-study").hidden = !c;
      if (c) { $("de-study").textContent = "Estudar: " + c.name; $("de-study").onclick = () => MC.openConcept(c.id); }
    });
    L.index.challenges.forEach((t, i) => $("de-task").add(new Option(t, i)));
    const group = document.createElement("optgroup");
    group.label = "Por competência, no seu ponto";
    group.append(...MC.skills.list.filter(MC.skills.measurable).map((c) => new Option(c.name, "c:" + c.id)));
    $("de-task").appendChild(group);
    L.index.levels.forEach((t, i) => $("de-level").add(new Option("Até " + t.toLowerCase(), i + 1)));
    $("de-task").onchange = $("de-level").onchange = $("de-timed").onchange = () => { MC.review.stop(); nextChallenge(); };
    $("de-new").onclick = advanceChallenge;
    nextChallenge();
  }
})(window.MC);

"use strict";
// Screens of the competencies: panel with the 15 and one page for each.
(function (MC) {
  const $ = MC.$, S = MC.skills, L = MC.library;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const open = (c) => MC.goTo("competencias/" + c.id);
  const train = (c) => MC.openChallenges("c:" + c.id);
  const day = (at) => new Date(at).toLocaleDateString("pt-BR");
  const FAIL = "Não foi possível carregar as competências. Verifique a internet e abra a tela de novo.";

  function meter(st) {
    const m = el("span", "meter" + (st.score === null ? " none" : st.proven ? " proven" : ""));
    m.setAttribute("aria-hidden", "true"); // the number beside it says the same
    if (st.score !== null) { m.style.setProperty("--v", st.score); m.appendChild(el("i")); }
    return m;
  }
  const word = (st) => (st.state === "planejada" ? "planejada" : st.score === null ? (st.n ? `${st.n} de ${S.MIN} respostas` : "sem dados") : st.state === "dominada" ? "dominada" : st.proven ? "comprovada" : "estimada");

  function skillItem(c) {
    const st = S.stats(c), b = button("item skill", "", () => open(c)), v = el("span", "value");
    if (st.score !== null) v.append(el("b", "", st.score), " ");
    v.append(word(st));
    b.append(el("span", "", c.name), meter(st), v);
    return b;
  }

  function goalRow(g, withName) {
    const r = S.goal(g), c = S.byId[g.c], row = el("div", "goal"), text = el("div", "", (withName ? c.name + ": " : "") + r.def.text);
    const need = r.def.days > 1 ? ` e ${Math.min(r.perDay.length, r.def.days)} de ${r.def.days} dias` : "";
    text.appendChild(el("div", "note", g.done ? `Concluída em ${day(g.done)}.` : `${Math.min(r.right, r.def.right)} de ${r.def.right} acertos${need}, dificuldade ${r.def.level} ou acima, desde ${day(g.at)}.`));
    if (r.perDay.length) text.appendChild(el("div", "note", "Acertos por dia: " + r.perDay.map((d) => `${d.day.slice(8)}/${d.day.slice(5, 7)}, ${d.n}`).join("; ") + "."));
    const del = button("chip", g.done ? "Arquivar" : "Desistir", () => { S.dropGoal(g); (withName ? renderPanel : renderSkill)(); });
    del.setAttribute("aria-label", `${del.textContent}: ${r.def.text}`);
    row.append(el("span", "disc " + (g.done ? "s2" : r.right ? "s1" : "")), text, del);
    return row;
  }

  MC.skillItem = skillItem;

  // Self-report about time and emotions: tips, never a score
  const OPTIONS = ["Quase nunca", "Às vezes", "Quase sempre"];
  MC.habits = function (c) {
    const box = el("div", "library");
    c.habits.forEach((h, i) => {
      const f = el("fieldset", "habit"), row = el("div", "chips"), tip = el("p", "note"), id = `habit-${c.id}-${i}`;
      f.appendChild(el("legend", "", h.text));
      const show = () => { const v = (MC.profile.get().habits[c.id] || [])[i]; tip.textContent = v === undefined || v === null ? "" : v === h.good ? "Bom hábito. Mantenha." : h.tip; };
      OPTIONS.forEach((t, v) => {
        const label = el("label", "chk"), input = el("input");
        Object.assign(input, { type: "radio", name: id, checked: (MC.profile.get().habits[c.id] || [])[i] === v });
        input.onchange = () => {
          const all = c.habits.map((_, k) => (MC.profile.get().habits[c.id] || [])[k] ?? null);
          all[i] = v;
          MC.profile.set("habits." + c.id, all);
          show();
        };
        label.append(input, " " + t);
        row.appendChild(label);
      });
      tip.setAttribute("role", "status");
      show();
      f.append(row, tip);
      box.appendChild(f);
    });
    return box;
  };

  // ---------- Panel ----------
  function renderPanel() {
    const p = MC.profile.get(), rec = S.recommend(), all = S.list.map((c) => S.stats(c)), o = S.overall(), now = S.levelNow();
    $("cs-next").replaceChildren(...(rec.length ? rec.map((r) => {
      const b = button("item", "", () => open(r.c)), t = el("span", "", r.c.name);
      t.appendChild(el("small", "", r.why));
      b.append(MC.icon("target"), t);
      return b;
    }) : [el("p", "note", "Tudo o que dá para medir está dominado. Volte quando houver revisão.")]));

    $("cs-overall").textContent = o.score === null ? "Nota geral: ainda sem dados" : `Nota geral: ${o.score} de 100`;
    const count = (s) => all.filter((x) => x.state === s).length;
    $("cs-stage").textContent = `Etapa atual: ${S.levels[now - 1].title.toLowerCase()}. ` +
      (o.n ? `A nota geral é a média de ${o.n} ${o.n === 1 ? "competência" : "competências"} com nota. Dominadas: ${count("dominada")}. Em desenvolvimento: ${count("em desenvolvimento")}.` : `Responda a ${S.MIN} exercícios de uma competência para ela ganhar nota.`);

    $("cs-list").replaceChildren(...S.levels.flatMap((lv, i) => [
      el("h3", "list-title", `${i + 1}. ${lv.title}`), el("p", "note", lv.goal),
      ...S.list.filter((c) => c.level === i + 1).map(skillItem)]));

    const goals = S.goals();
    $("cs-goals").replaceChildren(...(goals.length ? goals.map((g) => goalRow(g, true)) : [el("p", "note", "Nenhuma meta ativa. Abra uma competência para escolher uma.")]));

    const known = p.evid.map(S.read).filter(Boolean), ok = known.filter((e) => e.ok).length;
    const ms = Object.values(p.library).reduce((t, c) => t + c.ms, 0);
    $("cs-stats").replaceChildren(...[
      ["Respostas registradas", known.length],
      ["Certas de primeira", known.length ? `${Math.round((100 * ok) / known.length)}%` : "sem dados"],
      ["Tempo em exercícios da Biblioteca", `${Math.round(ms / 60000)} min`],
      ["Dias de estudo", Object.keys(p.days).length],
    ].map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
  }

  MC.initSkills = async function () {
    if (!S.list.length) MC.motion.skeleton($("cs-list"), 5);
    $("cs-list").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("cs-list").replaceChildren(el("p", "note", FAIL)); return; }
    renderPanel();
  };

  // ---------- One competency ----------
  const W = 640, H = 150, SVG = "http://www.w3.org/2000/svg";
  function trend(c) {
    const pts = S.history(c), box = $("cp-trend");
    box.replaceChildren(el("h2", "", "Evolução"));
    if (pts.length < 2) { box.appendChild(el("p", "note", "O gráfico aparece quando houver nota em dois dias diferentes.")); return; }
    const svg = document.createElementNS(SVG, "svg");
    const add = (tag, attrs, text) => {
      const e = document.createElementNS(SVG, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      if (text !== undefined) e.textContent = text;
      svg.appendChild(e);
      return e;
    };
    const t0 = pts[0].at, span = pts[pts.length - 1].at - t0;
    const x = (p) => 34 + ((W - 74) * (p.at - t0)) / span, y = (s) => 10 + ((H - 36) * (100 - s)) / 100;
    const lastPt = pts[pts.length - 1];
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", "trend");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Nota de ${pts[0].score} em ${day(t0)} para ${lastPt.score} em ${day(lastPt.at)}`);
    [0, 50, 100].forEach((s) => { add("line", { x1: 34, x2: W - 40, y1: y(s), y2: y(s) }); add("text", { x: 26, y: y(s) + 4, "text-anchor": "end" }, s); });
    add("polyline", { points: pts.map((p) => `${x(p).toFixed(1)},${y(p.score).toFixed(1)}`).join(" ") });
    pts.forEach((p) => {
      const hit = add("circle", { class: "hit", cx: x(p), cy: y(p.score), r: 14 }), tip = document.createElementNS(SVG, "title");
      tip.textContent = `${day(p.at)}: ${p.score}`;
      hit.appendChild(tip);
      add("circle", { class: "pt", cx: x(p), cy: y(p.score), r: 4 }).setAttribute("pointer-events", "none");
    });
    add("text", { x: W - 32, y: y(lastPt.score) + 4 }, lastPt.score);
    add("text", { x: 34, y: H - 4 }, day(t0));
    add("text", { x: W - 40, y: H - 4, "text-anchor": "end" }, day(lastPt.at));
    const table = el("details"), dl = el("dl", "figures");
    dl.append(...pts.slice().reverse().map((p) => { const d = el("div"); d.append(el("dt", "", day(p.at)), el("dd", "", p.score)); return d; }));
    table.append(el("summary", "", "Ver os valores"), dl);
    box.append(svg, table);
  }

  // facts from the analysed games of Partida and Revisão, beside the score and never part of it
  function gameFacts(c) {
    const box = $("cp-games"), list = MC.profile.get().games.filter((g) => c.id !== "tempo" || g.ms), sum = (k) => list.reduce((t, g) => t + g[k], 0);
    box.hidden = !c.habits;
    if (!c.habits) return;
    box.replaceChildren(el("h2", "", "Nas suas partidas"));
    if (!list.length) { box.append(el("p", "note", "Jogue uma partida e use Analisar partida: os dados aparecem aqui."), button("", "Abrir a Partida", () => MC.goTo("treino"))); return; }
    const bad = sum("bad"), rows = c.id === "tempo"
      ? [["Tempo médio por lance", `${(sum("ms") / list.length / 1000).toFixed(1).replace(".", ",")} s`], [`Erros jogados em menos de ${MC.FAST / 1000} s`, `${sum("fast")} de ${bad}`], ["Derrotas no relógio", list.filter((g) => g.flag).length]]
      : [["Erros nas partidas", bad], ["Seguidos de outro erro em até 3 lances", `${sum("again")} de ${bad}`]];
    const dl = el("dl", "figures");
    dl.append(...rows.map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
    box.append(dl, el("p", "note", `${list.length === 1 ? "Uma partida analisada" : `Últimas ${list.length} partidas analisadas`}. Serve para observar um hábito: não entra na nota.`));
  }

  let shown = null;
  function renderSkill() {
    const c = shown, st = S.stats(c), can = S.measurable(c);
    const big = el("div", "bigscore"), line = el("div");
    if (st.score === null) line.textContent = can ? "Ainda sem nota" : "Medição planejada";
    else line.append(el("b", "", st.score), ` de 100, ${word(st)}`);
    big.append(line, meter(st));
    $("cp-score").replaceChildren(big);
    const maxLevel = Math.max(1, ...c.items.map((x) => x.level));
    $("cp-state").textContent = !can ? "Ainda não há exercícios nem medição desta competência. Eles estão planejados; por isso ela não entra na nota geral."
      : st.score === null ? `Responda a mais ${S.MIN - st.n} ${S.MIN - st.n === 1 ? "exercício" : "exercícios"} para ter uma nota.`
      : `${st.ok} certos em ${st.n} exercícios. ` + (st.cleared ? `Maior dificuldade vencida: ${st.cleared} de 5.` : "Nenhuma dificuldade vencida ainda.") + (maxLevel < 5 ? ` Os exercícios da Biblioteca vão até a dificuldade ${maxLevel}.` : "");

    const k = can && S.nextConcept(c), stages = can ? S.stages(c, st) : [];
    const learning = stages.length && stages[0].id === "aprender" && !stages[0].ok && k && k.level > st.cleared;
    $("cp-train").hidden = !can;
    $("cp-study").hidden = !k;
    $("cp-train").textContent = `Treinar na dificuldade ${S.target(c)}`;
    $("cp-train").onclick = () => train(c);
    if (k) { $("cp-study").textContent = "Aprender: " + k.name; $("cp-study").onclick = () => MC.openConcept(k.id); }
    $("cp-train").classList.toggle("primary", !learning); // one main action: learn first, then train
    $("cp-study").classList.toggle("primary", !!learning);

    $("cp-stages").parentNode.hidden = !can;
    $("cp-stages").replaceChildren(...stages.map((s) => {
      const li = el("li");
      li.append(el("span", "disc " + (s.ok ? "s2" : s.done ? "s1" : "")), s.title, el("span", "count", s.id === "dominar" ? (s.ok ? "comprovado" : "falta comprovar") : `${s.done} de ${s.need}`));
      return li;
    }));
    const P = S.PROOF;
    $("cp-proof").textContent = `Para dominar: nota ${P.score} ou mais, ${Math.min(st.n, P.items)} de ${P.items} exercícios, ${Math.min(st.days, P.days)} de ${P.days} dias e ${st.kept ? "um acerto repetido após 7 dias (feito)" : "um acerto repetido após 7 dias (falta)"}.`;

    $("cp-trend").hidden = !can;
    if (can) trend(c);

    const goals = S.goals().filter((g) => g.c === c.id), free = c.goals.map((d, i) => ({ d, i })).filter(({ i }) => !goals.some((g) => g.i === i));
    $("cp-goalbox").hidden = !c.goals.length;
    $("cp-goals").replaceChildren(...goals.map((g) => goalRow(g, false)), ...free.map(({ d, i }) => {
      const b = button("item", "", () => { S.addGoal(c, i); renderSkill(); }), t = el("span", "", d.text);
      t.appendChild(el("small", "", `Adotar esta meta. Dificuldade ${d.level} ou acima.`));
      b.append(MC.icon("plus"), t);
      return b;
    }));

    $("cp-topics").replaceChildren(...c.topics.map((t) => el("li", "", t)));
    $("cp-lessons").replaceChildren(...c.lessons.map((id) => button("chip", "Aula: " + MC.LESSONS.find((l) => l.id === id).title, () => MC.openLesson(id))));
    const srs = MC.srs.all();
    $("cp-conceptbox").hidden = !c.concepts.length;
    $("cp-concepts").replaceChildren(...c.concepts.map((id) => L.byId[id]).sort((a, b) => a.level - b.level).map((x) => MC.conceptItem(x, srs)));
    // competencies that share the most exercises with this one
    const rel = S.list.filter((o) => o !== c).map((o) => ({ o, n: o.items.filter((x) => x.comps.includes(c.id)).length })).filter((r) => r.n).sort((a, b) => b.n - a.n).slice(0, 4);
    $("cp-habits").hidden = !c.habits;
    if (c.habits) $("cp-habits").replaceChildren(el("h2", "", "Seus hábitos"), el("p", "note", "Autoavaliação: não é nota nem avaliação psicológica. Serve para escolher o que observar na próxima partida."), MC.habits(c));
    gameFacts(c);
    $("cp-relbox").hidden = !rel.length;
    $("cp-related").replaceChildren(...rel.map((r) => button("chip", r.o.name, () => open(r.o))));
  }

  MC.initSkill = async function () {
    const id = location.hash.split("/")[1];
    $("cp-def").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("cp-body").hidden = true; $("cp-def").textContent = FAIL; return; }
    if (location.hash.split("/")[1] !== id) return; // left while loading
    shown = S.byId[id] || null;
    $("cp-body").hidden = !shown;
    $("cp-name").textContent = shown ? shown.name : "Competência não encontrada";
    $("cp-def").textContent = shown ? shown.def : "Este endereço não existe. Volte ao painel de Competências.";
    if (!shown) return;
    document.title = shown.name + " | MagnumChess";
    renderSkill();
  };
})(window.MC);

"use strict";
// Screens of the Curso: the four stages, one course and its exam.
(function (MC) {
  const $ = MC.$, K = MC.course, L = MC.library;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const FAIL = "Não foi possível carregar o curso. Verifique a internet e abra a tela de novo.";
  const open = (c) => MC.goTo("curso/" + c.id);
  const exam = (c) => MC.goTo(`curso/${c.id}/prova`);

  // the lesson of a topic; its X goes back to where it was opened
  MC.openTopic = (id) => { MC.lessonFrom = { "#biblioteca": "biblioteca", "#torre": "torre", "#pensar/fantasma": "pensar" }[location.hash] || "curso"; MC.goTo("licao/" + id); };

  // the one next step, wherever it is shown
  MC.nextStep = function () {
    const n = K.next();
    if (!n) return { text: "Curso completo. Continue revisando e jogando.", label: "Rever a Biblioteca", go: () => MC.goTo("biblioteca") };
    const stage = K.stages.find((y) => y.courses.includes(n.course)).title.split(":")[0];
    if (!n.c) return { course: n.course, text: `${stage}, ${n.course.name}: falta só a prova.`, label: "Fazer a prova", go: () => exam(n.course) };
    return { course: n.course, text: `${stage}, ${n.course.name}: tópico ${n.course.concepts.indexOf(n.c) + 1} de ${n.course.concepts.length}.`, label: (K.started(n.course) ? "Continuar: " : "Começar: ") + (n.c.unit || n.c).name, go: () => MC.openTopic(n.c.id) };
  };

  // 16 squares, one for each course: the pawn walks to the last one and becomes a queen
  MC.courseTrack = function (box) {
    const now = (K.next() || {}).course;
    box.replaceChildren(...K.list.map((c, i) => {
      const done = K.passed(c), last = i === K.list.length - 1;
      const b = button("step " + ((i + (i >> 3)) % 2 ? "d" : "l"), "", () => open(c));
      if (c === now) { b.append(MC.piece("p", "w")); b.setAttribute("aria-current", "step"); }
      else if (last) b.append(MC.piece("q", done ? "w" : "b"));
      else if (done) b.append(MC.icon("check"));
      b.dataset.tip = c.name;
      b.setAttribute("aria-label", `${c.name}: ${done ? "aprovado" : c === now ? "você está aqui" : "a fazer"}`);
      return b;
    }));
  };

  function courseItem(c, srs) {
    const n = K.started(c, srs), done = K.passed(c), b = button("item", "", () => open(c)), t = el("span", "", c.name);
    t.append(el("small", "", c.goal));
    b.append(el("span", "disc " + (done ? "s2" : n ? "s1" : "s0")), t, el("span", "count", done ? "aprovado" : `${n}/${c.concepts.length}`));
    return b;
  }

  // ---------- The trail: every stop of the course, in order, on one winding path ----------
  const T = { came: null }; // the stop just closed: the trail opens where it is
  const NAMES = { revisao: "Minipartida e revisão", prova: "Prova" }, ICONS = { topicos: "book", revisao: "repeat", prova: "cap" };
  const stopName = (s) => NAMES[s.kind] || new Intl.ListFormat("pt-BR").format(s.concepts.map((c) => c.name));

  function card(s, state, srs) {
    const box = el("div", "stop-card"), c = s.course, n = K.next(), now = c.stops.find((x) => K.stopState(x, srs, n) === "atual");
    if (state === "adiante" && s.kind !== "revisao" && n) box.append(el("p", "note", now ? `Antes desta vem: ${stopName(now)}. Pode entrar assim mesmo.` : `Você está em ${n.course.name}. Pode entrar assim mesmo.`));
    if (s.kind === "topicos" && !K.unlocked(c, srs)) {
      const prev = K.list[K.list.indexOf(c) - 1], begun = K.started(prev, srs);
      box.replaceChildren(el("p", "", `Fechada. Abre com a prova de ${prev.name}, ou com todos os tópicos dela começados e ${Math.round(100 * K.OPEN)}% de acerto.`),
        el("p", "note", `Agora: ${begun} de ${prev.concepts.length} tópicos${begun ? `, ${Math.round(100 * K.rate(prev))}% de acerto` : ""}.`),
        button("primary", "Continuar de onde estou", () => MC.nextStep().go()),
        button("", "Já sei: fazer a prova desta", () => exam(c)));
    } else if (s.kind === "topicos") {
      const todo = s.concepts.find((x) => K.waits(x, srs)), to = todo || s.concepts[0], list = el("div", "library");
      list.append(...s.concepts.map((x) => MC.conceptItem(x, srs)));
      box.append(list);
      if (s.lessons.length) {
        const chips = el("div", "chips");
        chips.append(...s.lessons.map((id) => { const l = MC.LESSONS.find((x) => x.id === id); return button("chip", "Aula no tabuleiro: " + l.title, () => MC.openLesson(id)); }));
        box.append(chips);
      }
      const fresh = s.concepts.every((x) => L.state(x, srs) === "novo");
      box.append(button("primary", !todo ? "Rever" : fresh ? "Começar" : "Continuar", () => MC.openTopic(to.id)));
      box.append(button("", "Ler a explicação", () => MC.openConcept(to.id)));
    } else if (s.kind === "revisao") {
      const due = K.due(c), n = due.length, bad = L.errors().filter((x) => due.includes(x)).length;
      box.append(el("p", "", n ? `${n} exercício${n > 1 ? "s" : ""} desta disciplina para rever${bad ? `, ${bad} que você errou` : ""}.` : "Nada para rever agora. O que você já fez volta aqui na data certa."));
      const mini = MC.coach.mini(c.id), won = MC.profile.get().minis[mini.id];
      box.prepend(el("p", "", `Minipartida: ${mini.name}. ${MC.coach.goalText(mini)}`), button(won ? "" : "primary", won ? "Vencida. Jogar de novo" : "Jogar a minipartida", () => MC.startMini(mini)));
      if (n) box.append(button(won ? "primary" : "", "Rever agora", () => MC.openChallenges("d:" + c.id)));
    } else {
      const size = K.exam(c).length;
      box.append(el("p", "", `${size} questões, uma tentativa em cada. Aprovação com ${K.needed(size)} certas. Quem já sabe a matéria pode vir direto para cá.`),
        button("primary", K.passed(c) ? "Refazer a prova" : "Fazer a prova", () => exam(c)));
    }
    return box;
  }

  const M = { open: null, seen: null, was: null, stars: 0 }; // was, stars: the trail as the player last saw it
  const NS = "http://www.w3.org/2000/svg", COMING = { topicos: "a fazer", revisao: "minipartida e revisão", prova: "a fazer" };
  // what each stop trains, told by its icon
  const KIND = { "padrão": "target", "técnica": "swords", final: "flag", abertura: "steps", regra: "pawn", "princípio": "star", conceito: "hint", pensamento: "eye" };
  const draw = (cls, size, layers) => { const e = document.createElementNS(NS, "svg"); e.setAttribute("class", cls); e.setAttribute("viewBox", `0 0 ${size[0]} ${size[1]}`); e.setAttribute("aria-hidden", "true"); layers.forEach(([c, d]) => { const p = document.createElementNS(NS, "path"); p.setAttribute("class", c); p.setAttribute("d", d); e.append(p); }); return e; };
  // an ellipse of big dots, w by h, with its corner at (x, y)
  const oval = (x, y, w, h) => Array.from({ length: h }, (_, k) => { const n = Math.round((w / 2) * Math.sqrt(1 - ((k + .5 - h / 2) / (h / 2)) ** 2)); return `M${x + w / 2 - n} ${y + k}h${2 * n}v1h${-2 * n}z`; }).join("");
  const DISC = [["ink", oval(0, 0, 22, 18) + oval(0, 3, 22, 18)], ["side", oval(1, 4, 20, 16)], ["face", oval(1, 1, 20, 16)], ["shine", "M6 3h5v1h-5zM4 4h3v1h-3zM3 6h2v2h-2z"]];
  const scene = (name, cls = "box") => { const a = MC.SCENE[name]; return draw(cls, a.size, [..."#abcw"].map((c) => ["s-" + (c === "#" ? "ink" : c), a[c]])); };
  // three stars of a course: the average of its stops, all three only when every stop has them
  const courseStars = (c, srs) => { const all = c.stops.filter((s) => s.kind === "topicos").map((s) => K.stars(s, srs)); return Math.floor(all.reduce((a, b) => a + b, 0) / all.length); };
  const starRow = (n) => { const r = el("span", "three"); for (let i = 0; i < 3; i++) { const x = MC.icon("star"); if (i < n) x.classList.add("got"); r.append(x); } return r; };

  // how far to the side the stop i stands: the path swings, without a break between courses
  const bend = (i) => Math.cos((i * Math.PI) / 4);
  // the dots from the stop before to this one, in the gap over it; golden as far as the player got
  function link(i, gap, lit) {
    const box = el("span", "dots" + (lit ? " lit" : "")), n = Math.round(gap / 18);
    box.style.setProperty("--gap", gap + "px");
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1), d = el("i"), way = (40 + gap * t) / (80 + gap);
      d.style.setProperty("--x", (bend(i - 1) + (bend(i) - bend(i - 1)) * way).toFixed(3));
      d.style.setProperty("--y", t.toFixed(3));
      box.append(d);
    }
    return box;
  }
  // drawings at the sides of the path, on wide screens: what grows in each stage
  const PLANTS = [["arvore", "arbusto", "cogumelo", "casa", "arvore"], ["arvore", "lampiao", "pinheiro", "cogumelo", "arvore"], ["cacto", "pedra", "torre", "cacto", "arbusto"], ["pinheiro", "castelo", "pedra", "pinheiro", "torre"]];
  function prop(i, k) {
    const name = PLANTS[k][i % 5], p = scene(name, "prop " + (i % 2 ? "right" : "left") + (/arv|pin|cact|arb/.test(name) ? " plant" : ""));
    p.style.setProperty("--at", ((i * 37) % 100) / 100); // spread, and always the same
    p.style.setProperty("--w", MC.SCENE[name].size[0]);
    return p;
  }

  function node(s, i, srs, now, shut) {
    const state = K.stopState(s, srs, now), li = el("li"), box = s.kind === "revisao", b = button(`stop ${state}${box ? " chest" : ""}`, "", () => toggle(s, b)), due = box ? K.due(s.course).length : 0;
    const ready = box && s.course.stops.every((x) => x.kind !== "topicos" || K.stopState(x, srs, now) === "feita");
    if (box) b.append(scene(ready ? "caixa-aberta" : "caixa")); else b.append(draw("coin", [22, 21], DISC), MC.icon(s.kind === "prova" ? "trophy" : shut ? "lock" : (s.lessons.length ? "book" : KIND[s.concepts[0].type] || "hint")));
    const here = state !== "atual" ? "" : s.kind === "prova" ? "Fazer a prova" : s.concepts.some((c) => L.state(c, srs) !== "novo") ? "Continuar" : "Começar";
    if (here) { b.setAttribute("aria-current", "step"); b.append(el("span", "stop-here", here)); }
    if (due) b.append(el("span", "stop-due", due));
    b.dataset.tip = stopName(s);
    b.setAttribute("aria-label", `${stopName(s)}. ${here ? `${here}. Você está aqui` : due ? `${due} para rever` : shut && s.kind === "topicos" ? "Fechada" : state === "feita" && !box ? "Feita" : COMING[s.kind]}.`);
    b.setAttribute("aria-expanded", false);
    li.style.setProperty("--bend", bend(i).toFixed(3));
    li.append(b);
    b.stop = s;
    return li;
  }
  // who waits in the curves: Magno with the stars of the course, and then a piece of the stage
  function company(c, i, k, srs) {
    const side = i % 8 ? "right" : "left";
    if (k) { const p = el("span", "company piece " + side); p.append(MC.piece("nbrq"[K.stages.findIndex((y) => y.courses.includes(c))], "w")); p.setAttribute("aria-hidden", "true"); return p; }
    const n = courseStars(c, srs), b = button("company " + side, "", () => MC.magno.tell(`${c.name}. ${c.goal} ${n === 3 ? "Três estrelas: nada pendente aqui." : `${n} de 3 estrelas: elas vêm com os exercícios feitos, sem erro pendente.`}`, { mood: n === 3 ? "feliz" : "calmo" }));
    b.append(MC.magno.portrait(n === 3 ? "feliz" : "calmo"), starRow(n));
    b.setAttribute("aria-label", `Magno: ${c.name}, ${n} de 3 estrelas`);
    return b;
  }

  function close(back) {
    if (!M.open) return;
    const { b, box } = M.open;
    box.remove();
    b.setAttribute("aria-expanded", false);
    M.open = null;
    if (back) b.focus();
  }
  // the card of a stop opens right under it, over the path
  function toggle(s, b) {
    const was = M.open && M.open.b === b;
    close();
    if (was) return;
    const srs = MC.srs.all(), box = card(s, K.stopState(s, srs), srs), head = el("div", "card-head"), title = el("h3", "", stopName(s)), x = button("chip", "", () => close(true));
    title.tabIndex = -1;
    x.append(MC.icon("close"));
    x.setAttribute("aria-label", "Fechar");
    head.append(title, x);
    box.prepend(head);
    if (s.kind === "topicos" && K.stars(s, srs)) {
      const { ok, n, min, missed } = K.gain(s);
      head.after(el("p", "note", `Acertos de primeira: ${ok} de ${n}. Tempo: ${min} min.${missed ? ` ${missed} na revisão.` : ""}`));
    }
    b.setAttribute("aria-expanded", true);
    M.open = { b, box };
    b.after(box);
    title.focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest", behavior: MC.motion.on() ? "smooth" : "auto" });
  }

  const current = () => $("cu-trail").querySelector(".stop[aria-current]");
  const goCurrent = (smooth) => { const b = current(); if (b) b.scrollIntoView({ block: "center", behavior: smooth && MC.motion.on() ? "smooth" : "auto" }); };
  const stageOf = (now) => (now ? K.stages.findIndex((y) => y.courses.includes(now.course)) : 0);
  // only the stage k is on the page: the four together are slow on a phone
  function trail(srs, k) {
    const now = K.next(), parts = [], stops = K.list.flatMap((c) => c.stops), cur = now ? stops.findIndex((s) => K.stopState(s, srs, now) === "atual") : Infinity, y = K.stages[k], after = K.stages[k + 1];
    let i = stops.indexOf(y.courses[0].stops[0]);
    close();
    const [nth, name] = y.title.split(": "), gate = el("div", "gate"), land = el("div", "land land-" + (k + 1));
    gate.id = "cu-gate-" + k;
    gate.append(el("h2", "", `${nth}: ${name}`));
    if (!K.passed(y.exam)) gate.append(button("", "Já sei: fazer a prova da etapa", () => exam(y.exam)));
    land.append(gate);
    parts.push(land);
    y.courses.forEach((c, n) => {
      const leg = el("section", "leg"), head = el("div", "leg-head"), t = el("div"), book = button("leg-book", "", () => open(c)), list = el("ol");
      let met = 0;
      const shut = !K.unlocked(c, srs);
      t.append(el("small", "", `Etapa ${k + 1}, disciplina ${n + 1}${shut ? ", fechada" : ""}`), el("h3", "", c.name));
      book.append(MC.icon("book"));
      book.setAttribute("aria-label", "Abrir a disciplina " + c.name);
      book.dataset.tip = "Tópicos e prova";
      head.append(t, book);
      c.stops.forEach((s, m) => { const li = node(s, i, srs, now, shut); if (n || m) li.prepend(link(i, (m ? 36 : 76) + (m && i === cur ? 40 : 0), i <= cur)); li.append(prop(i, k)); if (i % 4 === 0) li.append(company(c, i, met++, srs)); list.append(li); i++; });
      leg.append(head, list);
      land.append(leg);
    });
    if (after) { const go = el("div", "gate"); go.append(button("", after.title, () => stage(k + 1))); parts.push(go); }
    $("cu-trail").replaceChildren(...parts);
    if (current()) { // the pawn of the player waits on the outer side of the stop
      const pawn = el("span", "walker" + (bend(cur) < -.1 ? " out" : ""));
      pawn.append(MC.piece("p", "w"));
      pawn.setAttribute("aria-hidden", "true");
      const s = current().stop, some = s.kind === "topicos" ? s.concepts.filter((c) => !K.waits(c, srs)).length : 0;
      pawn.style.setProperty("--walked", some / (some ? s.concepts.length : 1)); // each topic of the stop takes it a little further
      current().parentNode.append(pawn);
    }
    if (M.seen) M.seen.disconnect();
    const b = current();
    $("cu-here").hidden = !!b || !now;
    $("cu-here").classList.toggle("up", stageOf(now) < k);
    if (!b) return;
    M.seen = new IntersectionObserver(([e]) => { $("cu-here").hidden = e.isIntersecting; $("cu-here").classList.toggle("up", e.boundingClientRect.top < 0); });
    M.seen.observe(b);
  }
  const allStars = (srs) => K.list.flatMap((c) => c.stops).filter((s) => s.kind === "topicos").reduce((t, s) => t + K.stars(s, srs), 0);
  // a stop was just closed: its disc turns to gold, the stars fly to the counter and the pawn jumps to the next stop
  function arrive(from, won, total, end) {
    const a = [...$("cu-trail").querySelectorAll(".stop")].find((b) => b.stop === from), to = current(), pawn = $("cu-trail").querySelector(".walker");
    if (!a || !MC.motion.on()) return end();
    a.scrollIntoView({ block: "center" });
    const moves = [], fx = el("div", "fx rain"), counter = el("span", "tally-item fly-to"), n = el("span", "", total - won), run = (node, frames, o) => { const m = node.animate(frames, { fill: "backwards", ...o }); moves.push(m); return m; };
    fx.setAttribute("aria-hidden", "true");
    counter.append(MC.icon("star"), n);
    fx.append(counter);
    document.body.append(fx);
    MC.sound.fx("done");
    a.querySelectorAll(".face, .side").forEach((p) => run(p, [{ fill: p.matches(".face") ? "var(--mp-next-2)" : "var(--mg-shade)" }, { fill: getComputedStyle(p).fill }], { duration: 320, easing: "steps(4)" }));
    run(a, [{ scale: 1 }, { scale: 1.2 }, { scale: 1 }], { duration: 320, easing: "steps(6)" });
    const r = a.getBoundingClientRect(), goal = counter.getBoundingClientRect();
    for (let i = 0; i < Math.min(3, won); i++) {
      const s = MC.icon("star"), x = goal.left - r.left - r.width / 2 + 24, y = goal.top - r.top - r.height / 2 + 24;
      s.style.cssText = `left:${r.left + r.width / 2 - 14}px;top:${r.top + r.height / 2 - 14}px`;
      fx.append(s);
      run(s, [{ opacity: 1, transform: "none" }, { opacity: 1, transform: `translate(${x * .3}px, ${y * .3 - 60}px) scale(1.6)`, offset: .4 }, { opacity: 1, transform: `translate(${x}px, ${y}px)` }], { duration: 560, delay: 260 + i * 130, easing: "steps(14)" })
        .finished.then(() => { s.remove(); n.textContent = total - won + i + 1; MC.sound.fx("step"); }, () => {});
    }
    if (to && pawn && to !== a) {
      const b = to.getBoundingClientRect(), dx = r.left - b.left, dy = r.top - b.top, hop = (t, up) => `translate(${dx * (1 - t)}px, ${dy * (1 - t) - up}px)`;
      run(pawn, [{ transform: hop(0, 0) }, { transform: hop(.25, 46) }, { transform: hop(.5, 0) }, { transform: hop(.75, 46) }, { transform: hop(1, 0) }], { duration: 620, delay: 1000, easing: "steps(5)" });
      to.parentNode.querySelectorAll(".dots i").forEach((d, i, all) => run(d, [{ opacity: .2 }, { opacity: 1 }], { duration: 120, delay: 1000 + (i * 500) / all.length, easing: "steps(1, end)" }));
    }
    const walk = setTimeout(() => goCurrent(true), 1000);
    MC.effects.show(1750, (left) => { clearTimeout(walk); moves.forEach((m) => m.cancel()); fx.remove(); if (!left) { goCurrent(); end(); } });
  }
  function tally(srs) {
    const item = (id, icon, n, label) => { $(id).replaceChildren(MC.icon(icon), String(n)); $(id).setAttribute("role", "img"); $(id).setAttribute("aria-label", label); $(id).dataset.tip = label; };
    const stars = allStars(srs), done = K.list.filter(K.passed).length, days = MC.profile.streak();
    item("cu-streak", "flame", days, `${days} ${days === 1 ? "dia" : "dias"} de estudo em sequência`);
    item("cu-stars", "star", stars, `${stars} estrelas no curso`);
    item("cu-done", "cap", `${done}/${K.list.length}`, `${done} de ${K.list.length} disciplinas aprovadas`);
  }

  const gate = (i) => $("cu-gate-" + i).scrollIntoView({ block: "start" });
  function stage(k) { $("cu-stage").value = k; trail(MC.srs.all(), k); gate(k); }
  MC.openStage = async function (i) { MC.goTo("curso"); await MC.initCourse(); stage(i); };
  // the last topic of a stop leads back to the trail, to the place where the pawn stands now
  // or, after a lesson in the middle of a stop, a part of the way. c = the topic just closed
  MC.closeStop = function (s, c) { T.came = s; T.topic = c; MC.goTo("curso"); };

  MC.initCourse = async function () {
    if (!L.index) $("cu-trail").textContent = "Carregando…"; // coming back, the trail stays as it was until the new one is ready
    try { await L.load(); await MC.motion.painted(); } catch (e) { $("cu-trail").replaceChildren(el("p", "note", FAIL)); return; }
    if (!$("tab-curso").classList.contains("on")) return; // left while loading
    const srs = MC.srs.all(), done = K.list.filter(K.passed).length, now = K.next();
    trail(srs, stageOf(now));
    tally(srs);
    $("cu-stage").replaceChildren(...K.stages.map((y, i) => new Option(y.title.split(":")[0], i)));
    $("cu-stage").value = stageOf(now);
    $("cu-stage").onchange = () => stage(+$("cu-stage").value);
    $("cu-here").onclick = () => { if (!current()) stage(stageOf(K.next())); goCurrent(true); current().focus({ preventScroll: true }); };
    if (!M.watch) {
      M.watch = true;
      $("cu-trail").addEventListener("keydown", (e) => { if (e.key === "Escape" && M.open) { e.stopPropagation(); close(true); } });
      $("cu-trail").addEventListener("click", (e) => { if (M.open && !e.target.closest(".stop-card, .stop")) close(); });
    }
    if (now && (now.course !== K.list[0] || K.started(now.course, srs))) goCurrent(); // opens where the player is
    $("cu-stages").replaceChildren(...K.stages.map((y) => {
      const d = el("details"), s = el("summary", "", y.title), box = el("div");
      s.append(el("span", "note", `${y.courses.filter(K.passed).length} de ${y.courses.length}`));
      box.append(...y.courses.map((c) => courseItem(c, srs)));
      d.append(s, box);
      return d;
    }));
    // what changed since the player last saw the trail; also after an exam
    const states = new Map(K.list.flatMap((c) => c.stops).filter((s) => s.kind !== "revisao").map((s) => [s, K.stopState(s, srs) === "feita"])), was = M.was, total = allStars(srs);
    const closed = T.came || (was && [...states].filter(([s, ok]) => ok && !was.get(s)).map(([s]) => s).pop()), won = was ? Math.max(0, total - M.stars) : closed && closed.kind === "topicos" ? K.stars(closed, srs) : 0;
    const fresh = closed && states.get(closed) && !(was && was.get(closed) && !won);
    M.was = states;
    M.stars = total;
    const land = () => { const to = current(); if (to) { goCurrent(); to.focus({ preventScroll: true }); } };
    if (T.came) {
      let talk;
      if (K.stopState(T.came) === "feita") {
        const { text, missed, ok, n, min } = K.gain(T.came);
        talk = () => MC.magno.tell(`Agora você já sabe ${text}. Acertos de primeira: ${ok} de ${n}, em ${min} min.${missed ? ` ${missed === 1 ? "Um exercício volta" : missed + " exercícios voltam"} na revisão, para firmar.` : ""}`, { mood: "feliz" });
      } else if (T.topic && current() && current().stop === T.came) {
        const next = K.next().c, pawn = $("cu-trail").querySelector(".walker"), from = -44 / T.came.concepts.length;
        talk = () => {
          if (MC.motion.on()) pawn.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${from / 2 - 30}px)` }, { transform: "none" }], { duration: 620, easing: "steps(6)" });
          MC.magno.tell(`Um passo a mais. Agora vem ${next.name}.`, { mood: "feliz" });
        };
      } else talk = () => MC.magno.tell("Quase lá: resolva ao menos um exercício de cada tópico para fechar esta parte.");
      const from = T.came;
      T.came = T.topic = null;
      if (fresh) arrive(from, won, total, () => { land(); talk(); }); else { land(); talk(); }
    } else if (fresh) arrive(closed, won, total, land);
    $("cu-end").textContent = done === K.list.length
      ? `Diploma conquistado em ${new Date(Math.max(...K.list.map((c) => K.result(c).at))).toLocaleDateString("pt-BR")}: as ${done} disciplinas aprovadas.`
      : `Diploma: ${done} de ${K.list.length} disciplinas aprovadas. Já sabe a matéria? Vá direto à prova da disciplina.`;
  };

  MC.initSubject = async function () {
    const id = location.hash.split("/")[1];
    $("cd-goal").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("cd-goal").textContent = FAIL; return; }
    if (location.hash.split("/")[1] !== id) return; // left while loading
    const c = K.byId[id];
    $("cd-body").hidden = !c;
    $("cd-name").textContent = c ? c.name : "Disciplina não encontrada";
    $("cd-goal").textContent = c ? c.goal : "Este endereço não existe no curso. Volte ao Curso e escolha uma disciplina.";
    if (!c) return;
    document.title = c.name + " | MagnumChess";
    const srs = MC.srs.all(), n = K.started(c, srs), r = K.result(c), todo = c.concepts.find((x) => L.state(x, srs) === "novo"), size = K.exam(c).length;
    $("cd-count").textContent = `${n} de ${c.concepts.length} tópicos estudados${shut ? `. Fechada: abre com a prova de ${K.list[K.list.indexOf(c) - 1].name}, ou com os tópicos dela começados e ${Math.round(100 * K.OPEN)}% de acerto` : ""}`;
    $("cd-meter").style.setProperty("--v", (100 * n) / c.concepts.length);
    const shut = !K.unlocked(c, srs);
    $("cd-go").hidden = !todo || shut;
    if (todo) { $("cd-go").textContent = (n ? "Continuar: " : "Começar: ") + todo.name; $("cd-go").onclick = () => MC.openTopic(todo.id); }
    $("cd-list").replaceChildren(...c.concepts.map((x) => MC.conceptItem(x, srs)));
    const lessons = [...new Set(c.concepts.map((x) => x.lesson).filter(Boolean))].map((l) => MC.LESSONS.find((x) => x.id === l));
    $("cd-lessons").replaceChildren(...lessons.map((l) => button("chip", l.title, () => MC.openLesson(l.id))));
    $("cd-lab").hidden = !lessons.length;
    $("cd-rule").textContent = `${size} questões, uma tentativa em cada. Aprovação com ${K.needed(size)} certas. Pode repetir quando quiser.`;
    $("cd-last").textContent = r ? `${r.pass ? "Aprovado" : "Última tentativa"}: ${r.ok} de ${r.n} em ${new Date(r.at).toLocaleDateString("pt-BR")}.` : "";
    $("cd-exam").classList.toggle("primary", (!todo || shut) && !K.passed(c));
    $("cd-exam").onclick = () => exam(c);
  };

  // ---------- Exam ----------
  const X = { board: null, ex: null, course: null, list: [], ok: [], given: [] };

  function ask() {
    $("pr-meta").textContent = `Questão ${X.ok.length + 1} de ${X.list.length}`;
    X.ex.load(X.list[X.ok.length]);
    $("pr-skip").disabled = false;
    MC.keep.set("exam", { c: X.course.id, ids: X.list.map((x) => x.id), ok: X.ok, given: X.given }); // closing the page does not lose the exam
  }
  function answered(ok, ms, given) {
    L.record(X.list[X.ok.length], ok, ms); // a miss comes back in the review
    X.ok.push(ok);
    X.given.push(given);
    if (X.ok.length < X.list.length) ask(); else end();
  }
  function start(kept) {
    X.list = kept ? kept.list : K.exam(X.course);
    X.ok = kept ? kept.ok : [];
    X.given = kept ? kept.given : [];
    $("pr-result").replaceChildren();
    $("pr-skip").hidden = false;
    ask();
    if (!kept) MC.effects.scene("begin", "Prova", X.course.name);
  }
  function offer(kept) {
    X.list = []; X.ok = [];
    $("pr-meta").textContent = $("pr-status").textContent = "";
    $("pr-opts").replaceChildren();
    $("pr-ask").textContent = `Você parou na questão ${kept.ok.length + 1} de ${kept.list.length}.`;
    $("pr-skip").hidden = true;
    $("pr-result").replaceChildren(button("primary", "Continuar de onde parou", () => start(kept)), button("", "Começar de novo", () => start()));
  }
  // the whole explanation; open at once for a miss
  function why(x, ok, given) {
    const box = el("details"), said = el("div", "said");
    said.append(...MC.magno.blocks(MC.explain.after(x, ok ? {} : { missed: given })));
    box.append(el("summary", "", "Magno explica"), said);
    box.open = !ok;
    return box;
  }
  // every question again, misses first: what was answered, what was right and why
  function review() {
    const rows = X.list.map((x, i) => ({ x, i, ok: X.ok[i], given: X.given[i] })).sort((a, b) => a.ok - b.ok || a.i - b.i);
    const box = el("details"), list = el("ol", "answers");
    list.append(...rows.map(({ x, i, ok, given }) => {
      const li = el("li", ok ? "ok" : "err"), line = (k, v) => { const p = el("p", "", k + " "); p.append(el("b", "", v)); return p; };
      li.append(el("h3", "", `Questão ${i + 1}: ${ok ? "certa" : "errada"}`), el("p", "", x.ask));
      if (!ok) li.append(line("Você respondeu:", given || "não sei"));
      li.append(line("Resposta:", L.answer(x)), why(x, ok, given), button("chip", "Ver no tabuleiro", () => {
        const b = X.board, g = L.game(x.start), m = x.kind === "move" && g.moves({ verbose: true }).find((y) => y.san === x.accept[0]);
        b.opts.getGame = () => g;
        b.flip = g.turn() === "b";
        b.marks = x.kind === "square" ? x.squares : [];
        b.setLastMove(null);
        b.render();
        b.setArrow(m ? m.from + m.to : null);
        b.el.scrollIntoView({ block: "center", behavior: MC.motion.on() ? "smooth" : "auto" });
      }));
      return li;
    }));
    box.append(el("summary", "", "Rever as respostas"), list);
    box.open = X.ok.includes(false);
    return box;
  }
  function end() {
    MC.keep.drop("exam");
    const right = X.ok.filter(Boolean).length, c = X.course, had = K.passed(c), pass = K.finish(c, right, X.list.length), srs = MC.srs.all();
    const stage = c.stage || K.stages.find((y) => y.courses.includes(c)), closed = pass && !had && !!stage && stage.courses.every(K.passed), all = closed && K.list.every(K.passed);
    MC.effects.scene(pass ? "passed" : "lose", pass ? "Aprovado" : "Ainda não", `${right} de ${X.list.length} certas`);
    if (closed) MC.effects.scene("stageEnd", "Etapa concluída", stage.title);
    if (all) MC.effects.scene("win", "Diploma", "As 16 disciplinas");
    const missed = [...new Set(X.list.filter((x, i) => !X.ok[i]).map((x) => x.concept))], next = MC.nextStep();
    $("pr-meta").textContent = "";
    $("pr-ask").textContent = "Prova encerrada.";
    $("pr-opts").replaceChildren();
    $("pr-status").textContent = "";
    $("pr-dot").className = "dot";
    $("pr-skip").hidden = true;
    const score = el("p", "bigscore");
    score.append(el("b", "", `${right}/${X.list.length}`), pass ? `Aprovado.${!had && K.list.includes(c) ? " Você ganhou a insígnia desta disciplina: ela está na Coleção." : ""}` : `Ainda não: a aprovação pede ${K.needed(X.list.length, c)}. Estude os tópicos abaixo e tente de novo.`);
    $("pr-result").replaceChildren(el("h2", "", "Resultado"), score,
      pass ? button("primary", next.label, next.go) : button("primary", "Tentar de novo", () => start()), button("", c.stage ? "Voltar ao curso" : c.free ? "Voltar à Faculdade" : "Voltar à disciplina", () => (c.stage ? MC.goTo("curso") : c.free ? MC.goTo("faculdade") : open(c))));
    if (closed) score.after(el("p", "", `Você concluiu a etapa "${stage.title}".${all ? " O diploma é seu." : ""}`));
    $("pr-result").append(review());
    if (missed.length) $("pr-result").append(el("h3", "", "Para rever"), ...missed.map((m) => MC.conceptItem(m, srs)));
  }

  MC.initExam = async function () {
    const id = location.hash.split("/")[1];
    if (!X.board) {
      X.board = new MC.Board($("pr-board"), $("pr-arrowLayer"), { getGame: () => new Chess(), interactive: false, choosePromo: true });
      X.board.render();
      $("pr-skip").onclick = () => { $("pr-skip").disabled = true; X.ex.skip(); };
    }
    try { await L.load(); } catch (e) { $("pr-ask").textContent = FAIL; return; }
    if (location.hash.split("/")[1] !== id) return;
    const c = K.find(id);
    if (!c) { MC.goTo("curso"); return; }
    X.ex = X.ex || MC.exercisePlayer("pr", X.board, answered, true);
    $("pr-name").textContent = "Prova: " + c.name;
    document.title = `Prova: ${c.name} | MagnumChess`;
    if (X.course === c && X.ok.length < X.list.length) return; // came back in the middle of it
    X.course = c;
    const s = MC.keep.get("exam"), list = s && s.c === id && Array.isArray(s.ids) ? s.ids.map((x) => L.exById[x]) : [];
    if (list.length && list.every(Boolean) && Array.isArray(s.ok) && s.ok.length && s.ok.length < list.length) offer({ list, ok: s.ok, given: Array.isArray(s.given) ? s.given.map(String) : [] }); else start();
  };
})(window.MC);

"use strict";
// The scale of a lesson: pieces on two pans, by their worth; a star is a weight that the points do not show.
// Which topics use it, and with what words: data/library/balanca.json
(function (MC) {
  const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, "*": 0 }, NAME = { p: "peão", n: "cavalo", b: "bispo", r: "torre", q: "dama" }, SIDES = ["left", "right"];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const drawn = (k, color) => (k === "*" ? MC.icon("star") : MC.piece(k, color));

  MC.scale = function (box) {
    const load = { left: [], right: [] }, pans = {}, names = { left: "", right: "" };
    for (const s of SIDES) { const pan = (pans[s] = el("div", "pan " + s)); pan.append(el("b"), el("div", "load"), el("small")); }
    box.replaceChildren(el("div", "beam"), el("div", "post"), pans.left, pans.right);
    const pile = (s) => pans[s].querySelector(".load"), sum = (s) => load[s].reduce((t, k) => t + WORTH[k], 0), stars = (s) => load[s].filter((k) => k === "*").length;

    const S = {
      // points of the right side less those of the left, without the stars
      diff: () => sum("right") - sum("left"),
      weigh() {
        const lean = S.diff() + stars("right") - stars("left");
        box.style.setProperty("--lean", Math.max(-1, Math.min(1, lean / 5)));
        box.classList.toggle("level", !lean && !!load.left.length);
        for (const s of SIDES) pans[s].querySelector("b").textContent = load[s].length ? sum(s) : "";
        box.setAttribute("aria-label", "Balança. " + SIDES.map((s) => `${names[s]}: ${sum(s)}${stars(s) ? ` e ${stars(s)} de peso extra` : ""}`).join("; ") + ".");
      },
      clear(left, right) {
        Object.assign(names, { left, right });
        for (const s of SIDES) { load[s].length = 0; pile(s).replaceChildren(); pans[s].querySelector("small").textContent = names[s]; }
        S.weigh();
      },
      // onTake: the piece may be touched, and leaves the pan
      put(s, k, color, onTake) {
        const item = el(onTake ? "button" : "span", "land");
        item.append(drawn(k, color));
        if (onTake) { item.setAttribute("aria-label", "Tirar " + NAME[k]); item.onclick = () => { load[s].splice([...pile(s).children].indexOf(item), 1); item.remove(); S.weigh(); onTake(); }; }
        load[s].push(k);
        pile(s).append(item);
        MC.sound.fx(k === "*" ? "glint" : "take");
        S.weigh();
      },
      // the same, coming through the air from where the piece was
      async fly(from, s, k, color) {
        if (MC.motion.on() && from) {
          const a = from.getBoundingClientRect(), b = pile(s).getBoundingClientRect(), size = Math.min(a.width, 52), item = el("div", "flying");
          item.style.width = item.style.height = size + "px";
          item.append(drawn(k, color));
          document.body.append(item);
          const x0 = a.left + (a.width - size) / 2, y0 = a.top + (a.height - size) / 2, x1 = b.left + (b.width - size) / 2, y1 = b.bottom - size, at = (x, y, more) => ({ transform: `translate(${x}px, ${y}px) ${more}` });
          await item.animate([at(x0, y0, "scale(1)"), at((x0 + x1) / 2, Math.min(y0, y1) - 50, "scale(1.4) rotate(160deg)"), at(x1, y1, "scale(1) rotate(360deg)")], { duration: 560, easing: "ease-in" }).finished.catch(() => {});
          item.remove();
        }
        S.put(s, k, color);
      },
    };
    return S;
  };
  MC.scale.WORTH = WORTH;
  MC.scale.NAME = NAME;
})(window.MC);

"use strict";
// Screen of a lesson (#licao/<topic>): one thing at a time, without header or menu. Magno shows the example, says how to think
// and asks; where it helps, a scale weighs what was captured. The exercises that were missed come back at the end.
(function (MC) {
  const $ = MC.$, L = MC.library;
  // steps: ids in the order they are played; the first n are the lesson, the others came back. i = the one on the screen.
  // missed: ids that were not right at the first try; xp: how much the player had at the beginning; turn: an animation of an older step must not go on
  const U = { c: null, steps: [], i: 0, n: 0, missed: [], xp: 0, run: 0, ex: null, board: null, scale: null, turn: 0 };

  const keep = (i) => MC.keep.set("unit", { id: U.c.id, steps: U.steps, i, n: U.n, missed: U.missed, xp: U.xp });
  const miss = (x) => { if (!U.missed.includes(x.id)) U.missed.push(x.id); };
  const word = (text, cls = "") => { $("li-foot").className = "foot " + cls; $("li-why").textContent = text; $("li-more").hidden = !cls; $("li-more").open = false; };
  function main(label, go, on) {
    $("li-go").textContent = label;
    $("li-go").onclick = go;
    $("li-go").disabled = !on;
    $("li-go").classList.toggle("primary", on);
  }
  const say = (text, mood) => MC.magno.tell(text, { quiet: true, stay: true, mood });
  const step = (c, id) => L.exById[id] || (c.looks || []).find((x) => x.id === id);
  const seenOnly = (x) => ["show", "build", "think"].includes(x.kind); // nothing to answer
  const asked = (list) => list.filter((id) => !seenOnly(step(U.c, id)));
  const progress = (part) => $("li-prog").style.setProperty("--v", (100 * (U.i + part)) / U.steps.length);
  const square = (sq) => $("li-board").querySelector(`[data-sq="${sq}"]`);
  const li = (text, i) => { const e = document.createElement("li"); e.textContent = text; e.style.setProperty("--i", i); return e; };
  const option = (cls, content, go) => { const b = document.createElement("button"); b.className = cls; b.append(...content); b.onclick = go; return b; };

  // ---------- The example: the arrow shows the next move, and the student plays it on the board or with the button ----------
  function show(x) {
    const g = L.game(x.start), b = U.board, me = g.turn(), t = x.trade, turn = U.turn;
    let ply = 0, busy = false;
    Object.assign(b, { flip: me === "b", stars: [], sel: null, hint: null });
    const next1 = () => x.line[ply] && g.moves({ verbose: true }).find((m) => m.san === x.line[ply]);
    const draw = (last) => { const mv = next1(); b.marks = ply ? [] : x.marks; b.setLastMove(last); b.render(); b.setArrow(mv ? mv.from + mv.to : null); progress(ply / (x.line.length + 1)); };
    const play = () => {
      if (busy) return false;
      const before = new Chess(g.fen()), mv = g.move(x.line[ply++]), more = ply < x.line.length;
      draw(mv);
      say(MC.tellMove(before, mv.san));
      main(more ? (ply % 2 ? "E agora?" : "E depois?") : t ? "Como ficou a conta?" : "Por quê?", more ? play : t ? count : why, true);
      if (t && mv.captured) {
        busy = true;
        $("li-go").disabled = true;
        // after the board has drawn the capture
        setTimeout(async () => { if (turn === U.turn) await U.scale.fly(square(mv.to), mv.color === me ? "left" : "right", mv.captured, mv.color === "w" ? "b" : "w"); if (turn !== U.turn) return; busy = false; $("li-go").disabled = false; }, MC.motion.on() ? 300 : 0);
      }
      return true;
    };
    const why = () => { say(x.last, "feliz"); progress(.95); main("Entendi", next, true); };
    function count() {
      const [won, lost] = ["left", "right"].map((s) => +$("li-scale").querySelector(`.${s} b`).textContent || 0);
      say(won === lost ? `${won} a ${lost}: nos pontos, empatou. ${t.find ? "Ficou tudo igual?" : "Então o que mudou?"}` : won > lost ? `Você ganhou ${won} e perdeu ${lost}.` : `Você ganhou ${won}, mas perdeu ${lost}.`, won < lost ? "pensa" : "calmo");
      main(t.find ? "Falta pesar uma coisa" : won === lost ? "O que mudou?" : "Por quê?", t.find ? find : why, true);
    }
    // the pieces already in play weigh too: each one that is found throws a star on the scale
    function find() {
      const f = t.find, left = new Set(f.squares);
      say(f.ask);
      main(`Faltam ${left.size}`, null, false);
      b.opts.onSquare = async (sq) => {
        if (!left.has(sq)) { if (!f.squares.includes(sq)) { const p = g.get(sq); MC.sound.fx("wrong"); say(!p ? "Essa casa está vazia." : p.color === me ? "Essa é sua. Procure as do adversário." : p.type === "k" ? "O rei não conta." : p.type === "p" ? "Esse é um peão. Procure as peças." : "Essa ainda não saiu de casa.", "pensa"); } return; }
        left.delete(sq);
        b.marks = f.squares.filter((s) => !left.has(s));
        b.render();
        main(left.size ? `Faltam ${left.size}` : "Achou todas!", null, false);
        await U.scale.fly(square(sq), "right", "*");
        if (turn !== U.turn || left.size || !b.opts.onSquare) return;
        b.opts.onSquare = null;
        MC.magno.react(true);
        say(f.after, "pensa");
        main("Entendi", why, true);
      };
    }
    Object.assign(b.opts, { getGame: () => g, interactive: true, onSquare: null, onMove(from, to) {
      const mv = next1();
      if (mv && mv.from === from && mv.to === to) return play();
      say(mv ? "Primeiro siga a seta. Depois é a sua vez." : "O exemplo acabou. Toque no botão amarelo.");
      return false;
    } });
    draw(null);
    if (t) {
      U.scale.clear("Você ganhou", "Você perdeu");
      say(t.ask);
      main("Mostre", play, true);
    } else {
      say(x.first);
      main(x.line.length ? "Quero ver" : "Me explique", x.line.length ? play : why, true);
    }
  }

  // ---------- Build: which pieces weigh the same as another? ----------
  function build(x) {
    const { WORTH, NAME } = MC.scale;
    let done = false;
    say(x.ask);
    U.scale.clear("Suas peças", { q: "Uma dama", r: "Uma torre" }[x.target]);
    U.scale.put("right", x.target, "b");
    const refresh = () => {
      const d = U.scale.diff();
      $("li-opts").querySelectorAll("button").forEach((b) => (b.disabled = d <= 0));
      main(d > 0 ? `Faltam ${d}` : d < 0 ? "Passou: toque numa peça para tirar" : "Entendi", next, !d);
      if (d || done) return;
      done = true;
      $("li-scale").querySelectorAll("button").forEach((b) => (b.disabled = true));
      $("li-opts").replaceChildren();
      MC.sound.fx("right");
      MC.magno.react(true);
      say(x.after, "feliz");
    };
    $("li-opts").replaceChildren(...["r", "b", "n", "p"].filter((k) => k !== x.target).map((k) => {
      const b = option("item", [MC.piece(k, "w"), String(WORTH[k])], () => { U.scale.put("left", k, "w", refresh); refresh(); });
      b.setAttribute("aria-label", `Pôr ${NAME[k]}, vale ${WORTH[k]}`);
      return b;
    }));
    refresh();
  }

  // ---------- The way to think, one short step for each touch, and the mistake to avoid ----------
  function think(x) {
    const text = x.concept.mistakes, wrong = text[0].toLowerCase() + text.slice(1);
    let n = 0;
    $("li-think").replaceChildren();
    const more = () => {
      if (n) MC.sound.fx("step");
      $("li-think").append(li(x.list[n++], 0));
      progress(n / (x.list.length + 1));
      if (n < x.list.length) return main("E depois?", more, true);
      main("E o que evitar?", () => { say("Um erro comum: " + wrong, "pensa"); main("Entendi", next, true); }, true);
    };
    say("Na partida, pense nesta ordem.");
    more();
  }

  function open() {
    const x = step(U.c, U.steps[U.i]), back = U.i >= U.n, only = seenOnly(x), side = x.side;
    U.turn++;
    keep(U.i);
    word("");
    $("li-scale").hidden = !(x.trade || x.kind === "build" || side);
    // what the screen holds: a question about an idea needs no board
    const talk = x.kind === "choice" && (x.idea || !x.start);
    $("li-work").className = "stage " + (only ? x.kind : x.kind === "order" ? "order" : talk ? "talk-only" : x.kind === "choice" ? "choice" : "");
    $("li-work").classList.toggle("weighs", !!x.trade);
    $("li-work").classList.toggle("alone", x.kind === "think" || (talk && !side)); // room for a large Magno
    if (only) {
      $("li-opts").replaceChildren();
      $("li-opts").classList.remove("moves");
      $("li-status").textContent = $("li-ask").textContent = "";
      $("li-count").textContent = { show: "Veja", build: "Monte", think: "Pense" }[x.kind];
      progress(0);
      return { show, build, think }[x.kind](x);
    }
    const list = asked(U.steps.slice(0, U.n)), n = list.indexOf(x.id) + 1;
    U.ex.load(x);
    main("Continuar", next, false);
    $("li-count").textContent = back ? `De novo: ${U.i - U.n + 1} de ${U.steps.length - U.n}` : `${n} de ${list.length}`;
    progress(0);
    if (side) { U.scale.clear(...side.names); for (const s of ["left", "right"]) [...side[s]].forEach((k) => U.scale.put(s, k, s === "left" ? "w" : "b")); }
    say(x.ask);
  }
  // Two misses in a row bring the easier questions forward, and three right ones the harder. Lessons made by hand keep their order
  function adapt(ok) {
    U.run = ok ? Math.max(1, U.run + 1) : Math.min(-1, U.run - 1);
    if (U.c.unit.own || (U.run !== -2 && U.run !== 3)) return;
    const rest = L.reorder(U.steps.slice(U.i + 1, U.n).map((id) => step(U.c, id)), U.run > 0).map((x) => x.id);
    U.run = 0;
    U.steps.splice(U.i + 1, rest.length, ...rest);
  }
  function next() {
    U.i++;
    if (U.i < U.steps.length) open(); else end();
  }
  function answered(ok) {
    const x = U.ex.x, back = U.i >= U.n;
    if (!ok) miss(x);
    if (!back) adapt(!U.missed.includes(x.id));
    if (!back && U.missed.includes(x.id)) U.steps.push(x.id);
    keep(U.i + 1);
    progress(1);
    word(x.why, "ok");
    main("Continuar", next, true);
    $("li-go").focus({ preventScroll: true });
    if (x.side) for (let i = 0; i < x.side.stars; i++) U.scale.put("left", "*");
  }
  function wrong() {
    miss(U.ex.x);
    keep(U.i);
    word(U.ex.said[0].p[0], "err");
    main("Tentar de novo", () => { word(""); main("Continuar", next, false); }, true);
  }

  function end() {
    const all = asked(U.steps.slice(0, U.n)).length, right = all - U.missed.length, stars = 1 + (right >= all * .7) + (right === all);
    U.turn++;
    MC.keep.drop("unit");
    const back = MC.profile.lessonDone();
    if (!MC.profile.get().seen[U.c.id]) MC.profile.set("seen." + U.c.id, true);
    $("li-work").hidden = true;
    $("li-end").hidden = false;
    $("li-count").textContent = "";
    $("li-prog").style.setProperty("--v", 100);
    $("li-endname").textContent = U.c.unit.name;
    $("li-stars").replaceChildren(...[1, 2, 3].map((n) => { const s = MC.icon("star"); if (n <= stars) s.classList.add("got"); return s; }));
    $("li-stars").setAttribute("aria-label", `${stars} de 3 estrelas nesta lição`);
    $("li-ok").textContent = `${right} de ${all}`;
    $("li-xp").textContent = "+" + Math.max(0, MC.profile.xp() - U.xp);
    $("li-take").replaceChildren(...U.c.summary.map(li));
    $("li-out").textContent = { biblioteca: "Voltar à Biblioteca", torre: "Voltar à Torre", pensar: "Voltar ao fantasma" }[MC.lessonFrom] || "Voltar à trilha";
    MC.effects.scene("done", "Lição concluída", U.c.unit.name);
    say(right === all ? "Tudo certo de primeira. Leve isto para a partida:" : "Você refez o que errou. É assim que se aprende. Leve isto para a partida:", "feliz");
    if (back) MC.toast(`Sua sequência voltou: ${back} dias de estudo.`);
    $("li-out").focus({ preventScroll: true });
  }

  // the first topic of a stage opens the stage too
  function begin(c) {
    const K = MC.course, stage = K.stages.find((y) => y.courses.includes(c.course)), srs = MC.srs.all();
    if (!stage.courses.some((x) => K.started(x, srs) || K.result(x))) MC.effects.scene("stage", ...stage.title.split(": "));
  }

  MC.initUnit = async function () {
    const id = location.hash.split("/")[1];
    if (!U.board) {
      U.board = new MC.Board($("li-board"), $("li-arrowLayer"), { getGame: () => new Chess(), interactive: false, choosePromo: true });
      U.scale = MC.scale($("li-scale"));
      U.ex = MC.exercisePlayer("li", U.board, answered);
      U.ex.onMiss = wrong;
      const other = () => ({ biblioteca: "biblioteca", torre: "torre", pensar: "pensar/fantasma" })[MC.lessonFrom]; // back to where the topic was opened
      $("li-close").onclick = () => { U.turn++; MC.goTo(other() || "curso"); }; // every answer is already kept
      $("li-out").onclick = () => { if (other()) MC.goTo(other()); else MC.closeStop(U.c.stop, U.c); };
      $("li-read").onclick = () => MC.openConcept(U.c.id);
    }
    try { await L.load(); } catch (e) { MC.toast("Não foi possível carregar a lição. Verifique a internet e tente de novo."); return MC.goTo("curso"); }
    if (location.hash.split("/")[1] !== id) return; // left while loading
    const c = L.byId[id], old = MC.keep.get("unit");
    if (!c) return MC.goTo("biblioteca/" + id); // there it says that the address does not exist
    document.title = c.unit.name + " | MagnumChess";
    $("li-name").textContent = c.unit.name;
    $("li-work").hidden = false;
    $("li-end").hidden = true;
    U.c = c;
    if (old && old.id === id && old.steps.every((k) => { const x = step(c, k); return x && (seenOnly(x) || L.hands(x)); })) Object.assign(U, { steps: old.steps, i: old.i, n: old.n, missed: old.missed, xp: old.xp });
    else { const steps = c.unit.steps.map((x) => x.id); Object.assign(U, { steps, i: 0, n: steps.length, missed: [], xp: MC.profile.xp() }); begin(c); }
    U.run = 0;
    if (id === "torre" && !U.i) MC.scenes.once("desce"); // he is a rook: he shows it himself
    if (U.i < U.steps.length) open(); else end();
  };
})(window.MC);

"use strict";
// Faculdade: the culture around the game, experiments, problems, the map of what is known and the final work.
// #faculdade is the hall; #faculdade/<id> opens one text, one problem ("composicao") or the final work ("mestrado").
(function (MC) {
  const $ = MC.$, NS = "http://www.w3.org/2000/svg";
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
  const date = (at) => new Date(at).toLocaleDateString("pt-BR");
  const AREAS = [
    ["magna", "Aulas magnas", "Uma partida clássica por semana, com perguntas no meio."],
    ["jogadores", "Grandes jogadores", "Quem foi, o que pensava e o que dá para copiar hoje."],
    ["historia", "História", "De onde veio o jogo e como ele mudou."],
    ["experimentos", "Experimentos", "Uma posição, um detalhe trocado. Preveja o efeito."],
    ["pergunta", "Perguntas sem resposta fácil", "Escolha um lado. O Magno defende o outro."],
    ["computador", "Xadrez e computador", "Como as máquinas jogam e como usá-las bem."],
    ["torneio", "Vida de torneio", "Regras, relógio e o dia seguinte."],
  ];
  const FAIL = "Não foi possível carregar a Faculdade. Verifique a internet e abra a tela de novo.";
  const C = { data: null, loading: null, board: null, game: new Chess(), onMove: null, turn: 0, line: [], at: 0 };

  MC.college = {
    load() {
      const get = async (f) => { const r = await fetch(`data/college/${f}.json`); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
      return (C.loading = C.loading || Promise.all([get("textos"), get("problemas"), MC.library.load()]).then(([t, p]) => (C.data = { ...t, problems: p })).catch((e) => { C.loading = null; throw e; }));
    },
    games: () => (C.data ? C.data.games : {}),
    // the lecture of the week: the same one for everybody, from Monday to Sunday
    weekly(items, now = Date.now()) { const all = items.filter((x) => x.area === "magna"); return all[Math.floor(((now - new Date(now).getTimezoneOffset() * 60000) / 86400000 + 3) / 7) % all.length]; }, // day 0 was a Thursday; midnight is the one of the player
  };
  const seen = (id) => MC.profile.get().texts[id];
  function done(id, ok, n) {
    if (!seen(id)) MC.profile.bump("think");
    MC.profile.set("texts", { ...MC.profile.get().texts, [id]: { ok, n, at: Date.now() } });
  }

  // a position worth keeping, from any screen
  MC.keepPosition = function (fen) {
    const all = MC.profile.get().studies;
    if (all.some((s) => s.fen === fen)) return MC.toast("Esta posição já está no seu caderno de estudos.");
    if (all.length >= 200) return MC.toast("O caderno de estudos está cheio: são 200 posições. Apague alguma antes.");
    MC.profile.set("studies", [{ at: Date.now(), fen, text: "" }, ...all]);
    MC.toast("Posição guardada em Faculdade, Caderno de estudos.");
  };

  // ---------- the hall ----------
  const item = (title, small, go, mark) => { const b = button("item", "", go), t = el("span", "", title); t.append(el("small", "", small)); b.append(t); if (mark) b.append(MC.icon("check")); return b; };

  // every concept is a star; the lines are what one needs from the other. The list for who cannot see it is the Biblioteca itself
  function sky() {
    const L = MC.library, srs = MC.srs.all(), groups = L.all.reduce((o, c) => ((o[c.module.id] = o[c.module.id] || []).push(c), o), {});
    const svg = $("fa-sky"), ids = Object.keys(groups), at = {}, make = (tag, o, text) => { const e = document.createElementNS(NS, tag); for (const k in o) e.setAttribute(k, o[k]); if (text) e.textContent = text; return e; };
    const states = Object.fromEntries(L.all.map((c) => [c.id, L.state(c, srs)])), state = (c) => states[c.id];
    const cols = innerWidth < 700 ? 2 : 3, W = 260, H = 250, rows = Math.ceil(ids.length / cols);
    svg.setAttribute("viewBox", `0 0 ${cols * W} ${rows * H}`);
    ids.forEach((id, g) => groups[id].forEach((c, i) => { const r = 15 * Math.sqrt(i + .4), a = i * 2.39996; at[c.id] = [(g % cols) * W + W / 2 + r * Math.cos(a), Math.floor(g / cols) * H + H / 2 + 12 + r * Math.sin(a)]; }));
    const lines = make("g", { class: "links" }), stars = make("g", {}), names = make("g", { class: "names" });
    L.all.forEach((c) => c.requires.forEach((r) => at[r] && at[c.id] && lines.append(make("line", { x1: at[r][0], y1: at[r][1], x2: at[c.id][0], y2: at[c.id][1], class: state(c) !== "novo" && state(L.byId[r]) !== "novo" ? "lit" : "" }))));
    L.all.forEach((c) => { const s = make("circle", { cx: at[c.id][0], cy: at[c.id][1], r: 5, class: "star " + state(c), "data-id": c.id }); s.append(make("title", {}, c.name)); stars.append(s); });
    ids.forEach((id, g) => names.append(make("text", { x: (g % cols) * W + W / 2, y: Math.floor(g / cols) * H + 16 }, groups[id][0].module.title)));
    svg.replaceChildren(lines, stars, names);
    svg.onclick = (e) => { const s = e.target.closest("[data-id]"); if (s) MC.openConcept(s.dataset.id); };
    const lit = L.all.filter((c) => state(c) !== "novo").length;
    svg.setAttribute("aria-label", `Mapa do conhecimento: ${lit} de ${L.all.length} conceitos acesos`);
    $("fa-lit").textContent = `${lit} de ${L.all.length} conceitos acesos. Toque em uma estrela para abrir. A lista completa está na Biblioteca.`;
  }

  function studies() {
    const all = MC.profile.get().studies, box = $("fa-studies");
    if (!all.length) return box.replaceChildren(el("p", "note", "Guarde posições pela Análise, pelo Laboratório ou pelo relatório de uma partida. Aqui você escreve o que aprendeu com cada uma."));
    box.replaceChildren(...all.map((s, i) => {
      const f = el("figure", "mini"), c = el("figcaption"), field = el("div", "field"), lab = el("label", "", `Nota de ${date(s.at)}`), t = el("textarea"), row = el("div", "ctrl"), drop = button("", "Apagar", () => {
        if (!drop.dataset.sure) { drop.dataset.sure = "1"; drop.textContent = "Apagar mesmo?"; return; }
        MC.profile.set("studies", MC.profile.get().studies.filter((x) => x.fen !== s.fen));
        studies();
      });
      t.id = "fa-note-" + i; lab.htmlFor = t.id; t.rows = 3; t.maxLength = 2000; t.value = s.text;
      t.onchange = () => MC.profile.set("studies", MC.profile.get().studies.map((x) => (x.fen === s.fen ? { ...x, text: t.value } : x)));
      field.append(lab, t);
      row.append(button("", "Abrir", () => MC.openFenInAnalysis(s.fen)), drop);
      c.append(field, row);
      f.append(MC.miniBoard(s.fen, null, s.fen.split(" ")[1] === "b"), c);
      return f;
    }));
  }

  function advanced() {
    const K = MC.course, old = K.recycle(), rook = K.free[0], r = K.result(rook), th = MC.profile.get().thesis[0], srs = MC.srs.all(), known = rook.concepts.filter((c) => MC.library.state(c, srs) !== "novo").length;
    $("fa-recycle").replaceChildren(...(old.length ? old.slice(0, 4).map(({ e, at }) => item(e.of.name, `Aprovado ou conferido em ${date(at)}. Seis questões.`, () => MC.goTo(`curso/${e.id}/prova`))) : [el("p", "note", "Dois meses depois de uma aprovação, a disciplina volta aqui com seis questões. Só para ver o que ficou.")]));
    $("fa-special").replaceChildren(
      el("p", "", "Finais de torre são os que mais aparecem. Nove tópicos, puzzles próprios e uma prova de doze questões."),
      el("p", "note", `${known} de ${rook.concepts.length} tópicos começados.${r ? ` ${r.pass ? "Especialista" : "Última tentativa"}: ${r.ok} de ${r.n} em ${date(r.at)}.` : ""}`),
      ...rook.concepts.map((c) => MC.conceptItem(c, srs)),
      button("", "Puzzles de finais de torre", () => MC.openPuzzles("rookEndgame")), button(known === rook.concepts.length ? "primary" : "", "Fazer a prova", () => MC.goTo(`curso/${rook.id}/prova`)));
    $("fa-thesis").textContent = th ? `Última defesa em ${date(th.at)}. Fazer outra mostra o quanto você mudou.` : "Três posições. Em cada uma, você escreve o que vê, joga o seu lance e compara com o motor. Recomendado depois da terceira etapa do Curso.";
  }

  MC.initCollege = async function () {
    try { await MC.college.load(); } catch (e) { $("fa-lead").textContent = FAIL; return; }
    const items = C.data.items, week = MC.college.weekly(items);
    $("fa-lead").textContent = week.lead;
    $("fa-week").textContent = week.title;
    $("fa-go").onclick = () => MC.goTo("faculdade/" + week.id);
    $("fa-areas").replaceChildren(...AREAS.map(([id, name, about]) => {
      const all = items.filter((x) => x.area === id), d = el("details"), s = el("summary", "", name), box = el("div", "library");
      s.append(el("span", "note", `${all.filter((x) => seen(x.id)).length} de ${all.length}`));
      box.append(el("p", "note", about), ...all.map((x) => item(x.title, x.lead, () => MC.goTo("faculdade/" + x.id), !!seen(x.id))));
      d.append(s, box);
      return d;
    }));
    const solved = C.data.problems.filter((p) => seen("comp-" + p.id)).length;
    $("fa-compose").textContent = `${solved} de ${C.data.problems.length} problemas resolvidos.`;
    $("fa-solve").onclick = () => MC.goTo("faculdade/composicao");
    $("fa-create").onclick = () => MC.goTo("lab");
    $("fa-defend").onclick = () => MC.goTo("faculdade/mestrado");
    sky(); studies(); advanced();
  };

  // ---------- one text ----------
  function show(fen, flip) {
    C.game.load(fen);
    C.board.flip = !!flip;
    C.board.sel = null; C.board.marks = [];
    C.board.setLastMove(null);
    C.board.render();
    C.board.setArrow(null);
  }
  function play(f) { C.onMove = f; C.board.opts.interactive = !!f; C.board.render(); }
  const say = (t, cls) => { $("le-status").textContent = t; $("le-dot").className = "dot " + (cls || ""); };
  function goLine(i) {
    C.at = Math.max(0, Math.min(C.line.length, i));
    const g = new Chess(); let last = null;
    C.line.slice(0, C.at).forEach((s) => (last = g.move(s)));
    show(g.fen(), C.flip);
    if (last) { C.board.setLastMove(last); C.board.render(); }
    $("le-caption").textContent = last ? `${Math.ceil(C.at / 2)}${C.at % 2 ? "." : "…"} ${last.san}` : "Posição inicial";
    $("le-prev").disabled = !C.at;
    $("le-next").disabled = C.at === C.line.length || (C.wait !== null && C.at >= C.wait);
  }
  // questions one after the other, the right option first in the data; end(right, asked)
  function quiz(list, end) {
    let i = 0, right = 0;
    const ask = () => {
      const x = list[i];
      if (!x) return end(right, list.length);
      $("le-ask").textContent = x.q;
      if (x.ply !== undefined) { C.wait = x.ply; goLine(x.ply); }
      say(list.length > 1 ? `Pergunta ${i + 1} de ${list.length}.` : "", "");
      const all = shuffle(x.options.map((t, n) => ({ n, t }))).map(({ n, t }) => ({ n, b: button("item", t, () => {
        all.forEach((y) => { y.b.disabled = true; if (!y.n) { y.b.classList.add("on"); y.b.append(MC.icon("check")); } });
        if (n) all.find((y) => y.n === n).b.append(MC.icon("close")); else right++;
        MC.effects.answer(C.board, !n);
        say(x.why, n ? "err" : "ok");
        if (x.ply !== undefined) { C.wait = null; goLine(x.ply + 1); }
        if (C.item.after) reveal();
        i++;
        next(list[i] ? "Próxima pergunta" : "Concluir", ask);
      }) }));
      $("le-opts").replaceChildren(...all.map((y) => y.b));
      next("");
    };
    ask();
  }
  function next(label, f) { const b = $("le-go"); b.hidden = !label; if (label) { b.textContent = label; b.onclick = f; } }
  const reveal = () => { $("le-caption").textContent = "Depois da mudança"; };
  function finish(id, ok, n) {
    done(id, ok, n);
    $("le-ask").textContent = "Lido.";
    $("le-opts").replaceChildren();
    say(n ? `${ok} de ${n} certas.` : "Conversa encerrada.", "ok");
    const all = C.data.items.filter((x) => x.area === C.item.area), after = all[all.indexOf(C.item) + 1];
    next(after ? "Seguir para: " + after.title : "Voltar à Faculdade", () => MC.goTo(after ? "faculdade/" + after.id : "faculdade"));
  }

  function openText(x) {
    C.item = x;
    $("le-name").textContent = x.title;
    $("le-lead").textContent = x.lead;
    document.title = x.title + " | MagnumChess";
    $("le-text").replaceChildren(...x.parts.flatMap((p) => [el("h2", "", p.h), el("p", "", p.p)]));
    const g = x.game && (C.data.games[x.game] || MC.library.index.games[x.game]);
    $("le-col").hidden = !g && !x.fen;
    $("le-line").hidden = !g;
    C.line = g ? g.moves.split(" ") : [];
    C.wait = null; C.flip = false;
    if (g) { goLine(0); $("le-text").prepend(el("p", "note", `${g.title}. ${g.players}.`)); }
    else if (x.after) { show(x.after, x.after.split(" ")[1] === "b"); $("le-caption").textContent = "Já com a mudança"; $("le-text").replaceChildren(el("h2", "", "Antes da mudança"), MC.miniBoard(x.fen, null, x.after.split(" ")[1] === "b"), button("", "Conferir com o motor", () => MC.openFenInAnalysis(x.after))); }
    else if (x.fen) { show(x.fen); $("le-caption").textContent = x.caption; }
    if (x.sides) return debate(x);
    quiz(x.ask, (ok, n) => finish(x.id, ok, n));
  }

  // Magno takes the side the student left, and then admits that both have a point
  function debate(x) {
    $("le-ask").textContent = "De que lado você fica?";
    say("", ""); next("");
    $("le-opts").replaceChildren(...x.sides.map((s) => button("item", s.name, () => {
      $("le-text").replaceChildren(el("h2", "", `Você: ${s.name}`), el("p", "", s.say), el("h2", "", "Magno"), el("p", "", s.against));
      $("le-ask").textContent = "E agora?";
      const end = (t) => () => { $("le-text").append(el("h2", "", "Fechando"), el("p", "", `${t} ${x.end}`)); finish(x.id, 0, 0); };
      $("le-opts").replaceChildren(button("item", "Mantenho a minha posição", end("Gosto de gente firme.")), button("item", "Você me convenceu", end("Eu teria defendido o contrário com a mesma cara.")));
    })));
  }

  // ---------- problems of composition: find the key ----------
  // what makes the key work: the threat, or the lack of a good move for the other side
  function T(p) {
    const g = new Chess(p.fen); g.move(p.key);
    if (g.in_check()) return "A chave dá xeque, e cada resposta perde para um mate diferente.";
    const f = g.fen().split(" "), again = new Chess(); f[1] = "w"; f[3] = "-";
    const win = again.load(f.join(" ")) && again.moves().find((s) => s.endsWith("#"));
    return win ? `Ela ameaça ${win}. As defesas param essa ameaça, mas cada uma abre outro mate.` : "Ela não ameaça nada. As pretas estariam bem se pudessem passar a vez: qualquer lance delas abre um mate.";
  }
  function problem() {
    C.item = null;
    const all = C.data.problems, p = all.find((x) => !seen("comp-" + x.id)) || MC.pickOne(all), n = all.indexOf(p) + 1;
    $("le-name").textContent = "Composição";
    $("le-lead").textContent = "Problemas inventados: brancas jogam e dão mate em dois lances, contra qualquer defesa. Há um só primeiro lance.";
    $("le-text").replaceChildren(el("h2", "", "Como procurar"), el("p", "", "A chave costuma ser um lance quieto. Veja para onde o rei pode ir e prepare um mate para cada saída."), button("", "Criar um problema no Laboratório", () => MC.goTo("lab")));
    $("le-col").hidden = false; $("le-line").hidden = true;
    $("le-caption").textContent = `Problema ${n} de ${all.length}`;
    $("le-ask").textContent = "Brancas jogam. Mate em 2.";
    $("le-opts").replaceChildren();
    let clean = true;
    show(p.fen);
    say("Faça o primeiro lance das brancas.", "busy");
    next("Ver a solução", () => { clean = false; end(); });
    const end = () => {
      play(null);
      show(p.fen);
      C.board.setLastMove(C.game.move(p.key)); C.board.render();
      const after = C.game.fen(), ways = C.game.moves().map((r) => { const g = new Chess(after); g.move(r); return `${r}, ${g.moves().find((s) => s.endsWith("#"))}`; });
      if (clean) done("comp-" + p.id, 1, 1);
      MC.effects.answer(C.board, clean);
      $("le-text").replaceChildren(el("h2", "", `A chave: ${p.key}`), el("p", "", MC.tellMove(new Chess(p.fen), p.key)), el("p", "", T(p)), el("h3", "", "E contra cada defesa"), ...ways.map((w) => el("p", "note", w)));
      say(clean ? "Chave encontrada." : "Entenda o mate de cada saída e siga.", clean ? "ok" : "");
      next("Outro problema", problem);
    };
    play((m) => {
      if (m.san === p.key) { end(); return false; }
      const g = new Chess(p.fen); g.move(m);
      const hole = g.moves().find((r) => { g.move(r); const ok = g.moves().some((s) => s.endsWith("#")); g.undo(); return !ok; });
      say(hole ? `Depois de ${m.san}, as pretas jogam ${hole} e não há mate.` : `${m.san} termina a partida sem mate.`, "err");
      return false;
    });
  }

  // ---------- final work: three positions explained by the student ----------
  async function thesis() {
    C.item = null;
    const id = C.turn, items = [];
    $("le-name").textContent = "Mestrado";
    $("le-lead").textContent = "Escreva como se explicasse a um colega: o que o adversário quer, qual peça trabalha menos e por que o seu lance.";
    $("le-text").replaceChildren();
    $("le-col").hidden = false; $("le-line").hidden = true; $("le-opts").replaceChildren();
    say("Carregando posições…", "busy"); next("");
    let pool;
    try { const r = await fetch("data/library/posicoes.json"); if (!r.ok) throw new Error("HTTP " + r.status); pool = shuffle((await r.json()).calmas).slice(0, 3); } catch (e) { say("Não foi possível carregar as posições. Tente de novo com internet.", "err"); return; }
    if (id !== C.turn) return;
    const area = $("le-write");
    const step = (i) => {
      const x = pool[i], white = x.fen.split(" ")[1] === "w"; let mine = null;
      show(x.fen, !white);
      $("le-caption").textContent = `Posição ${i + 1} de 3. As ${white ? "brancas" : "pretas"} jogam.`;
      $("le-ask").textContent = "Escreva a sua explicação e faça o lance.";
      $("le-field").hidden = false;
      area.value = "";
      MC.fieldError(area);
      say("Falta o lance no tabuleiro.", "busy");
      play((m) => { mine = m; say(`Seu lance: ${m.san}. Para trocar, faça outro.`, "ok"); return false; });
      next(i < 2 ? "Entregar e seguir" : "Entregar o trabalho", () => {
        if (area.value.trim().length < 60) return MC.fieldError(area, "Escreva um pouco mais: pelo menos duas frases.");
        if (!mine) return say("Faça o seu lance no tabuleiro antes de entregar.", "err");
        items.push({ fen: x.fen, text: area.value.trim(), best: x.best, mine: mine.from + mine.to + (mine.promotion || ""), good: x.good });
        if (i < 2) step(i + 1); else end();
      });
    };
    const end = () => {
      play(null);
      $("le-field").hidden = true;
      MC.profile.set("thesis", [{ at: Date.now(), items: items.map(({ fen, text, best }) => ({ fen, text, best })) }, ...MC.profile.get().thesis].slice(0, 20));
      if (!seen("mestrado")) MC.profile.bump("think");
      const ok = items.filter((x) => x.mine === x.best || x.good.includes(x.mine)).length;
      done("mestrado", ok, 3);
      $("le-ask").textContent = "Trabalho entregue";
      say(`${ok} de 3 lances entre os melhores do motor. O texto quem confere é você: compare com o que a posição pedia.`, "ok");
      $("le-text").replaceChildren(...items.flatMap((x, i) => [el("h2", "", `Posição ${i + 1}`), MC.miniBoard(x.fen, null, x.fen.split(" ")[1] === "b"), el("h3", "", "Você escreveu"), el("p", "", x.text), el("h3", "", "O que o motor prefere"), el("p", "", `Você jogou ${MC.sanOf(x.fen, x.mine)}. ${MC.coach.suggest(x.fen, x.best)}`)]),
        el("h2", "", "Confira o seu texto"), (() => { const u = el("ul", "tips"); u.append(...["Falei do que o adversário queria?", "Apontei a peça que trabalha menos?", "Comparei com outro lance?", "Alguém que não viu a posição entenderia?"].map((t) => el("li", "", t))); return u; })());
      MC.effects.scene("stageEnd", "Trabalho entregue", "Mestrado");
      next("Voltar à Faculdade", () => MC.goTo("faculdade"));
    };
    step(0);
  }

  MC.initReader = async function () {
    const id = location.hash.split("/")[1], turn = ++C.turn;
    if (!C.board) {
      C.board = new MC.Board($("le-board"), $("le-arrowLayer"), { getGame: () => C.game, interactive: false, choosePromo: true, onMove: (from, to, promotion) => {
        const m = C.onMove && new Chess(C.game.fen()).move({ from, to, promotion: promotion || "q" });
        return m ? C.onMove(m) : false;
      } });
      $("le-prev").onclick = () => goLine(C.at - 1);
      $("le-next").onclick = () => goLine(C.at + 1);
      $("le-back").onclick = () => MC.goTo("faculdade");
    }
    $("le-field").hidden = true;
    play(null);
    next("");
    $("le-opts").replaceChildren();
    try { await MC.college.load(); } catch (e) { $("le-lead").textContent = FAIL; return; }
    if (turn !== C.turn) return;
    if (id === "composicao") return problem();
    if (id === "mestrado") return thesis();
    const x = C.data.items.find((y) => y.id === id);
    if (x) return openText(x);
    $("le-name").textContent = "Texto não encontrado";
    $("le-lead").textContent = "Este endereço não existe na Faculdade. Volte e escolha outro.";
    $("le-col").hidden = true;
    $("le-text").replaceChildren(); $("le-opts").replaceChildren(); $("le-ask").textContent = ""; say("", ""); next("");
  };
})(window.MC);

"use strict";
// Title screen: once a day, on the way to Início. core/first.js decides and shows it before the page is drawn; here it gets its words and closes.
// A touch outside the menu, or Escape, goes on to Início. With the animations off it never appears.
(function (MC) {
  const $ = MC.$, root = document.documentElement, open = () => root.classList.contains("to-title"), wait = [];
  let ready = false;

  function close() {
    if (!open()) return;
    root.classList.remove("to-title");
    document.querySelectorAll("body > [data-behind]").forEach((n) => { n.inert = false; n.removeAttribute("data-behind"); });
    MC.profile.set("shows.titulo", MC.profile.day());
    $("conteudo").focus({ preventScroll: true });
    wait.splice(0).forEach((fn) => fn());
  }
  const leave = (go) => () => { wait.length = 0; close(); go(); }; // another screen: what waited for Início is lost

  MC.title = {
    // now, or when the title closes
    then(fn) { if (open()) wait.push(fn); else fn(); },
    init() {
      if (ready || !open()) return;
      ready = true;
      for (const n of document.body.children) if (n !== $("title") && !n.inert && !["SCRIPT", "svg"].includes(n.tagName)) { n.inert = true; n.dataset.behind = ""; } // the keyboard stays in the menu
      const face = MC.magno.portrait("feliz"), items = [...$("title").querySelectorAll("button")];
      $("ti-magno").replaceChildren(face);
      $("ti-go").onclick = leave(() => MC.nextStep().go());
      $("ti-play").onclick = leave(() => MC.quickPlay());
      $("ti-home").onclick = close;
      $("title").onclick = (e) => { if (!e.target.closest(".menu-box")) close(); };
      $("title").onkeydown = (e) => {
        if (e.key === "Escape") return close();
        const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (!by) return;
        e.preventDefault();
        items[(items.indexOf(document.activeElement) + by + items.length) % items.length].focus();
        MC.sound.fx("cursor");
      };
      $("ti-go").focus();
      const p = MC.profile, save = `Nível ${p.level(p.xp())} · ${p.streakText()}`;
      $("ti-save").textContent = save;
      MC.library.load().then(() => { $("ti-save").textContent = `${save} · ${MC.nextStep().label}`; }).catch(() => {}); // without the course, the level is enough
    },
    close,
  };
})(window.MC);

"use strict";
// Início: one position a day and what to study next. Nothing here changes rating or progress.
(function (MC) {
  const $ = MC.$;
  const H = { board: null, game: new Chess(), p: null, day: "", idx: 0 };
  const say = (t, cls) => { $("hm-status").textContent = t; $("hm-dot").className = "dot " + cls; };

  // same position for the whole local day, a different one tomorrow
  MC.dailyPuzzle = function (pool, date) {
    return pool[Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000) % pool.length];
  };

  function onMove(from, to) {
    if (!H.p || H.idx >= H.p.solution.length) return false;
    const r = MC.stepLine(H.game, H.p.solution, H.idx, from, to);
    if (!r) return false;
    if (!r.ok) { say(`${r.sans ? r.sans[0] : "Esse lance"} não dá mate. Tente de novo.`, "err"); MC.effects.answer(H.board, false); return false; }
    H.idx = H.p.solution.length;
    H.board.opts.interactive = false;
    r.moves.forEach((m) => H.board.setLastMove(m));
    MC.effects.answer(H.board, true);
    say("Xeque-mate! Amanhã tem outra posição.", "ok");
    return true;
  }

  function loadDaily(all) {
    const now = new Date(), day = now.toDateString();
    if (H.day === day) return;
    if (!all.length) { say("Não foi possível carregar a posição. Recarregue a página.", "err"); return; }
    H.day = day;
    H.p = MC.dailyPuzzle(all, now);
    H.idx = 0;
    H.game.load(H.p.fen);
    H.board.opts.interactive = true;
    H.board.flip = H.game.turn() === "b";
    H.board.setLastMove(null);
    H.board.render();
    $("hm-ask").textContent = `Posição de hoje: ${H.game.turn() === "w" ? "brancas" : "pretas"} dão mate em 1 lance.`;
    say("Arraste a peça, ou clique nela e depois no destino.", "busy");
  }

  async function renderTodo() {
    let next = null;
    try {
      await MC.library.load();
      next = MC.skills.recommend()[0];
      const step = MC.nextStep();
      MC.title.then(() => greet(step.text));
      $("hm-gonote").textContent = step.label;
      $("hm-go").onclick = step.go;
      $("hm-go").disabled = false;
      MC.courseTrack($("hm-track"));
    } catch (e) { greet("Não foi possível carregar o curso. Verifique a internet e recarregue a página."); } // the other suggestions still show
    const box = $("hm-todo"), p = MC.profile.get();
    await MC.puzzlesReady; // what is due needs the whole set; everything above is already on the screen
    const due = await MC.review.count().catch(() => 0);
    const todo = [], g = MC.savedGame(), ex = MC.keep.get("exam"), of = ex && MC.course.byId[ex.c];
    if (MC.notes.past().list.length) todo.push(["repeat", "Você de antes", "Uma posição que venceu você há um mês", () => MC.goTo("pensar/antes")]);
    if (g) todo.push(["pawn", g.tower ? "Continuar a luta da Torre" : "Continuar a partida", `Contra ${g.foe}, ${MC.gameLength(g)}`, () => MC.goTo("treino")]);
    if (of && ex.ok.length) todo.push(["book", "Continuar a prova", `${of.name}, questão ${ex.ok.length + 1} de ${ex.ids.length}`, () => MC.goTo(`curso/${ex.c}/prova`)]);
    if (MC.profile.unsaved()) todo.push(["star", "Baixar um backup", "Limpar o navegador apaga o progresso. O arquivo guarda tudo", () => { MC.goTo("configuracoes"); $("bk-export").focus(); $("bk-export").scrollIntoView({ block: "center" }); }]);
    if (!p.test || !p.test.end) todo.push(["target", p.test ? `Continuar o desafio: ${MC.notes.times(MC.coach.GAMES - p.test.games.length, "partida", "partidas")}` : "Desafio do Magno", "Cinco partidas curtas para medir a sua força", MC.startTest]);
    if (!p.diag || !p.diag.end) todo.push(["target", p.diag && p.diag.answers ? "Continuar o diagnóstico" : "Fazer o diagnóstico", "Cerca de 40 perguntas, em 4 blocos, dão nota às suas competências", () => MC.goTo("diagnostico")]);
    else if (next) todo.push(["book", "Treinar: " + next.c.name, next.why, () => MC.goTo("competencias/" + next.c.id)]);
    todo.push(["eye", "Estudo de caso", "Uma posição em 5 etapas, da visão ao plano", () => MC.openChallenges("i")]);
    todo.push(["clock", MC.towerRun() ? `Continuar a Torre, andar ${MC.towerRun().floor + 1}` : "Subir a Torre", MC.towerText(), () => MC.goTo("torre")]);
    box.className = "tips";
    box.replaceChildren(...todo.slice(0, 4).map(([icon, title, why, open]) => {
      const b = document.createElement("button"), t = document.createElement("span"), s = document.createElement("small");
      b.className = "item";
      s.textContent = why;
      t.append(title, s);
      b.append(MC.icon(icon), t);
      b.onclick = open;
      return b;
    }));
    renderDay();
    door(due);
    renderSession(due);
  }

  // one main action on the screen: what is about to be forgotten, and without it the next step of the course
  function door(due) {
    $("hm-review").hidden = !due;
    $("hm-go").classList.toggle("primary", !due);
    $("hm-reviewnote").textContent = `${MC.notes.times(Math.min(due, MC.review.SIZE), "item", "itens")}, cerca de ${MC.notes.times(MC.review.minutes(due), "minuto", "minutos")}`;
    $("hm-review").onclick = MC.review.start;
  }

  // ---- a session with a beginning and an end, made of what is pending
  const STEPS = {
    rever: ["Rever o que está na hora", "O que você aprendeu e ia esquecer", () => MC.review.start()],
    puzzles: ["Cinco puzzles", "Aquecimento, na sua força", () => MC.openPuzzles("")],
    curso: ["Próxima parada do Curso", "Uma ideia nova, com exercícios", () => MC.nextStep().go()],
    pensar: ["Uma posição em voz alta", "Ameaça, candidatos e resposta", () => MC.goTo("pensar/voz")],
    partida: ["Uma partida", "Para usar o que você treinou", () => MC.quickPlay()],
  };
  function renderSession(due) {
    const today = new Date().toLocaleDateString("en-CA"), kept = MC.keep.get("session"), s = kept && kept.d === today && Array.isArray(kept.steps) && kept.steps.every((x) => Object.hasOwn(STEPS, x)) && Array.isArray(kept.seen) ? kept : null;
    $("hm-times").replaceChildren(...[5, 15, 30].map((min) => {
      const b = document.createElement("button"), on = !!s && s.min === min;
      b.className = "chip" + (on ? " on" : "");
      b.setAttribute("aria-pressed", on);
      b.textContent = `Tenho ${min} minutos`;
      b.onclick = () => { MC.keep.set("session", { d: today, min, steps: MC.notes.session(min, due), seen: [] }); renderSession(due); };
      return b;
    }));
    const left = s ? s.steps.filter((x) => !s.seen.includes(x)) : [];
    $("hm-session").replaceChildren(...(s ? s.steps.map((x) => {
      const [title, why, go] = STEPS[x], b = document.createElement("button"), t = document.createElement("span"), w = document.createElement("small"), seen = s.seen.includes(x);
      b.className = "item" + (seen ? " got" : x === left[0] ? " on" : "");
      w.textContent = why;
      t.append(title, w);
      b.append(t);
      if (seen) b.append(MC.icon("check"));
      b.onclick = () => { MC.keep.set("session", { ...s, seen: [...new Set([...s.seen, x])] }); go(); };
      return b;
    }) : []));
    const n = MC.notes.tomorrow();
    $("hm-tomorrow").textContent = s && !left.length ? `Sessão completa. ${n ? `Amanhã voltam ${n} ${n === 1 ? "posição" : "posições"} para rever.` : "Até amanhã."}` : n ? `Para amanhã: ${n} ${n === 1 ? "posição volta" : "posições voltam"} para rever.` : "";
  }

  function renderDay() {
    const goal = MC.profile.get().items, n = MC.events.today();
    $("hm-meter").style.setProperty("--v", Math.min(100, (100 * n) / goal));
    $("hm-xp").textContent = `${n >= goal ? `Meta cumprida: ${MC.notes.times(n, "item", "itens")} hoje.` : `${n} de ${goal} itens hoje.`} Exercício, puzzle e posição valem 1; partida vale 5.`;
    $("hm-streak").replaceChildren(MC.icon("flame"), MC.profile.streakText());
    $("hm-missions").replaceChildren(...MC.habit.missions().map((m) => {
      const b = document.createElement("button"), n = document.createElement("span");
      b.className = "item" + (m.now >= m.of ? " got" : "");
      n.className = "count";
      n.textContent = m.now >= m.of ? "Feita" : `${m.now} de ${m.of}`;
      b.append(m.text, n);
      b.onclick = () => MC.goTo(m.go);
      return b;
    }));
    const m = MC.habit.month(), lost = MC.profile.lost(), done = MC.profile.lessonsToday();
    $("hm-month").textContent = m.now >= m.of ? `Desafio de ${m.name} vencido: ${m.now} dias de estudo.` : `Desafio de ${m.name}: ${m.now} de ${m.of} dias de estudo.`;
    $("hm-month-meter").style.setProperty("--v", Math.min(100, (100 * m.now) / m.of));
    $("hm-mend").hidden = !lost || done >= 3;
    if (lost) $("hm-mend").textContent = `Trazer de volta a sequência de ${lost.n} dias: ${done} de 3 lições hoje`;
    $("hm-mend").onclick = () => { const n = MC.course.next(); if (n && n.c) MC.nextStep().go(); else MC.goTo("curso"); }; // an exam is not a lesson
  }

  // what Magno says on arrival; players from before he existed are introduced first
  function greet(next) {
    if (!$("tab-inicio").classList.contains("on")) return; // left while it loaded
    const p = MC.profile.get(), hour = new Date().getHours(), hi = hour < 5 || hour >= 18 ? "Boa noite" : hour < 12 ? "Bom dia" : "Boa tarde";
    if (!p.intro) return MC.magno.tell("Eu sou o Magno, o professor daqui. Seu progresso está guardado. Podemos nos apresentar?", { quiet: true, actions: [["Conhecer o Magno", () => MC.goTo("chegada")]] });
    // the computer asks for less movement and the player never chose: he asks, once
    if (p.settings.motion === null && !MC.motion.on()) return MC.magno.tell("Seu computador pede menos movimento, por isso estou parado. Quer me ver em ação?", { quiet: true, actions: [["Ligar animações", () => { MC.setMotion(true); MC.scenes.daily("entrada"); }], ["Deixar assim", () => MC.setMotion(false)]] });
    const risk = hour >= 17 ? MC.profile.atRisk() : 0;
    if (risk) return MC.magno.tell(`${hi}. Sua sequência de ${risk} dias termina hoje. Um exercício já a mantém.`, { actions: [["Fazer um agora", () => $($("hm-review").hidden ? "hm-go" : "hm-review").click()]] });
    const away = MC.notes.away(), task = MC.notes.homework(), name = p.name ? ", " + p.name : "";
    if (away >= 7) return MC.magno.tell(`${hi}${name}. Que bom ver você. Seu lugar está como você deixou. Começamos leve?`, { mood: "feliz", actions: [["Cinco minutos", () => { $("hm-times").firstElementChild.click(); $("hm-session").scrollIntoView({ block: "center" }); }], ["Só jogar", MC.quickPlay]] });
    if (task && !task.done && task.games.length) next = `Foco da semana: ${MC.notes.KIND[task.tag].focus} ${next}`;
    MC.magno.tell(`${hi}${p.name ? ", " + p.name : ""}. ${next}`, { quiet: true });
  }

  // the first time in the day, after the page is up
  const arrive = () => MC.title.then(() => { if ($("tab-inicio").classList.contains("on") && MC.profile.get().intro) MC.scenes.daily("entrada"); });

  MC.initHome = async function () {
    MC.title.init();
    if (document.readyState === "complete") arrive(); else addEventListener("load", () => setTimeout(arrive, 700), { once: true });
    if (!H.board) {
      H.board = new MC.Board($("hm-board"), $("hm-arrowLayer"), { getGame: () => H.game, onMove, interactive: false });
      H.board.render();
      say("Carregando a posição de hoje…", "busy");
    }
    const g = MC.savedGame();
    $("hm-play").onclick = MC.quickPlay;
    $("hm-playnote").textContent = g ? `Continuar contra ${g.foe}` : "Uma partida, sem interrupções";
    const day = fetch("data/puzzles/do-dia.json").then((r) => r.json()).catch(() => []).then(loadDaily);
    await renderTodo();
    await day;
  };
})(window.MC);

"use strict";
(function (MC) {
  const $ = MC.$;

  const SECTIONS = {
    inicio: { label: "Início", init: () => MC.initHome() },
    chegada: { label: "Chegada", init: () => MC.initWelcome() },
    curso: { label: "Curso", init: () => MC.initCourse() },
    disciplina: { label: "Disciplina", under: "curso", init: () => MC.initSubject() }, // #curso/<id>
    prova: { label: "Prova", under: "curso", init: () => MC.initExam() }, // #curso/<id>/prova
    licao: { label: "Lição", under: "curso", init: () => MC.initUnit() }, // #licao/<topic>
    aulas: { label: "Aulas", init: () => MC.initLessons() },
    biblioteca: { label: "Biblioteca", init: () => MC.initLibrary() },
    conceito: { label: "Conceito", under: "biblioteca", init: () => MC.initConcept() }, // #biblioteca/<id>
    faculdade: { label: "Faculdade", init: () => MC.initCollege() },
    leitura: { label: "Leitura", under: "faculdade", init: () => MC.initReader() }, // #faculdade/<id>
    aberturas: { label: "Aberturas", init: () => MC.initOpenings() },
    glossario: { label: "Glossário", init: () => MC.initGlossary() },
    analise: { label: "Análise", init: () => MC.initAnalysis() },
    revisao: { label: "Revisão", init: () => MC.initReview() },
    puzzles: { label: "Puzzles", init: () => MC.initPuzzles() },
    desafios: { label: "Desafios", init: () => MC.initChallenges() },
    pensar: { label: "Pensar", init: () => MC.initMind() }, // #pensar/<mode>
    arena: { label: "Arena", init: () => MC.initArena() }, // #arena/<mode>
    reflexos: { label: "Reflexos", init: () => MC.initReflex() },
    treino: { label: "Partida", init: () => MC.initPlay() },
    torre: { label: "Torre", init: () => MC.initTower() },
    campeonato: { label: "Campeonato", init: () => MC.initCup() },
    guiada: { label: "Revisão guiada", under: "revisao", init: () => MC.initGuided() },
    relatorio: { label: "Relatório", under: "treino", init: () => MC.initReport() },
    lab: { label: "Laboratório", init: () => MC.initLab() },
    visao: { label: "Visualização", init: () => MC.initVision() },
    calculo: { label: "Cálculo", init: () => MC.initCalc() },
    diagnostico: { label: "Diagnóstico", init: () => MC.initDiag() },
    perfil: { label: "Meu progresso", init: () => MC.initPerfil() },
    configuracoes: { label: "Configurações", init: () => MC.initSettings() },
    competencias: { label: "Competências", init: () => MC.initSkills() },
    competencia: { label: "Competência", under: "competencias", init: () => MC.initSkill() }, // #competencias/<id>
    caderno: { label: "Caderno", init: () => MC.initNotebook() },
    colecao: { label: "Coleção", init: () => MC.initCollection() },
    diario: { label: "Diário", init: () => MC.initDiary() },
    privacidade: { label: "Privacidade", init() {} },
    perdida: { label: "Página não encontrada", under: "perdida", init() {} }, // any address that is not a screen
  };
  const PILLARS = [
    { id: "estudar", icon: "book", label: "Estudar", sections: ["curso", "aulas", "biblioteca", "aberturas", "glossario", "faculdade"] },
    { id: "praticar", icon: "target", label: "Praticar", sections: ["puzzles", "desafios", "pensar", "arena", "reflexos", "visao", "calculo", "lab"] },
    { id: "jogar", icon: "pawn", label: "Jogar", sections: ["treino", "torre", "campeonato", "analise", "revisao"] },
    { id: "progresso", icon: "chart", label: "Progresso", sections: ["caderno", "competencias", "diagnostico", "perfil", "colecao", "diario", "configuracoes"] },
  ];

  // a real link: opens in a new tab, and its address can be copied
  function link(address, cls) {
    const a = document.createElement("a");
    a.className = cls;
    a.href = "#" + address;
    a.onclick = (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); MC.goTo(address); };
    return a;
  }

  // Every screen has an address (#puzzles): links, reload and the back button work.
  function show(id) {
    const tab = SECTIONS[id].under || id;
    const pillar = PILLARS.find((p) => p.sections.includes(tab)); // none for Início
    const mark = (b, on) => { b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); };
    $("pillars").querySelectorAll(".pillar").forEach((b) => mark(b, !!pillar && b.dataset.p === pillar.id));
    const ids = pillar ? pillar.sections : [];
    if (ids.join() !== $("subnav").dataset.ids) {
      $("subnav").dataset.ids = ids.join();
      $("subnav").replaceChildren(...ids.map((sid) => {
        const a = link(sid, "subtab");
        a.dataset.s = sid;
        a.textContent = SECTIONS[sid].label;
        return a;
      }));
    }
    $("subnav").querySelectorAll(".subtab").forEach((b) => mark(b, b.dataset.s === tab));
    document.querySelectorAll(".section").forEach((s) => s.classList.toggle("on", s.id === "tab-" + id));
    const cur = $("subnav").querySelector(".on"); // on a phone the row is wider than the screen. After the change of section, which decides its width
    if (cur) $("subnav").scrollLeft = cur.offsetLeft - ($("subnav").clientWidth - cur.offsetWidth) / 2;
    document.title = id === "inicio" ? "MagnumChess: estudo de xadrez" : SECTIONS[id].label + " | MagnumChess";
    MC.update.at(id);
    MC.sound.hush();
    MC.listen.stop();
    MC.effects.clear();
    MC.scenes.enter(id);
    MC.leaveReflex();
    MC.leaveGuided();
    MC.magno.enter(id, ["inicio", "chegada", "treino", "relatorio", "guiada", "licao"].includes(id)); // these speak for themselves
    SECTIONS[id].init();
    if (!$("tab-" + id).classList.contains("on")) return; // the screen sent the player somewhere else
    // one song for each area; none in Início and Progresso, where people only read
    const area = pillar && pillar.id !== "progresso" ? pillar.id : "", still = { song: id === "torre" ? id : area, phase: "abertura", floor: 0, lead: 0 };
    const mood = id === "treino" ? MC.gameMood : area ? () => still : null;
    MC.sound.music(mood, mood ? mood().song : "");
    MC.look.scene(mood && mood().song === "torre" ? "mesa" : null, !["inicio", "torre", "chegada"].includes(id), ["curso", "disciplina", "prova"].includes(id) ? "curso" : id === "torre" ? "" : pillar && pillar.id);
  }
  // "#biblioteca/garfo" is the concept screen; null = the hash is not a screen
  const screenOf = (hash) => {
    const [id, concept, part] = hash.slice(1).split("/");
    if (!hash || id === "") return "inicio";
    if (id === "curso" && concept) return part === "prova" ? "prova" : "disciplina";
    if (id === "biblioteca" && concept) return "conceito";
    if (id === "licao" && concept) return "licao";
    if (id === "competencias" && concept) return "competencia";
    if (id === "faculdade" && concept) return "leitura";
    if (id === "puzzles" && concept) return "puzzles"; // a puzzle sent by a friend
    if (id === "pensar" || id === "arena" || id === "revisao") return id;
    if (id === "relatorio" || id === "guiada") return id;
    if (id === "arvore") return "competencias"; // address of the old knowledge tree
    return Object.hasOwn(SECTIONS, id) && !SECTIONS[id].under && !concept ? id : null;
  };
  const fromAddress = () => screenOf(location.hash) || "perdida";

  // address = a screen ("puzzles"), a concept ("biblioteca/garfo"), a course ("curso/peoes") or a competency ("competencias/visao")
  MC.goTo = function (address) {
    const hash = "#" + address;
    if ((location.hash || "#inicio") !== hash) { history[history.state && history.state.layer ? "replaceState" : "pushState"](null, "", hash); scrollTo(0, 0); }
    show(screenOf(hash) || "perdida");
  };

  // practise a lesson position against the engine
  MC.playFen = function (fen, color) {
    MC.goTo("treino");
    MC.startPlayFrom(fen, color);
  };

  // open a FEN in Analysis from anywhere (used by Review "abrir")
  MC.openFenInAnalysis = function (fen) {
    MC.goTo("analise");
    $("a-fenIn").value = fen;
    $("a-loadFen").onclick();
  };

  MC.setMotion = function (on) {
    MC.profile.set("settings.motion", on);
    MC.motion.apply(on);
    MC.look.apply();
    $("pf-motion").checked = on;
  };

  // a short message over any screen
  let toastTimer = null;
  function toast(text) {
    $("toast").textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("toast").textContent = ""), 6000);
  }
  MC.toast = toast;
  // something new to wear: scene, sound, and Magno says what it is. After the end of a game, when he has already spoken
  let telling = 0;
  MC.unlocks = function () {
    clearTimeout(telling);
    telling = setTimeout(() => MC.scenes.then(() => MC.effects.after(() => {
      if (["pr-skip", "di-skip"].some((id) => $(id).offsetParent)) { telling = setTimeout(MC.unlocks, 2000); return; } // in the middle of an exam: XP comes only from right answers, so the news would tell
      const names = MC.habit.news(), reached = MC.profile.level(MC.profile.xp());
      if (reached > level) { MC.effects.scene("level", `Nível ${reached}`, "Você subiu de nível"); toast(`Você chegou ao nível ${reached}.`); }
      level = reached;
      if (!names.length) return;
      const list = names.length > 1 ? names.slice(0, -1).join(", ") + " e " + names[names.length - 1] : names[0];
      MC.scenes.play("toc"); // he knocks first, and tells after it
      MC.scenes.then(() => {
        MC.effects.scene("unlock", names.length > 1 ? "Estilos liberados" : "Estilo liberado", list);
        MC.magno.add(`${names.length > 1 ? "Chegaram coisas novas" : "Chegou coisa nova"}: ${list}. Ficam em Configurações.`, ["Experimentar", () => { MC.goTo("configuracoes"); $("pf-pieces").scrollIntoView({ block: "center" }); }]);
      });
    })), 300);
  };
  // the HUD: run of days and XP, in sight on every screen with a header and in the game
  let hud = null; // what it showed last
  MC.hud = function () {
    const days = MC.profile.streak(), xp = MC.profile.xp(), risk = MC.profile.atRisk() > 0, was = hud;
    hud = { days, xp };
    document.querySelectorAll(".score").forEach((a) => {
      a.querySelector("[data-run]").textContent = days;
      a.querySelector("[data-xp]").textContent = xp > 9999 ? Math.floor(xp / 1000) + "k" : xp;
      a.classList.toggle("risk", risk); // the run ends tonight
      a.setAttribute("aria-label", `Sequência de ${days} ${days === 1 ? "dia" : "dias"}${risk ? ", termina hoje sem estudo" : ""}, ${xp} XP. Ver o progresso`);
      for (const [cls, up] of [["lit", was && days > was.days], ["up", was && xp > was.xp]]) {
        if (!up) continue;
        a.classList.remove(cls);
        void a.offsetWidth; // restart the animation
        a.classList.add(cls);
      }
    });
  };
  MC.profile.onGain = () => { MC.hud(); MC.unlocks(); gains(); };
  let level = 0; // the one already celebrated
  const gains = () => MC.habit.check().forEach((what) => {
    toast(what === "goal" ? "Meta do dia cumprida. Magno anotou." : "As três missões de hoje, feitas: mais 15 XP.");
    MC.effects.scene("win", what === "goal" ? "Meta do dia" : "Missões", what === "goal" ? "Cumprida" : "As três feitas");
  });

  // everything the header search can open; titles that match come before descriptions
  function find(q) {
    const all = [
      { title: "Início", kind: "Próximo passo e posição do dia", open: () => MC.goTo("inicio") },
      ...PILLARS.flatMap((p) => p.sections.map((s) => ({ title: SECTIONS[s].label, kind: p.label, open: () => MC.goTo(s) }))),
      { title: "Privacidade", kind: "Onde ficam os seus dados e como apagar", open: () => MC.goTo("privacidade") },
      ...MC.course.list.map((c) => ({ title: c.name, kind: "Disciplina: " + c.goal, open: () => MC.goTo("curso/" + c.id) })),
      ...MC.LESSONS.map((l) => ({ title: l.title, kind: "Aula, " + l.level, open: () => MC.openLesson(l.id) })),
      ...MC.library.all.map((c) => ({ title: c.name, kind: "Conceito: " + [c.intl, ...c.aka].join(", "), open: () => MC.openConcept(c.id) })),
      ...MC.skills.list.map((c) => ({ title: c.name, kind: "Competência: " + c.def, open: () => MC.goTo("competencias/" + c.id) })),
      ...MC.OPENING_IDEAS.map((o) => ({ title: o.name, kind: "Abertura", open: () => MC.openOpening(o.moves) })),
      ...Object.entries(MC.GLOSSARY).map(([t, d]) => ({ title: t, kind: d, open: () => MC.openTerm(t) })),
    ];
    const has = (s) => MC.plain(s).includes(MC.plain(q));
    return [...all.filter((x) => has(x.title)), ...all.filter((x) => !has(x.title) && has(x.kind))];
  }

  function toggleSound() {
    const s = MC.profile.get().settings, on = !(s.voice || s.music);
    MC.profile.set("settings.voice", on);
    MC.profile.set("settings.music", on);
    MC.sound.apply();
    MC.syncSoundUI();
  }

  function initHeader() {
    MC.hud();
    MC.motion.tabs($("pillars"), "pillar-ind");
    MC.motion.tabs($("subnav"), "subtab-ind");
    MC.motion.search($("gs"), find, { tips: ["garfo", "cravada", "roque"], more: { title: "Abrir o Glossário", open: () => MC.goTo("glossario") } });
    $("gs").addEventListener("focusin", () => MC.library.load().catch(() => {})); // concepts join the search once loaded
    MC.motion.menu($("menuBtn"), $("menu"), () => [
      ["Resolver puzzles", () => MC.goTo("puzzles")],
      ["Jogar uma partida", () => MC.goTo("treino")],
      ["Subir a Torre", () => MC.goTo("torre")],
      ["Configurações", () => MC.goTo("configuracoes")],
      ["Anotar no diário", () => { MC.goTo("diario"); $("dy-text").focus(); }],
      [MC.profile.get().settings.voice || MC.profile.get().settings.music ? "Desligar todo o som" : "Ligar som e música", toggleSound],
      [MC.motion.on() ? "Desligar animações" : "Ligar animações", () => MC.setMotion(!MC.motion.on())],
    ]);
    MC.motion.balloons();
    MC.motion.magnet(["hm-go", "cd-go", "ac-next", "pz-new", "p-start", "di-start", "vi-new", "ca-new", "co-do", "de-new", "cp-train", "rx-go", "themeBtn", "menuBtn"].map($));
  }

  window.addEventListener("DOMContentLoaded", () => {
    MC.profile.applyTheme();
    MC.motion.apply(MC.profile.get().settings.motion);
    MC.look.apply();
    MC.magno.init();
    MC.habit.news(); // what is already open is not news
    level = MC.profile.level(MC.profile.xp());
    MC.sound.keys();
    const nav = $("pillars");
    PILLARS.forEach((p) => {
      const a = link(p.sections[0], "pillar");
      a.dataset.p = p.id;
      a.append(MC.icon(p.icon), p.label);
      nav.appendChild(a);
    });
    $("themeBtn").onclick = () => { MC.profile.toggleTheme(); MC.syncThemeUI(); MC.look.apply(); };
    initHeader();
    $("pf-version").textContent = `Versão ${MC.VERSION}${MC.inApp ? ", aplicativo para Android" : ""}.`;
    // what the first screen does not need waits until it is up: names of openings, engine (whoever needs it earlier starts it) and the offline copy
    addEventListener("load", () => setTimeout(() => {
      MC.loadOpenings();
      MC.engine.init();
      MC.update.start();
    }, 3000));
    const p = MC.profile.get(), fresh = !p.intro && !MC.profile.xp() && !location.hash;
    if (fresh) MC.goTo("chegada"); else show(fromAddress());
    MC.incoming();
    addEventListener("popstate", () => { if (!MC.motion.layerBack()) show(fromAddress()); });
    $("skip").onclick = (e) => { e.preventDefault(); $("conteudo").focus(); };
    const net = () => ($("offline").hidden = navigator.onLine);
    document.addEventListener("motor", (e) => ($("motor").hidden = !e.detail));
    $("motor-retry").onclick = MC.engine.retry;
    addEventListener("online", net);
    addEventListener("offline", net);
    net();
  });
})(window.MC);
