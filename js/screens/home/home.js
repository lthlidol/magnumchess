"use strict";
// Início: one position a day and what to study next. Nothing here changes rating or progress.
(function (MC) {
  const $ = MC.$;
  const H = { board: null, game: new Chess(), p: null, day: "", idx: 0 };
  const say = (t, cls) => { $("hm-status").textContent = t; $("hm-dot").className = "dot " + cls; };

  // same position for the whole local day, a different one tomorrow
  MC.dailyPuzzle = function (all, date) {
    const pool = all.filter((p) => p.themes.includes("mateIn1"));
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

  async function renderTodo(all) {
    let next = null;
    try {
      await MC.library.load();
      next = MC.skills.recommend()[0];
      const step = MC.nextStep();
      greet(step.text);
      $("hm-go").textContent = step.label;
      $("hm-go").onclick = step.go;
      $("hm-go").disabled = false;
      MC.courseTrack($("hm-track"));
    } catch (e) { greet("Não foi possível carregar o curso. Verifique a internet e recarregue a página."); } // the other suggestions still show
    const box = $("hm-todo"), p = MC.profile.get(), days = MC.profile.streak();
    const due = MC.srs.dueQueue(all.concat(MC.srs.mistakes()), true).length;
    const todo = [], g = MC.savedGame(), ex = MC.keep.get("exam"), of = ex && MC.course.byId[ex.c];
    if (g) todo.push(["pawn", g.tower ? "Continuar a luta da Torre" : "Continuar a partida", `Contra ${g.foe}, ${MC.gameLength(g)}`, () => MC.goTo("treino")]);
    if (of && ex.ok.length) todo.push(["book", "Continuar a prova", `${of.name}, questão ${ex.ok.length + 1} de ${ex.ids.length}`, () => MC.goTo(`curso/${ex.c}/prova`)]);
    if (MC.profile.unsaved()) todo.push(["star", "Baixar um backup", "Limpar o navegador apaga o progresso. O arquivo guarda tudo", () => { MC.goTo("configuracoes"); $("bk-export").focus(); $("bk-export").scrollIntoView({ block: "center" }); }]);
    if (!p.test || !p.test.end) todo.push(["target", p.test ? `Continuar o desafio: ${MC.coach.GAMES - p.test.games.length} partidas` : "Desafio do Magno", "Cinco partidas curtas para medir a sua força", MC.startTest]);
    if (due) todo.push(["repeat", `Rever ${due} puzzle${due > 1 ? "s" : ""}`, "Já está na hora de repetir", () => MC.openPuzzles("", "srs")]);
    const lib = Object.entries(MC.srs.all()).filter(([id, s]) => id.startsWith("lib:") && s.due <= Date.now()).length;
    if (lib) todo.push(["repeat", `Rever ${lib} exercício${lib > 1 ? "s" : ""} da Biblioteca`, "Já está na hora de repetir", () => MC.openChallenges("rever")]);
    if (!p.diag || !p.diag.end) todo.push(["target", p.diag && p.diag.answers ? "Continuar o diagnóstico" : "Fazer o diagnóstico", "Cerca de 40 perguntas, em 4 blocos, dão nota às suas competências", () => MC.goTo("diagnostico")]);
    else if (next) todo.push(["book", "Treinar: " + next.c.name, next.why, () => MC.goTo("competencias/" + next.c.id)]);
    todo.push(["eye", "Estudo de caso", "Uma posição em 5 etapas, da visão ao plano", () => MC.openChallenges("i")]);
    todo.push(["clock", MC.towerRun() ? `Continuar a Torre, andar ${MC.towerRun().floor + 1}` : "Subir a Torre", MC.tower.TOWERS[p.towerAt].text, () => MC.goTo("torre")]);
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
    renderDay(days);
  }

  function renderDay(days) {
    const goal = MC.profile.get().goal, xp = MC.profile.today().xp;
    $("hm-meter").style.setProperty("--v", Math.min(100, (100 * xp) / goal));
    $("hm-xp").textContent = xp >= goal ? `Meta cumprida: ${xp} XP hoje.` : `${xp} de ${goal} XP hoje.`;
    $("hm-streak").replaceChildren(MC.icon("flame"), days ? `${days} dia${days > 1 ? "s" : ""} seguido${days > 1 ? "s" : ""} de estudo` : "Estude hoje para começar uma sequência");
    $("hm-missions").replaceChildren(...MC.habit.missions().map((m) => {
      const b = document.createElement("button"), n = document.createElement("span");
      b.className = "item" + (m.now >= m.of ? " got" : "");
      n.className = "count";
      n.textContent = m.now >= m.of ? "Feita" : `${m.now} de ${m.of}`;
      b.append(m.text, n);
      b.onclick = () => MC.goTo(m.go);
      return b;
    }));
  }

  // what Magno says on arrival; players from before he existed are introduced first
  function greet(next) {
    if (!$("tab-inicio").classList.contains("on")) return; // left while it loaded
    const p = MC.profile.get(), hour = new Date().getHours(), hi = hour < 5 || hour >= 18 ? "Boa noite" : hour < 12 ? "Bom dia" : "Boa tarde";
    if (!p.intro) return MC.magno.tell("Eu sou o Magno, o professor daqui. Seu progresso está guardado. Podemos nos apresentar?", { quiet: true, actions: [["Conhecer o Magno", () => MC.goTo("chegada")]] });
    MC.magno.tell(`${hi}${p.name ? ", " + p.name : ""}. ${next}`, { quiet: true });
  }

  MC.initHome = async function () {
    if (!H.board) {
      H.board = new MC.Board($("hm-board"), $("hm-arrowLayer"), { getGame: () => H.game, onMove, interactive: false });
      H.board.render();
      say("Carregando a posição de hoje…", "busy");
    }
    const all = await MC.puzzlesReady;
    loadDaily(all);
    await renderTodo(all);
  };
})(window.MC);
