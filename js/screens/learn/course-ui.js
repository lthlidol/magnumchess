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
