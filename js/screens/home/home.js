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
