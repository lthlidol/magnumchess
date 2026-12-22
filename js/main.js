"use strict";
(function (MC) {
  const $ = MC.$;

  const SECTIONS = {
    aulas: { label: "Aulas", init: () => MC.initLessons() },
    aberturas: { label: "Aberturas", init: () => MC.initOpenings() },
    glossario: { label: "Glossário", init: () => MC.initGlossary() },
    analise: { label: "Análise", init: () => MC.initAnalysis() },
    revisao: { label: "Revisão", init: () => MC.initReview() },
    puzzles: { label: "Puzzles", init: () => MC.initPuzzles() },
    treino: { label: "Treino", init: () => MC.initPlay() },
    lab: { label: "Laboratório", init: () => MC.initLab() },
    visao: { label: "Visualização", init: () => MC.initVision() },
    calculo: { label: "Cálculo", init: () => MC.initCalc() },
    diagnostico: { label: "Diagnóstico", init: () => MC.initDiag() },
    perfil: { label: "Perfil", init: () => MC.initPerfil() },
    arvore: { label: "Conhecimento", init: () => MC.initTree() },
    diario: { label: "Diário", init: () => MC.initDiary() },
  };
  const PILLARS = [
    { id: "academia", label: "Academia", sections: ["aulas", "aberturas", "glossario"] },
    { id: "treinamento", label: "Treinamento", sections: ["puzzles", "lab"] },
    { id: "inteligencia", label: "Inteligência", sections: ["diagnostico", "visao", "calculo"] },
    { id: "competicao", label: "Competição", sections: ["treino", "analise", "revisao"] },
    { id: "evolucao", label: "Evolução", sections: ["perfil", "arvore", "diario"] },
  ];

  function showSection(id) {
    document.querySelectorAll(".section").forEach((s) => s.classList.toggle("on", s.id === "tab-" + id));
    if (SECTIONS[id] && SECTIONS[id].init) SECTIONS[id].init();
  }

  function buildSubnav(pillar) {
    const sn = $("subnav");
    sn.innerHTML = "";
    pillar.sections.forEach((sid, i) => {
      const b = document.createElement("button");
      b.className = "subtab" + (i === 0 ? " on" : "");
      b.textContent = SECTIONS[sid].label;
      b.onclick = () => {
        sn.querySelectorAll(".subtab").forEach((x) => x.classList.toggle("on", x === b));
        showSection(sid);
      };
      sn.appendChild(b);
    });
    showSection(pillar.sections[0]);
  }

  function activatePillar(p) {
    $("pillars").querySelectorAll(".pillar").forEach((x) => x.classList.toggle("on", x.dataset.p === p.id));
    buildSubnav(p);
  }

  MC.goTo = function (id) {
    activatePillar(PILLARS.find((p) => p.sections.includes(id)));
    $("subnav").querySelectorAll(".subtab").forEach((x) => x.classList.toggle("on", x.textContent === SECTIONS[id].label));
    showSection(id);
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
    $("a-loadFen").click();
  };

  window.addEventListener("DOMContentLoaded", () => {
    MC.profile.applyTheme();
    // offline copy; the site works the same without it
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
    const nav = $("pillars");
    PILLARS.forEach((p, i) => {
      const b = document.createElement("button");
      b.className = "pillar" + (i === 0 ? "" : "");
      b.dataset.p = p.id;
      b.textContent = p.label;
      b.onclick = () => activatePillar(p);
      nav.appendChild(b);
    });
    $("themeBtn").onclick = () => { MC.profile.toggleTheme(); MC.syncThemeUI(); };
    MC.loadOpenings();
    MC.engine.init();
    activatePillar(PILLARS.find((p) => p.id === "competicao")); // start on Análise/Treino
  });
})(window.MC);
