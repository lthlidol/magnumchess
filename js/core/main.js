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
