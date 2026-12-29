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
