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

  // ---------- The trail: every stop of the course, in order ----------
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
      box.append(button("primary", !todo ? "Rever a parada" : fresh ? "Começar a parada" : "Continuar a parada", () => MC.openConcept((todo || s.concepts[0]).id)));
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

  function stopRow(s, n, srs, now) {
    const state = K.stopState(s, srs, now), li = el("li", "stop " + state), b = button("stop-go", "", () => toggle(s, li, b, srs)), sq = el("span", "step " + (n % 2 ? "d" : "l")), t = el("span", "", stopName(s));
    const due = s.kind === "revisao" ? K.due(s.course).length : 0;
    if (state === "atual") { sq.append(MC.piece("p", "w")); b.setAttribute("aria-current", "step"); }
    else sq.append(MC.icon(state === "feita" && s.kind !== "revisao" ? "check" : ICONS[s.kind]));
    const what = state === "atual" ? "Você está aqui" : due ? `${due} para rever` : state === "feita" && s.kind !== "revisao" ? "Feita" : "";
    if (what) t.append(el("small", "", what));
    b.setAttribute("aria-expanded", false);
    b.append(sq, t);
    li.append(b);
    li.stop = s;
    return li;
  }
  function toggle(s, li, b, srs) {
    const was = b.getAttribute("aria-expanded") === "true";
    $("cu-trail").querySelectorAll(".stop-card").forEach((x) => { x.previousSibling.setAttribute("aria-expanded", false); x.remove(); });
    if (was) return;
    b.setAttribute("aria-expanded", true);
    li.append(card(s, K.stopState(s, srs), srs));
    li.lastChild.scrollIntoView({ block: "nearest", behavior: MC.motion.on() ? "smooth" : "auto" });
  }

  function trail(next, srs) {
    const now = K.next(); // once: each call reads the whole progress
    let n = 0;
    $("cu-trail").replaceChildren(...K.stages.map((y) => {
      const d = el("details"), s = el("summary", "", y.title), box = el("div");
      s.append(el("span", "note", `${y.courses.filter(K.passed).length} de ${y.courses.length}`));
      for (const c of y.courses) {
        const head = el("div", "trail-head"), path = el("ol", "path");
        head.append(el("h2", "", c.name), el("p", "note", c.goal));
        path.append(...c.stops.map((x) => stopRow(x, n++, srs, now)));
        box.append(head, path);
      }
      d.open = y.courses.includes(T.came ? T.came.course : next.course);
      d.append(s, box);
      return d;
    }));
  }

  // the last topic of a stop leads back to the trail, to the place where the pawn stands now
  MC.closeStop = function (s) { T.came = s; MC.goTo("curso"); };

  MC.initCourse = async function () {
    if (!L.index) MC.motion.skeleton($("cu-trail"), 4);
    $("cu-trail").textContent = "Carregando…";
    try { await L.load(); } catch (e) { $("cu-trail").replaceChildren(el("p", "note", FAIL)); return; }
    const next = MC.nextStep(), srs = MC.srs.all(), done = K.list.filter(K.passed).length;
    trail(next, srs);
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
        MC.effects.scene("done", "Parada fechada", T.came.course.name);
        MC.magno.tell(`Agora você já sabe ${text}. Acertos de primeira: ${ok} de ${n}, em ${min} min.${missed ? ` ${missed === 1 ? "Um exercício volta" : missed + " exercícios voltam"} na revisão, para firmar.` : ""}`, { mood: "feliz" });
      } else MC.magno.tell("Quase lá: resolva ao menos um exercício de cada tópico para fechar a parada.");
      const row = $("cu-trail").querySelector("[aria-current]") || [...$("cu-trail").querySelectorAll(".stop")].find((x) => x.stop === T.came).firstChild;
      T.came = null;
      row.closest("details").open = true;
      row.scrollIntoView({ block: "center" });
      row.focus({ preventScroll: true });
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
    const stage = c.stage || K.stages.find((y) => y.courses.includes(c)), closed = pass && !had && stage.courses.every(K.passed), all = closed && K.list.every(K.passed);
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
      pass ? button("primary", next.label, next.go) : button("primary", "Tentar de novo", () => start()), button("", c.stage ? "Voltar ao curso" : "Voltar à disciplina", () => (c.stage ? MC.goTo("curso") : open(c))));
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
