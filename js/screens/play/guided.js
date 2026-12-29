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
