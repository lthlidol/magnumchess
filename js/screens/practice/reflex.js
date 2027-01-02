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
