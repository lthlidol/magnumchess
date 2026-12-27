"use strict";
// Screens of the Curso: the four stages, one course and its exam.
(function (MC) {
  const $ = MC.$, K = MC.course, L = MC.library;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => Object.assign(el("button", cls, text), { onclick });
  const FAIL = "Não foi possível carregar o curso. Verifique a internet e abra a tela de novo.";
  const open = (c) => MC.goTo("curso/" + c.id);
  const exam = (c) => MC.goTo(`curso/${c.id}/prova`);

  // the one next step, wherever it is shown
  MC.nextStep = function () {
    const n = K.next();
    if (!n) return { text: "Curso completo. Continue revisando e jogando.", label: "Rever a Biblioteca", go: () => MC.goTo("biblioteca") };
    const stage = K.stages.find((y) => y.courses.includes(n.course)).title.split(":")[0];
    if (!n.c) return { course: n.course, text: `${stage}, ${n.course.name}: falta só a prova.`, label: "Fazer a prova", go: () => exam(n.course) };
    return { course: n.course, text: `${stage}, ${n.course.name}: tópico ${n.course.concepts.indexOf(n.c) + 1} de ${n.course.concepts.length}.`, label: (K.started(n.course) ? "Continuar: " : "Começar: ") + n.c.name, go: () => MC.openConcept(n.c.id) };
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

  // ---------- The trail: every stop of the course, in order, on a map ----------
  const T = { came: null }; // the stop just closed: the trail opens where it is
  const NAMES = { revisao: "Meus erros e revisão", prova: "Prova" }, ICONS = { topicos: "book", revisao: "repeat", prova: "cap" };
  const stopName = (s) => NAMES[s.kind] || new Intl.ListFormat("pt-BR").format(s.concepts.map((c) => c.name));

  function card(s, state, srs) {
    const box = el("div", "stop-card"), c = s.course, n = K.next(), now = c.stops.find((x) => K.stopState(x, srs, n) === "atual");
    if (state === "adiante" && s.kind !== "revisao" && n) box.append(el("p", "note", now ? `Antes desta vem: ${stopName(now)}. Pode entrar assim mesmo.` : `Você está em ${n.course.name}. Pode entrar assim mesmo.`));
    if (s.kind === "topicos") {
      const todo = s.concepts.find((x) => L.state(x, srs) === "novo"), list = el("div", "library");
      list.append(...s.concepts.map((x) => MC.conceptItem(x, srs)));
      box.append(list);
      if (s.lessons.length) {
        const chips = el("div", "chips");
        chips.append(...s.lessons.map((id) => { const l = MC.LESSONS.find((x) => x.id === id); return button("chip", "Aula no tabuleiro: " + l.title, () => MC.openLesson(id)); }));
        box.append(chips);
      }
      const fresh = s.concepts.every((x) => L.state(x, srs) === "novo");
      box.append(button("primary", !todo ? "Rever" : fresh ? "Começar" : "Continuar", () => MC.openConcept((todo || s.concepts[0]).id)));
    } else if (s.kind === "revisao") {
      const due = K.due(c), n = due.length, bad = L.errors().filter((x) => due.includes(x)).length;
      box.append(el("p", "", n ? `${n} exercício${n > 1 ? "s" : ""} desta disciplina para rever${bad ? `, ${bad} que você errou` : ""}.` : "Nada para rever agora. O que você já fez volta aqui na data certa."));
      if (n) box.append(button("primary", "Rever agora", () => MC.openChallenges("d:" + c.id)));
    } else {
      const size = K.exam(c).length;
      box.append(el("p", "", `${size} questões, uma tentativa em cada. Aprovação com ${K.needed(size)} certas. Quem já sabe a matéria pode vir direto para cá.`),
        button("primary", K.passed(c) ? "Refazer a prova" : "Fazer a prova", () => exam(c)));
    }
    return box;
  }

  // ---- the map: one land for each stage, one stretch of road for each course
  const M = { stage: 0, width: 0, ways: [], open: null };
  const COMING = { topicos: "a fazer", revisao: "revisão", prova: "a fazer" };

  function node(s, n, srs, now) {
    const state = K.stopState(s, srs, now), li = el("li"), b = button("node " + state, "", () => toggle(s, b)), face = el("span", "node-face"), due = s.kind === "revisao" ? K.due(s.course).length : 0;
    if (s.kind === "topicos") face.textContent = n; else face.append(MC.icon(ICONS[s.kind]));
    const stars = s.kind === "topicos" ? K.stars(s, srs) : s.kind === "prova" && K.passed(s.course) ? 3 : 0;
    b.append(face);
    if (state === "atual") { b.setAttribute("aria-current", "step"); b.append(el("span", "node-here", "Você está aqui")); }
    if (due) b.append(el("span", "node-due", due));
    if (s.kind !== "revisao" && (stars || state === "feita")) { const row = el("span", "stars"); for (let i = 0; i < 3; i++) { const x = MC.icon("star"); if (i < stars) x.classList.add("got"); row.append(x); } b.append(row); }
    b.dataset.tip = stopName(s);
    b.setAttribute("aria-label", `${s.kind === "topicos" ? `Parada ${n}: ` : ""}${stopName(s)}. ${state === "atual" ? "Você está aqui" : due ? `${due} para rever` : state === "feita" && s.kind !== "revisao" ? "Feita" : COMING[s.kind]}${s.kind === "topicos" && stars ? `, ${stars} de 3 estrelas` : ""}.`);
    b.setAttribute("aria-expanded", false);
    li.append(b);
    b.stop = s;
    return li;
  }
  function close(back) {
    if (!M.open) return;
    const { b, box } = M.open;
    box.remove();
    b.setAttribute("aria-expanded", false);
    M.open = null;
    if (back) b.focus();
  }
  // the card of a stop opens next to it, over the map
  function toggle(s, b) {
    const was = M.open && M.open.b === b;
    close();
    if (was) return;
    const srs = MC.srs.all(), box = card(s, K.stopState(s, srs), srs), head = el("div", "card-head"), title = el("h3", "", stopName(s)), x = button("chip", "", () => close(true)), land = b.closest(".land");
    title.tabIndex = -1;
    x.append(MC.icon("close"));
    x.setAttribute("aria-label", "Fechar");
    head.append(title, x);
    box.prepend(head);
    if (s.kind === "topicos" && K.stars(s, srs)) {
      const { ok, n, min, missed } = K.gain(s);
      head.after(el("p", "note", `Acertos de primeira: ${ok} de ${n}. Tempo: ${min} min.${missed ? ` ${missed} na revisão.` : ""} Três estrelas: todos os exercícios feitos, sem erro pendente.`));
    }
    b.setAttribute("aria-expanded", true);
    M.open = { b, box };
    b.after(box); // read right after its stop
    const y = b.offsetTop + b.offsetHeight + 14;
    if (land === land.parentNode.lastElementChild && y + box.offsetHeight > land.offsetHeight) box.style.bottom = `${land.offsetHeight - b.offsetTop + 14}px`; else box.style.top = `${y}px`;
    title.focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest", behavior: MC.motion.on() ? "smooth" : "auto" });
  }

  function layout() {
    const box = $("cu-trail"), w = box.clientWidth;
    if (!w || !box.querySelector(".land")) return;
    M.width = w;
    close();
    box.querySelectorAll(".land").forEach((land, i) => {
      const nodes = [...land.querySelectorAll(".node")], way = MC.map.road(w, nodes.length, i % 2 ? -1 : 1), canvas = land.querySelector("canvas");
      land.way = way;
      land.style.height = way.height + "px";
      nodes.forEach((b, k) => { b.style.left = way.nodes[k][0] + "px"; b.style.top = way.nodes[k][1] + "px"; });
      MC.map.draw(canvas, way, M.stage, M.stage * 10 + i + 1, [[nodes.length - 1, "castelo"], [nodes.length - 2, "tenda"]]);
    });
    walker();
  }
  // the pawn stands on the current stop. After a stop is closed it walks there along the road
  function walker(from) {
    const now = $("cu-trail").querySelector(".node[aria-current]"), old = $("cu-trail").querySelector(".walker");
    if (old) old.remove();
    if (!now || planned()) return;
    const pawn = el("span", "walker"), land = now.closest(".land"), at = land.way.nodes[[...land.querySelectorAll(".node")].indexOf(now)];
    pawn.append(MC.piece("p", "w"));
    pawn.style.left = at[0] + "px";
    pawn.style.top = at[1] + "px";
    land.append(pawn);
    if (!from || !MC.motion.on()) return;
    const start = from.closest(".land") === land ? land.way.nodes[[...land.querySelectorAll(".node")].indexOf(from)][2] : 0; // from another course: it comes in by the top
    const way = land.way.pts.filter((p) => p[2] >= start && p[2] <= at[2]).filter((p, i) => i % 6 === 0);
    if (way.length > 1) pawn.animate([...way, at].map((p, i) => ({ transform: `translate(${p[0] - at[0]}px, ${p[1] - at[1] - (i % 2 ? 6 : 0)}px)` })), { duration: Math.min(2600, 500 + (at[2] - start) * 5), easing: "linear" });
  }

  // ---- the plan of studies: the same stops, by name, with the time each one takes
  const planned = () => MC.profile.get().settings.trail !== "mapa";
  // minutes for what is left, at the pace of the player once there are 20 answers; before that, 40 seconds for each exercise
  function minutes(s, srs) {
    const all = Object.values(MC.profile.get().library), n = all.reduce((t, x) => t + x.n, 0), each = n >= 20 ? Math.min(120000, Math.max(15000, all.reduce((t, x) => t + x.ms, 0) / n)) : 40000;
    const left = s.kind === "topicos" ? s.concepts.reduce((t, c) => { const d = L.done(c, srs); return t + d.of - d.n; }, 0) : s.kind === "revisao" ? K.due(s.course).length : K.passed(s.course) ? 0 : K.exam(s.course).length;
    return left ? Math.max(1, Math.round((left * each) / 60000)) : 0;
  }
  function row(s, srs, now) {
    const state = K.stopState(s, srs, now), li = el("li"), b = button("node-row " + state, "", () => unfold(s, b)), min = minutes(s, srs), text = el("span", "", stopName(s)), mark = el("span", "row-mark");
    if (state === "feita" && s.kind !== "revisao") mark.append(MC.icon("check")); else if (s.kind !== "topicos") mark.append(MC.icon(ICONS[s.kind])); else mark.append(el("span", "dot-todo"));
    if (state === "atual") { b.setAttribute("aria-current", "step"); text.append(el("small", "", "Próximo passo")); }
    b.append(mark, text, el("span", "count", min ? `${min} min` : s.kind === "revisao" ? "em dia" : "feito"));
    b.setAttribute("aria-expanded", false);
    b.stop = s;
    li.append(b);
    return li;
  }
  function unfold(s, b) {
    const was = M.open && M.open.b === b;
    close();
    if (was) return;
    const srs = MC.srs.all(), box = card(s, K.stopState(s, srs), srs);
    b.setAttribute("aria-expanded", true);
    b.after(box);
    M.open = { b, box };
    box.scrollIntoView({ block: "nearest" });
  }
  function plan(y, srs, now) {
    $("cu-trail").replaceChildren(...y.courses.map((c) => {
      const part = el("div", "study-plan"), list = el("ol"), head = el("div", "study-head"), t = el("div");
      t.append(el("h2", "", c.name), el("p", "note", c.goal));
      head.append(t, el("span", "count", K.passed(c) ? "Aprovada" : `${K.started(c, srs)} de ${c.concepts.length} tópicos`));
      list.append(...c.stops.map((s) => row(s, srs, now)));
      part.append(head, list);
      return part;
    }));
  }

  function trail(srs) {
    const now = K.next(), y = K.stages[M.stage]; // once: each call reads the whole progress
    let n = 0;
    close();
    $("cu-tabs").replaceChildren(...K.stages.map((x, i) => {
      const [stage, name] = x.title.split(": "), b = button("", "", () => { M.stage = i; trail(MC.srs.all()); });
      b.append(el("small", "", stage), name);
      if (x.courses.every(K.passed)) b.append(MC.icon("check"));
      b.setAttribute("aria-pressed", i === M.stage);
      return b;
    }));
    $("cu-land").textContent = `${planned() ? y.title.split(": ")[1] : MC.map.LANDS[M.stage].name}: ${y.courses.filter(K.passed).length} de ${y.courses.length} disciplinas aprovadas.`;
    $("cu-skip").hidden = K.passed(y.exam);
    $("cu-skip").onclick = () => exam(y.exam);
    $("cu-view").textContent = planned() ? "Ver como mapa" : "Ver como plano";
    $("cu-view").onclick = () => { MC.profile.set("settings.trail", planned() ? "mapa" : "plano"); trail(MC.srs.all()); };
    $("cu-trail").classList.toggle("map", !planned());
    $("cu-all").hidden = planned();
    if (planned()) plan(y, srs, now); else $("cu-trail").replaceChildren(...y.courses.map((c) => {
      const land = el("div", "land"), sign = el("div", "ribbon"), canvas = el("canvas"), list = el("ol");
      canvas.setAttribute("aria-hidden", "true");
      sign.append(el("h2", "", c.name), el("p", "", c.goal));
      list.append(...c.stops.map((s) => node(s, s.kind === "topicos" ? ++n : 0, srs, now)));
      land.append(canvas, sign, list);
      return land;
    }));
    $("cu-more").hidden = M.stage === K.stages.length - 1;
    $("cu-more").onclick = () => { M.stage++; trail(MC.srs.all()); $("cu-tabs").children[M.stage].focus(); $("cu-tabs").scrollIntoView({ block: "start" }); };
    layout();
  }

  MC.openStage = async function (i) { MC.goTo("curso"); await MC.initCourse(); M.stage = i; trail(MC.srs.all()); $("cu-tabs").scrollIntoView({ block: "start" }); };
  // the last topic of a stop leads back to the trail, to the place where the pawn stands now
  MC.closeStop = function (s) { T.came = s; MC.goTo("curso"); };

  MC.initCourse = async function () {
    if (!L.index) MC.motion.skeleton($("cu-trail"), 4);
    $("cu-trail").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("cu-trail").replaceChildren(el("p", "note", FAIL)); return; }
    const next = MC.nextStep(), srs = MC.srs.all(), done = K.list.filter(K.passed).length;
    M.stage = Math.max(0, K.stages.findIndex((y) => y.courses.includes(T.came ? T.came.course : next.course)));
    if (T.came && K.stopState(T.came, srs) === "feita" && next.course) M.stage = K.stages.findIndex((y) => y.courses.includes(next.course));
    trail(srs);
    if (!M.watch) {
      M.watch = new ResizeObserver(() => { if ($("cu-trail").clientWidth !== M.width) layout(); });
      M.watch.observe($("cu-trail"));
      $("cu-trail").addEventListener("keydown", (e) => { if (e.key === "Escape" && M.open) { e.stopPropagation(); close(true); } });
      $("cu-trail").addEventListener("click", (e) => { if (M.open && !e.target.closest(".stop-card, .node, .node-row")) close(); });
    }
    $("cu-next").textContent = next.text;
    $("cu-go").textContent = next.label;
    $("cu-go").onclick = next.go;
    $("cu-stages").replaceChildren(...K.stages.map((y) => {
      const d = el("details"), s = el("summary", "", y.title), box = el("div");
      s.append(el("span", "note", `${y.courses.filter(K.passed).length} de ${y.courses.length}`));
      box.append(...y.courses.map((c) => courseItem(c, srs)));
      d.append(s, box);
      return d;
    }));
    if (T.came) {
      if (K.stopState(T.came) === "feita") {
        const { text, missed, ok, n, min } = K.gain(T.came);
        if (!planned()) MC.effects.scene("done", "Parada fechada", T.came.course.name);
        MC.magno.tell(`Agora você já sabe ${text}. Acertos de primeira: ${ok} de ${n}, em ${min} min.${missed ? ` ${missed === 1 ? "Um exercício volta" : missed + " exercícios voltam"} na revisão, para firmar.` : ""}`, { mood: "feliz" });
      } else MC.magno.tell("Quase lá: resolva ao menos um exercício de cada tópico para fechar a parada.");
      const nodes = [...$("cu-trail").querySelectorAll(".node, .node-row")], from = nodes.find((x) => x.stop === T.came), to = nodes.find((x) => x.hasAttribute("aria-current")) || from;
      T.came = null;
      if (to) { to.scrollIntoView({ block: "center" }); to.focus({ preventScroll: true }); }
      if (from !== to) walker(from || to);
    }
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
    $("cd-count").textContent = `${n} de ${c.concepts.length} tópicos estudados`;
    $("cd-meter").style.setProperty("--v", (100 * n) / c.concepts.length);
    $("cd-go").hidden = !todo;
    if (todo) { $("cd-go").textContent = (n ? "Continuar: " : "Começar: ") + todo.name; $("cd-go").onclick = () => MC.openConcept(todo.id); }
    $("cd-list").replaceChildren(...c.concepts.map((x) => MC.conceptItem(x, srs)));
    const lessons = [...new Set(c.concepts.map((x) => x.lesson).filter(Boolean))].map((l) => MC.LESSONS.find((x) => x.id === l));
    $("cd-lessons").replaceChildren(...lessons.map((l) => button("chip", l.title, () => MC.openLesson(l.id))));
    $("cd-lab").hidden = !lessons.length;
    $("cd-rule").textContent = `${size} questões, uma tentativa em cada. Aprovação com ${K.needed(size)} certas. Pode repetir quando quiser.`;
    $("cd-last").textContent = r ? `${r.pass ? "Aprovado" : "Última tentativa"}: ${r.ok} de ${r.n} em ${new Date(r.at).toLocaleDateString("pt-BR")}.` : "";
    $("cd-exam").classList.toggle("primary", !todo && !K.passed(c));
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
  // every question again, misses first: what was answered, what was right and why
  function review() {
    const rows = X.list.map((x, i) => ({ x, i, ok: X.ok[i], given: X.given[i] })).sort((a, b) => a.ok - b.ok || a.i - b.i);
    const box = el("details"), list = el("ol", "answers");
    list.append(...rows.map(({ x, i, ok, given }) => {
      const li = el("li", ok ? "ok" : "err"), line = (k, v) => { const p = el("p", "", k + " "); p.append(el("b", "", v)); return p; };
      li.append(el("h3", "", `Questão ${i + 1}: ${ok ? "certa" : "errada"}`), el("p", "", x.ask));
      if (!ok) li.append(line("Você respondeu:", given || "não sei"));
      li.append(line("Resposta:", L.answer(x)), el("p", "note", x.why), button("chip", "Ver no tabuleiro", () => {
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
    MC.effects.scene(pass ? "done" : "lose", pass ? "Aprovado" : "Ainda não", `${right} de ${X.list.length} certas`);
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
    score.append(el("b", "", `${right}/${X.list.length}`), pass ? "Aprovado." : `Ainda não: a aprovação pede ${K.needed(X.list.length, c)}. Estude os tópicos abaixo e tente de novo.`);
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
