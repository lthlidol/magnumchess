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
